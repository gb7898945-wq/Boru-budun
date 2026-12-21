// dere.js — KURUMUŞ DERE YATAĞI (aşama 1.10.2.1: yatak planı ve oyuğu)
// Dünya planındaki (yerler.js) su yerlerine (pınar, göl) yukarıdan gelen, mevsimlik ve şimdi kuru dere yatakları.
// Bu parçada yatak YALNIZ zemin şekli olarak vardır: kıvrımlı, tabanı düz, kenarı yumuşak bir oyuk.
// Renk, kum/çakıl, çatlak, döküntü sonraki alt başlıklardadır (1.10.2.2 ...).
//
// Gerçekçi kurallar:
//   - Yatak su yerinin kıyısında başlar ve yukarı, arazinin en dik yükseliş yönünde (su akış yolunun tersi) kıvrılarak uzanır.
//   - Ağızda geniş ve derin, başa doğru dar ve sığ; baş, düzlükte yavaşça kaybolur.
//   - Dış kıvrımda yamaç dik (su orayı oyar), iç kıvrımda yatık (çökelti birikir).
//   - Obanın çevresi (~85-125 m) korunur: orada yatak oyulmaz (yapı zemini ve yaşam izleri için).
//   - Konumlar sabit tohumludur: her oyunda aynı yerdedir. Dünya sonsuzdur, plan hücre hücre ve ilk ihtiyaçta kurulur.
//
// Dışa açık:
//   dereOyugu(x, z)            -> bu noktada zeminin kaç metre oyulduğu (0 = yatak yok)
//   dereDeger(x, z, hedef)     -> hedef.oyuk (m), hedef.agirlik (0-1: yatak tabanında 1, üst kenarda 0), hedef.dis (0-1: dış kıvrım yamacı)
//                                 1.10.2.4: + hedef.kenar (0-1: üst yamaçtan kenarın ~3,5 m ötesine uzanan bant; kurumuş ot burada biter),
//                                 hedef.yonx / hedef.yonz (en yakın yatak diliminin ağızdan başa doğru birim yönü; sürüklenmiş dal ve kütük buna paralel yatar)
//   dereler()                  -> şimdiye dek kurulmuş yatakların özeti (ağız, baş, uzunluk)
//   dereKesitleri(x, z, r)     -> (1.10.3) çevredeki yatakların 3 m'lik kesitleri (konum, yön, genişlik, derinlik); akinti.js su şeridini bununla kurar
//
// Döngü uyarısı: bu dosya yükseklik için harita.js'in planYuksekligi()'ni (yatak oyulmamış zemin) kullanır, yukseklik()'i DEĞİL;
// çünkü yukseklik() bu dosyayı çağırır, yerler.js de su yerini planYuksekligi ile arar.

import { planYuksekligi } from "./harita.js";
import { OBA, suYerleriHucre } from "./yerler.js";

const HUCRE = 600;             // yerler.js ile aynı plan hücresi (m)
const ADIM = 3;                // yatak izinin nokta aralığı (m)
const KOVA = 16;               // ince arama ızgarası (m); etki yarıçapı (<= 11 m) + yarım adım bunun içinde kalır
const KABA = 128;              // kaba süzgeç ızgarası (m): yakında yatak yoksa tek aramayla çıkılır
const ETKI = 12;               // bir noktanın kaba ızgaraya taşan etkisi (m)
const OBA_KORUMA_BAS = 85;     // obaya bu mesafeden yakın yerde oyuk sıfır
const OBA_KORUMA_SON = 125;    // bu mesafeden uzakta oyuk tam
const OBA_DURMA = 110;         // yürüyüş obaya bu kadar yaklaşırsa biter

function duzgun(alt, ust, t) {
  const k = Math.min(1, Math.max(0, (t - alt) / (ust - alt)));
  return k * k * (3 - 2 * k);
}
function karistir(i, j, k) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
function tohumluUretec(tohum) {
  let durum = tohum >>> 0;
  return () => {
    durum = (durum + 0x6d2b79f5) >>> 0;
    let t = Math.imul(durum ^ (durum >>> 15), durum | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Yatak kurma: su yerinden yukarı doğru yürüyüş ----
function egimYonu(x, z) {
  const a = 8;
  const gx = (planYuksekligi(x + a, z) - planYuksekligi(x - a, z)) / (2 * a);
  const gz = (planYuksekligi(x, z + a) - planYuksekligi(x, z - a)) / (2 * a);
  return { gx, gz, g: Math.sqrt(gx * gx + gz * gz) };
}

// su: { x, z, yaricap }; tohum: sayı; sapma: başlangıç yönünü eğimden döndüren açı (ikinci kol için); enAz: en kısa kabul edilen uzunluk
function yatakKur(su, tohum, sapma, enAz) {
  const r = tohumluUretec(tohum);
  const yaricap = su.yaricap || 10;
  const hedefUzunluk = yaricap + 260 + r() * 300;
  const faz1 = r() * Math.PI * 2, faz2 = r() * Math.PI * 2;
  const f1 = 0.017 + r() * 0.008, f2 = 0.05 + r() * 0.02;

  let x = su.x, z = su.z;
  const e0 = egimYonu(x, z);
  let ac = e0.g > 0.004 ? Math.atan2(e0.gz, e0.gx) : r() * Math.PI * 2;
  ac += sapma;
  let dx = Math.cos(ac), dz = Math.sin(ac);

  const noktalar = [{ x, z }];
  let enYuksek = planYuksekligi(x, z), enIndeks = 0;
  for (let s = 0; s < hedefUzunluk; s += ADIM) {
    const e = egimYonu(x, z);
    let ux = dx, uz = dz;
    if (e.g > 0.004) { ux = e.gx / e.g; uz = e.gz / e.g; }
    const dalga = 0.30 * Math.sin(s * f1 + faz1) + 0.14 * Math.sin(s * f2 + faz2);
    let nx = 0.80 * dx + 0.20 * ux - dz * dalga * 0.12;
    let nz = 0.80 * dz + 0.20 * uz + dx * dalga * 0.12;
    const l = Math.sqrt(nx * nx + nz * nz) || 1;
    dx = nx / l; dz = nz / l;
    x += dx * ADIM; z += dz * ADIM;
    if (Math.sqrt(x * x + z * z) < OBA_DURMA) break;     // obaya girme
    noktalar.push({ x, z });
    // Yokuş bitti (tepe ya da düzlük): yatak başı orada kaybolur; yürüyüş tepenin çevresinde dönmesin.
    const h = planYuksekligi(x, z);
    if (h > enYuksek) { enYuksek = h; enIndeks = noktalar.length - 1; }
    else if (noktalar.length - 1 - enIndeks > 14) break;
  }
  noktalar.length = Math.max(2, enIndeks + 1 + 4);     // en yüksek noktadan biraz ötesine kadar tut (baş yumuşak söner)

  // Su yerinin içindeki kısmı at: yatak kıyıda başlar.
  let ilk = 0;
  while (ilk < noktalar.length - 1 && Math.hypot(noktalar[ilk].x - su.x, noktalar[ilk].z - su.z) < yaricap) ilk++;
  const iz = noktalar.slice(ilk);
  const uzunluk = (iz.length - 1) * ADIM;
  if (iz.length < 3 || uzunluk < enAz) return null;
  const dogru = Math.hypot(iz[iz.length - 1].x - iz[0].x, iz[iz.length - 1].z - iz[0].z);
  if (dogru < 0.6 * uzunluk) return null;              // kendi etrafında dönen yatak olmaz

  // Eğrilik (işaretli, komşu iki doğrultunun dönüşü), 5 noktalık hareketli ortalamayla yumuşatılır.
  const kham = iz.map((p, i) => {
    if (i === 0 || i === iz.length - 1) return 0;
    const ax = p.x - iz[i - 1].x, az = p.z - iz[i - 1].z, bx = iz[i + 1].x - p.x, bz = iz[i + 1].z - p.z;
    const carpim = ax * bz - az * bx, nokta = ax * bx + az * bz;
    return Math.atan2(carpim, nokta) / ADIM;     // rad/m
  });
  const kivrim = kham.map((_, i) => {
    let t = 0, n = 0;
    for (let k = -2; k <= 2; k++) { const j = i + k; if (j >= 0 && j < kham.length) { t += kham[j]; n++; } }
    return Math.max(-1, Math.min(1, (t / n) * 80));      // yaklasik yaricap 80 m = 1
  });

  const yatak = {
    L: uzunluk,
    derinlik: 0.75 + r() * 0.5,                  // en derin yerinde (m)
    genAgiz: 4.2 + r() * 1.2, genBas: 2.0 + r() * 0.6,   // yarı üst genişlik (m): ağızda ve başta
    faz1: r() * Math.PI * 2, faz2: r() * Math.PI * 2,
    agiz: { x: iz[0].x, z: iz[0].z }, bas: { x: iz[iz.length - 1].x, z: iz[iz.length - 1].z },
    su,
  };
  const dilimler = [];
  for (let i = 0; i < iz.length - 1; i++) {
    const a = iz[i], b = iz[i + 1];
    const sx = b.x - a.x, sz = b.z - a.z, len = Math.sqrt(sx * sx + sz * sz) || 1;
    dilimler.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, dx: sx / len, dz: sz / len, len, ilen2: 1 / (len * len), s0: i * ADIM, kv: kivrim[i], y: yatak });
  }
  yatak.dilimler = dilimler;
  let kx0 = Infinity, kz0 = Infinity, kx1 = -Infinity, kz1 = -Infinity;
  for (const p of iz) { kx0 = Math.min(kx0, p.x); kx1 = Math.max(kx1, p.x); kz0 = Math.min(kz0, p.z); kz1 = Math.max(kz1, p.z); }
  yatak.kutu = { x0: kx0 - 12, z0: kz0 - 12, x1: kx1 + 12, z1: kz1 + 12 };   // ETKI payi ile
  return yatak;
}

// ---- Izgaralar (lazy) ----
const kovalar = new Map();      // ince ızgara: kova -> dilim listesi
const kabaHucreler = new Set(); // kaba süzgeç
const kurulanHucreler = new Set();
const hazirHucreler = new Set();
const tumYataklar = [];
let sonI = 1e9, sonJ = 1e9, denemeKuruldu = false, kayitSayisi = 0;

const anahtar = (i, j) => (i + 100000) * 200003 + (j + 100000);

function yatakEkle(yatak) {
  tumYataklar.push(yatak);
  for (const d of yatak.dilimler) {
    for (const [px, pz] of [[d.ax, d.az], [d.bx, d.bz]]) {
      const k = anahtar(Math.floor(px / KOVA), Math.floor(pz / KOVA));
      let liste = kovalar.get(k);
      if (!liste) { liste = []; kovalar.set(k, liste); }
      if (liste[liste.length - 1] !== d) liste.push(d);
      const i0 = Math.floor((px - ETKI) / KABA), i1 = Math.floor((px + ETKI) / KABA);
      const j0 = Math.floor((pz - ETKI) / KABA), j1 = Math.floor((pz + ETKI) / KABA);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) kabaHucreler.add(anahtar(i, j));
    }
  }
  if (kayitSayisi < 12 && typeof console !== "undefined") {
    kayitSayisi++;
    console.info("[dere] yatak: agiz (" + Math.round(yatak.agiz.x) + ", " + Math.round(yatak.agiz.z) + ") -> bas (" +
      Math.round(yatak.bas.x) + ", " + Math.round(yatak.bas.z) + "), " + Math.round(yatak.L) + " m, derinlik ~" + yatak.derinlik.toFixed(1) + " m");
  }
}

function hucreKur(i, j) {
  const k = anahtar(i, j);
  if (kurulanHucreler.has(k)) return;
  kurulanHucreler.add(k);
  for (const su of suYerleriHucre(i, j)) {
    const r = tohumluUretec(karistir(Math.round(su.x), Math.round(su.z), 41));
    if (r() > (su.cesit === "gol" ? 0.9 : 0.8)) continue;      // her suya yatak gelmez
    const adet = su.cesit === "gol" && r() < 0.4 ? 2 : 1;
    for (let a = 0; a < adet; a++) {
      const sapma = a === 0 ? 0 : (r() < 0.5 ? -1 : 1) * (0.9 + r() * 0.5);
      const yatak = yatakKur(su, karistir(Math.round(su.x), Math.round(su.z), 43 + a), sapma, 75);
      if (yatak) yatakEkle(yatak);
    }
  }
}

function hazirla(x, z) {
  const i = Math.floor(x / HUCRE), j = Math.floor(z / HUCRE);
  if (i === sonI && j === sonJ) return;
  sonI = i; sonJ = j;
  const k = anahtar(i, j);
  if (hazirHucreler.has(k)) return;
  hazirHucreler.add(k);
  // Yatak en çok ~560 m uzar: yalnız komşu hücrelerin suları bu hücreye ulaşabilir.
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) hucreKur(a, b);
  if (!denemeKuruldu && typeof location !== "undefined" && new URLSearchParams(location.search).get("dere") === "dene") {
    denemeKuruldu = true;
    // Sınama yatağı: obanın çevresinde 190 m halkada 8 adaydan en uzun yatak (gerçek su yeri gerekmez); konsola yazılır.
    let en = null;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const yatak = yatakKur({ x: Math.cos(a) * 190, z: Math.sin(a) * 190, yaricap: 6 }, 777 + k, 0, 60);
      if (yatak && (!en || yatak.L > en.L)) en = yatak;
    }
    if (en) yatakEkle(en);
  }
}

// ---- Sorgu ----
const gecici = { oyuk: 0, agirlik: 0, dis: 0 };

// Ağızdan s metre ötede yatağın derinliği (m) ve üst yarı genişliği (m); dereDeger ve dereKesitleri aynı formülü kullanır (1.10.3).
function yatakDerinligi(y, s) {
  const kalan = y.L - s;                    // baştan uzaklık
  return y.derinlik * duzgun(0, 14, s) * duzgun(0, 0.45 * y.L, kalan) * (0.88 + 0.24 * Math.sin(s * 0.037 + y.faz1));
}
function yatakGenisligi(y, s) {
  return (y.genAgiz + (y.genBas - y.genAgiz) * (s / y.L)) * (0.9 + 0.2 * Math.sin(s * 0.051 + y.faz2));
}

export function dereDeger(x, z, hedef) {
  hedef.oyuk = 0; hedef.agirlik = 0; hedef.dis = 0; hedef.kenar = 0; hedef.yonx = 0; hedef.yonz = 0;
  hazirla(x, z);
  if (!kabaHucreler.has(anahtar(Math.floor(x / KABA), Math.floor(z / KABA)))) return hedef;

  const bi = Math.floor(x / KOVA), bj = Math.floor(z / KOVA);
  let en = null, enD2 = Infinity, enT = 0;
  for (let dj = -1; dj <= 1; dj++) {
    for (let di = -1; di <= 1; di++) {
      const liste = kovalar.get(anahtar(bi + di, bj + dj));
      if (!liste) continue;
      for (let n = 0; n < liste.length; n++) {
        const d = liste[n];
        const px = x - d.ax, pz = z - d.az;
        let t = (px * d.dx + pz * d.dz) / d.len;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = px - d.dx * d.len * t, qz = pz - d.dz * d.len * t;
        const d2 = qx * qx + qz * qz;
        if (d2 < enD2) { enD2 = d2; en = d; enT = t; }
      }
    }
  }
  if (!en) return hedef;

  const y = en.y;
  const s = en.s0 + enT * en.len;           // ağızdan (kıyıdan) uzaklık
  const derinlik = yatakDerinligi(y, s);
  if (derinlik <= 0.001) return hedef;
  const genislik = yatakGenisligi(y, s);

  // Yanal uzaklık ve taraf: yatağın hangi yanında olduğumuz, eğrilik işaretiyle dış/iç kıvrım.
  const yanal = Math.sqrt(enD2);
  const taraf = en.dx * (z - en.az) - en.dz * (x - en.ax);            // çapraz çarpım: eğriliğin işaretiyle aynı sıra (+ = dönüş yönündeki yan)
  const dis = Math.max(-1, Math.min(1, taraf >= 0 ? -en.kv : en.kv));   // +1 dış kıvrım yamacı, -1 iç
  const yanalYumusak = yanal * (1 + 0.09 * Math.sin(x * 0.31 + z * 0.23));   // kenar çizgisi düz cetvel gibi olmasın
  const tabanYari = 0.38 * genislik;                                    // düz taban yarı genişliği
  const ust = 1 - 0.2 * dis;                                            // dış yamaç kısa ve dik, iç yamaç uzun ve yatık
  const yamacBoyu = Math.max((ust - 0.38) * genislik, 1.9 * derinlik);  // yamaç eğimi en çok ~40 derece kalsın (yürünebilir)
  const profil = 1 - duzgun(tabanYari, tabanYari + yamacBoyu, yanalYumusak);   // 1 = taban, 0 = üst kenar

  // Obanın çevresi korunur.
  const obaD = Math.sqrt((x - OBA.x) * (x - OBA.x) + (z - OBA.z) * (z - OBA.z));
  const koruma = duzgun(OBA_KORUMA_BAS, OBA_KORUMA_SON, obaD);

  hedef.oyuk = derinlik * profil * koruma;
  hedef.agirlik = profil * koruma * duzgun(0, 0.25 * y.derinlik, derinlik);
  hedef.dis = profil > 0 ? Math.max(0, dis) : 0;

  // 1.10.2.4: kenar bandı (üst yamacın yarısından kenarın 3,5 m ötesine) ve yatak yönü. Oyuk yok sayılacak kadar sığ yerde (baş) bant da kapanır.
  const ustKenar = tabanYari + yamacBoyu;
  hedef.kenar = duzgun(tabanYari + 0.45 * yamacBoyu, ustKenar, yanalYumusak) * (1 - duzgun(ustKenar, ustKenar + 3.5, yanalYumusak))
    * koruma * duzgun(0, 0.25 * y.derinlik, derinlik);
  hedef.yonx = en.dx; hedef.yonz = en.dz;
  return hedef;
}

// Verilen kare pencereden (x0, z0, boy) geçen yatak tabanı boyunca daireler: çim yatak tabanında ve alt yamaçta kalkar (harita.js yolDaireleri okur).
export function dereDaireleri(x0, z0, boy) {
  hazirla(x0 + boy / 2, z0 + boy / 2);
  const daireler = [];
  for (const y of tumYataklar) {
    const k = y.kutu;
    if (k.x1 < x0 || k.x0 > x0 + boy || k.z1 < z0 || k.z0 > z0 + boy) continue;
    for (const d of y.dilimler) {
      const kalan = y.L - (d.s0 + 0.5 * d.len);
      const olcek = duzgun(0.04 * y.L, 0.3 * y.L, kalan);               // baş yakınında yatak sığ: çim geri gelir
      if (olcek <= 0.05) continue;
      const s = d.s0 + 0.5 * d.len;
      const genislik = y.genAgiz + (y.genBas - y.genAgiz) * (s / y.L);
      const yaricap = Math.max(1.0, genislik * 0.62 * olcek);
      for (let t = 0; t < d.len; t += 1.5) {
        const x = d.ax + d.dx * t, z = d.az + d.dz * t;
        if (x < x0 - 4 || x > x0 + boy + 4 || z < z0 - 4 || z > z0 + boy + 4) continue;
        const o = Math.sqrt(x * x + z * z);
        if (o < OBA_KORUMA_SON) continue;
        daireler.push({ x, z, yaricap });
      }
    }
  }
  return daireler;
}

// 1.10.3: (x,z) çevresindeki (yaricap m) yatakların kesit listesi: akinti.js yatak boyunca su şeridi kurar.
// Her yatak için KALICI bir nesne döner (aynı yatak = aynı nesne; akinti.js bunu anahtar olarak kullanır):
//   { kutu, L, kesitler: [{ x, z, nx, nz, s, genislik, derinlik, tabanYari }] } (kesitler ağızdan başa, 3 m arayla; derinlik oba koruma payıyla azalmış)
export function dereKesitleri(x, z, yaricap) {
  hazirla(x, z);
  const liste = [];
  for (const y of tumYataklar) {
    const k = y.kutu;
    if (k.x1 < x - yaricap || k.x0 > x + yaricap || k.z1 < z - yaricap || k.z0 > z + yaricap) continue;
    if (!y.kesitSeti) {
      const kesitler = [];
      const ekle = (px, pz, dx, dz, s) => {
        const obaD = Math.sqrt((px - OBA.x) * (px - OBA.x) + (pz - OBA.z) * (pz - OBA.z));
        const genislik = yatakGenisligi(y, s);
        kesitler.push({
          x: px, z: pz, nx: -dz, nz: dx, s, genislik, tabanYari: 0.38 * genislik,
          derinlik: yatakDerinligi(y, s) * duzgun(OBA_KORUMA_BAS, OBA_KORUMA_SON, obaD),
        });
      };
      for (const d of y.dilimler) ekle(d.ax, d.az, d.dx, d.dz, d.s0);
      const son = y.dilimler[y.dilimler.length - 1];
      ekle(son.bx, son.bz, son.dx, son.dz, y.L);
      y.kesitSeti = { kutu: y.kutu, L: y.L, kesitler };
    }
    liste.push(y.kesitSeti);
  }
  return liste;
}

export function dereOyugu(x, z) {
  return dereDeger(x, z, gecici).oyuk;
}

export function dereler() {
  return tumYataklar.map((y) => ({
    agiz: y.agiz, bas: y.bas, uzunluk: y.L, derinlik: y.derinlik,
    yol: y.dilimler.map((d) => [d.ax, d.az]).concat([[y.bas.x, y.bas.z]]),
  }));
}
