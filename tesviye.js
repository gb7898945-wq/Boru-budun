// tesviye.js — YAPI ZEMİNİ HAZIRLIĞI (aşama 1.6.8)
// Bir yapının (otağ, ağıl, kurgan, demirci ocağı...) altını düzleyen ve çimi kaldıran GÖRÜNMEZ altyapı.
// Bu dosya ekranda hiçbir şey çizmez, THREE kullanmaz ve başka hiçbir dosyayı içe aktarmaz
// (böylece harita.js ile döngüsel yükleme olmaz). Yapıların kendisini Aşama 3 çizecek;
// o aşama yalnızca buraya bir "tesviye tanımı" ekler, gerisi (arazi, çim, bitki, taş, döküntü) kendiliğinden uyar.
//
// Bir tesviye alanı üç bölgeden oluşur (içten dışa):
//   1) taban   : yapının ayak izi + "pay" (varsayılan 1 m). Zemin tam düz, çim yok, sıkışmış çıplak toprak.
//   2) şev     : "gecis" metre genişliğinde yumuşak kazı/dolgu yamacı. Zemin doğal yüksekliğe yumuşakça döner
//                (fark büyükse şev kendiliğinden genişler, dik duvar olmaz). Toprak rengi şevin ilk yarısında solar.
//   3) doğal zemin
// Taban yüksekliği, ayak izinin içinden alınan örneklerin ortalamasıdır (kazı ile dolgu birbirine yakın kalır);
// istenirse "yukseklik" ile sabit bir değer verilebilir (ör. su kenarındaki bir yapı için).
//
// ÖNEMLİ: Tesviye tanımları dünya kurulmadan ÖNCE eklenmelidir (ana.js'te araziOlustur()'dan önce).
// Arazi, çim, bitki ve taşlar kurulurken bu alanları okur; sonradan eklenenler görünmez.
//
// Dışa açık:
//   tesviyeEkle(tanim)                    -> tesviye alanını kaydeder, kaydı döndürür
//       tanim: { ad, sekil: "daire" | "dikdortgen",
//                x, z,                    merkez (dünya)
//                yaricap,                 daire için (m)
//                en, boy, donus,          dikdörtgen için (m, m, radyan; en = yerel x, boy = yerel z)
//                pay = 1, gecis = 4,      isteğe bağlı (m)
//                yukseklik }              isteğe bağlı sabit taban yüksekliği (m)
//   tesviyeler()                          -> kayıtlı alanlar
//   tesviyeYukseklik(x, z, dogal, ornekle)-> harita.js'in yukseklik() fonksiyonu için: doğal yüksekliği düzlenmiş hale çevirir
//   tesviyeAgirligi(x, z)                 -> (x,z) noktasının hazırlanmış (çıplak, sıkışmış) zemin olma derecesi (0-1)
//   tesviyeDetay(x, z, cikti)             -> ince ayrıntı (tesviyedoku.js'in ekran kartı dokusu için): sikisma, altToprak (kazı duvarında açığa çıkan
//                                            açık renkli alt toprak), gevsek (dolgu şevinde gevşek toprak), kabartma (metre; su olugu çukuru)
//   tesviyeAltToprak(x, z)                -> yalnız alt toprak derecesi (0-1), arazi köşe rengi için
//   tesviyeIcinde(x, z, pay = 0)          -> nokta taban + pay içinde mi (taş vb. yerleşimi için)
//   tesviyeDaireleri(x0, z0, boy)         -> verilen kare pencerede çimin kalkacağı daireler (cim.js'e yolDaireleri üzerinden gider)
//   tesviyeKabaDaireleri()                -> her alan için tek büyük daire (bitki gibi tek seferlik yerleşimler için)
//   tesviyeYakinDaireleri(x, z, menzil)   -> menzildeki kaba daireler (döküntü gibi sürekli güncellenenler için)
//   tesviyeDenemesiKur()                  -> sınama alanları (adreste ?tesviye=dene varsa ana.js çağırır)

const liste = [];
let kabaDaireler = null;
let hedefBekleyen = false;
let dogalFn = null; // harita.js'in tesviyesiz yüksekliği (ilk yukseklik() çağrısında bildirilir)

// ---- Düzensiz kenar ----
// Gerçek bir yapı zemini cetvelle çizilmiş gibi durmaz: kenarı elle kazılmış, yer yer dışarı taşmıştır.
// Kenar uzaklığına, alan başına farklı bir değer gürültüsü eklenir. Sonuç hep -0,2 m ile +0,55 m arasındadır:
// yapının ayak izi ve 0,8 m payı her zaman düz tabanın içinde kalır.
function kare(i, j) {
  const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
function gurultu(x, z) {
  const x0 = Math.floor(x), z0 = Math.floor(z);
  const ux = x - x0, uz = z - z0;
  const sx = ux * ux * (3 - 2 * ux), sz = uz * uz * (3 - 2 * uz);
  const a = kare(x0, z0), b = kare(x0 + 1, z0), c = kare(x0, z0 + 1), d = kare(x0 + 1, z0 + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
function kenarBozulmasi(a, x, z) {
  const n = 0.7 * gurultu(x / 3.2 + a.faz1, z / 3.2 + a.faz2) + 0.3 * gurultu(x / 1.1 + a.faz2, z / 1.1 + a.faz1);
  return a.bozulmaGenlik * n - 0.2;
}

function sinirla(t) {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}
// Kazı (yüksek doğal zemin kesilir): dik duvar, üstte ve altta yuvarlak köşe (beşinci derece yumuşatma).
function kesProfil(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}
// Dolgu (alçak yere toprak yığılır): yatık, neredeyse doğrusal şev; yalnız tepede yuvarlak.
function dolguProfil(t) {
  return 0.55 * t + 0.45 * (t * t * (3 - 2 * t));
}

function duzgun(alt, ust, t) {
  const k = Math.min(1, Math.max(0, (t - alt) / (ust - alt)));
  return k * k * (3 - 2 * k);
}

export function tesviyeEkle(tanim) {
  const daireMi = tanim.sekil !== "dikdortgen";
  const alan = {
    ad: tanim.ad || "yapı",
    sekil: daireMi ? "daire" : "dikdortgen",
    x: tanim.x, z: tanim.z,
    yaricap: tanim.yaricap ?? 4,
    yarimEn: (tanim.en ?? 8) / 2,
    yarimBoy: (tanim.boy ?? 8) / 2,
    donus: tanim.donus ?? 0,
    pay: tanim.pay ?? 1,
    gecis: tanim.gecis ?? 4,
    hedef: tanim.yukseklik ?? null,   // taban yüksekliği (yoksa ilk kullanımda ayak izinden hesaplanır)
    sabitHedef: tanim.yukseklik != null,
    fark: 0,                          // ayak izindeki en büyük kazı/dolgu (m)
    gecisEtkin: null,                 // fark büyükse genişleyen şev genişliği
    daireListesi: null,
  };
  alan.cos = Math.cos(alan.donus);
  alan.sin = Math.sin(alan.donus);
  alan.kapsam = daireMi ? alan.yaricap : Math.hypot(alan.yarimEn, alan.yarimBoy);
  alan.faz1 = (tanim.x * 0.37 + tanim.z * 0.11) % 97;
  alan.faz2 = (tanim.z * 0.61 - tanim.x * 0.23) % 89;
  alan.bozulmaGenlik = Math.min(0.75, 0.35 + 0.05 * alan.kapsam);
  liste.push(alan);
  kabaDaireler = null;
  hedefBekleyen = true;
  return alan;
}

export function tesviyeler() {
  return liste;
}

// Ayak izinin kenarına olan işaretli uzaklık: içeride negatif, dışarıda pozitif.
function isaretliUzaklik(a, x, z) {
  const dx = x - a.x, dz = z - a.z;
  if (a.sekil === "daire") return Math.hypot(dx, dz) - a.yaricap;
  const u = Math.abs(dx * a.cos + dz * a.sin) - a.yarimEn;
  const v = Math.abs(-dx * a.sin + dz * a.cos) - a.yarimBoy;
  return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0);
}

// Düzensiz kenara göre işaretli uzaklık: tüm hesaplar (zemin yüksekliği, renk, çim, taş) bunu kullanır.
function kenarUzakligi(a, x, z) {
  return isaretliUzaklik(a, x, z) - kenarBozulmasi(a, x, z);
}

const ORNEK_YONLERI = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// Taban yüksekliğini bulmak için ayak izinin içinden dokuz örnek noktası.
function ornekNoktalari(a) {
  const noktalar = [[a.x, a.z]];
  for (const [p, q] of ORNEK_YONLERI) {
    let u, v;
    if (a.sekil === "daire") {
      const n = Math.hypot(p, q);
      u = (p / n) * a.yaricap * 0.8;
      v = (q / n) * a.yaricap * 0.8;
    } else {
      u = p * a.yarimEn * 0.8;
      v = q * a.yarimBoy * 0.8;
    }
    noktalar.push([a.x + u * a.cos - v * a.sin, a.z + u * a.sin + v * a.cos]);
  }
  return noktalar;
}

// Henüz taban yüksekliği bulunmamış alanlar için doğal zemin yüksekliğinden hesap yapar.
function hedefleriHazirla(ornekle) {
  dogalFn = ornekle;
  if (!hedefBekleyen) return;
  hedefBekleyen = false;
  for (const a of liste) {
    if (a.gecisEtkin != null) continue;
    const yukseklikler = ornekNoktalari(a).map(([x, z]) => ornekle(x, z));
    if (!a.sabitHedef) a.hedef = yukseklikler.reduce((t, y) => t + y, 0) / yukseklikler.length;
    a.fark = Math.max(...yukseklikler.map((y) => Math.abs(y - a.hedef)));
    // Fark büyükse şev genişler: dik duvar yerine yumuşak yamaç (en çok 12 m).
    a.gecisEtkin = Math.min(12, Math.max(a.gecis, 3 * a.fark));
  }
}

// harita.js'in yukseklik() fonksiyonu çağırır: dogal = tesviyesiz yükseklik, ornekle(x,z) = tesviyesiz yükseklik fonksiyonu.
// Kazı tarafında (doğal zemin tabandan yüksek) dik ve yuvarlak köşeli bir duvar, dolgu tarafında yatık bir şev oluşur.
export function tesviyeYukseklik(x, z, dogal, ornekle) {
  if (liste.length === 0) return dogal;
  hedefleriHazirla(ornekle);
  let y = dogal;
  for (const a of liste) {
    const dx = x - a.x, dz = z - a.z;
    const erim = a.kapsam + a.pay + a.gecisEtkin + 0.6;
    if (dx * dx + dz * dz > erim * erim) continue;
    const sd = kenarUzakligi(a, x, z);
    if (sd >= a.pay + a.gecisEtkin) continue;
    const kazi = y > a.hedef;
    const genislik = kazi ? a.gecisEtkin * 0.75 : a.gecisEtkin;
    const t = sinirla((sd - a.pay) / genislik);
    const w = 1 - (kazi ? kesProfil(t) : dolguProfil(t));
    if (w > 0) y += (a.hedef - y) * w;
  }
  return y;
}

// Sıkışmış çıplak zemin derecesi: tabanda 1, şevin ilk yarısında yumuşakça 0'a iner.
export function tesviyeAgirligi(x, z) {
  let enBuyuk = 0;
  for (const a of liste) {
    const dx = x - a.x, dz = z - a.z;
    const erim = a.kapsam + a.pay + a.gecis * 0.5 + 0.6;
    if (dx * dx + dz * dz > erim * erim) continue;
    const w = 1 - duzgun(a.pay - 0.15, a.pay + a.gecis * 0.45, kenarUzakligi(a, x, z));
    if (w > enBuyuk) enBuyuk = w;
  }
  return enBuyuk;
}

const gauss = (u) => Math.exp(-u * u);

// İnce ayrıntı (yalnız ekran kartı dokusu ve arazi rengi için; zemin yüksekliğini DEĞİŞTİRMEZ).
//   sikisma   : sıkışmış çıplak toprak (0-1)
//   altToprak : kazı duvarında açığa çıkan açık renkli alt toprak (0-1)
//   gevsek    : dolgu şevinde gevşek, kesekli toprak (0-1)
//   kabartma  : metre; kazı duvarının dibinde su olugu çukuru (negatif)
export function tesviyeDetay(x, z, cikti) {
  cikti.sikisma = 0; cikti.altToprak = 0; cikti.gevsek = 0; cikti.kabartma = 0;
  if (liste.length === 0 || !dogalFn) return cikti;
  for (const a of liste) {
    const dx = x - a.x, dz = z - a.z;
    const erim = a.kapsam + a.pay + a.gecisEtkin + 0.6;
    if (dx * dx + dz * dz > erim * erim) continue;
    const sd = kenarUzakligi(a, x, z);
    const sikisma = 1 - duzgun(a.pay - 0.15, a.pay + a.gecis * 0.45, sd);
    let alt = 0, gevsek = 0, kabartma = 0;
    if (sd > a.pay - 0.7 && sd < a.pay + a.gecisEtkin) {
      const fark = dogalFn(x, z) - a.hedef; // + kazı, - dolgu
      const kazi = fark > 0;
      const t = sinirla((sd - a.pay) / (kazi ? a.gecisEtkin * 0.75 : a.gecisEtkin));
      const duvar = Math.pow(Math.sin(Math.PI * t), 0.6);
      if (kazi) {
        const derin = sinirla(fark / 0.3);
        alt = derin * duvar;
        kabartma = -0.045 * gauss((sd - (a.pay - 0.1)) / 0.3) * sinirla(fark / 0.25);
      } else {
        gevsek = sinirla(-fark / 0.2) * duvar;
      }
    }
    if (sikisma > cikti.sikisma) cikti.sikisma = sikisma;
    if (alt > cikti.altToprak) cikti.altToprak = alt;
    if (gevsek > cikti.gevsek) cikti.gevsek = gevsek;
    if (kabartma < cikti.kabartma) cikti.kabartma = kabartma;
  }
  return cikti;
}

const altGecici = { sikisma: 0, altToprak: 0, gevsek: 0, kabartma: 0 };
export function tesviyeAltToprak(x, z) {
  return tesviyeDetay(x, z, altGecici).altToprak;
}

export function tesviyeIcinde(x, z, pay = 0) {
  for (const a of liste) {
    const dx = x - a.x, dz = z - a.z;
    const erim = a.kapsam + a.pay + pay + 0.6;
    if (dx * dx + dz * dz > erim * erim) continue;
    if (kenarUzakligi(a, x, z) <= a.pay + pay) return true;
  }
  return false;
}

// Çimin kalkacağı alan: taban + pay + 0,4 m (düzensiz kenara göre). İç kısım iri, kenar şeridi ince daireler;
// kenarın dışında, çiğnenmiş yerde çimin giderek seyrekleştiğini gösteren dağınık küçük çıplak yamalar.
const IC_ADIM = 1.4, IC_YARICAP = 1.2;
const KENAR_ADIMI = 0.55, KENAR_YARICAP = 0.62;
const SACAK_GENISLIK = 2.4, SACAK_ADIMI = 0.5;
function alanDaireleri(a) {
  if (a.daireListesi) return a.daireListesi;
  const sinir = a.pay + 0.4;
  const daireler = [];
  const yari = a.kapsam + sinir + SACAK_GENISLIK + 1.5;
  const adimIc = Math.ceil(yari / IC_ADIM);
  for (let j = -adimIc; j <= adimIc; j++) {
    for (let i = -adimIc; i <= adimIc; i++) {
      const x = a.x + i * IC_ADIM, z = a.z + j * IC_ADIM;
      if (kenarUzakligi(a, x, z) <= -1.8) daireler.push({ x, z, yaricap: IC_YARICAP });
    }
  }
  const adim = Math.ceil(yari / KENAR_ADIMI);
  for (let j = -adim; j <= adim; j++) {
    for (let i = -adim; i <= adim; i++) {
      const x = a.x + i * KENAR_ADIMI, z = a.z + j * KENAR_ADIMI;
      const sd = kenarUzakligi(a, x, z);
      if (sd > -2.6 && sd <= sinir) daireler.push({ x, z, yaricap: KENAR_YARICAP });
    }
  }
  const adimS = Math.ceil(yari / SACAK_ADIMI);
  for (let j = -adimS; j <= adimS; j++) {
    for (let i = -adimS; i <= adimS; i++) {
      const x = a.x + i * SACAK_ADIMI, z = a.z + j * SACAK_ADIMI;
      const sd = kenarUzakligi(a, x, z) - sinir;
      if (sd <= 0 || sd > SACAK_GENISLIK) continue;
      const olasilik = 0.55 * Math.pow(1 - sd / SACAK_GENISLIK, 1.6);
      if (kare(i * 3.1 + a.faz1, j * 5.7 + a.faz2) < olasilik) {
        daireler.push({ x: x + (kare(i, j + 9) - 0.5) * 0.4, z: z + (kare(i + 7, j) - 0.5) * 0.4, yaricap: 0.2 + 0.22 * kare(i + 3, j + 5) });
      }
    }
  }
  a.daireListesi = daireler;
  return daireler;
}

export function tesviyeDaireleri(x0, z0, boy) {
  const sonuc = [];
  for (const a of liste) {
    const pay = a.kapsam + a.pay + SACAK_GENISLIK + 2;
    if (a.x + pay < x0 || a.x - pay > x0 + boy || a.z + pay < z0 || a.z - pay > z0 + boy) continue;
    for (const d of alanDaireleri(a)) {
      if (d.x + d.yaricap < x0 || d.x - d.yaricap > x0 + boy || d.z + d.yaricap < z0 || d.z - d.yaricap > z0 + boy) continue;
      sonuc.push(d);
    }
  }
  return sonuc;
}

export function tesviyeKabaDaireleri() {
  if (!kabaDaireler) kabaDaireler = liste.map((a) => ({ x: a.x, z: a.z, yaricap: a.kapsam + a.pay + 0.6 + a.bozulmaGenlik }));
  return kabaDaireler;
}

export function tesviyeYakinDaireleri(x, z, menzil) {
  const sonuc = [];
  for (const d of tesviyeKabaDaireleri()) {
    if (Math.hypot(d.x - x, d.z - z) <= menzil + d.yaricap) sonuc.push(d);
  }
  return sonuc;
}

// Sınama alanları: adreste ?tesviye=dene varsa üç alan kurulur (normal oyunda hiçbir şey eklenmez).
// zeminYuksekligi: harita.js'teki yukseklik (kurganın yükseltilmiş tabanı için). Konumlar kalıntı noktalarından,
// kül/tezek yığınlarından ve patikalardan uzak seçilmiştir; otağ ve ağıl eğimli yerlerdedir (kazı/dolgu görünsün diye).
export function tesviyeDenemesiKur(zeminYuksekligi) {
  const kurgan = { x: 9, z: 36 };
  tesviyeEkle({ ad: "Kurgan tabanı", sekil: "daire", x: kurgan.x, z: kurgan.z, yaricap: 2.6, gecis: 5, yukseklik: zeminYuksekligi(kurgan.x, kurgan.z) + 0.8 });
  tesviyeEkle({ ad: "Otağ tabanı", sekil: "daire", x: 66, z: -9, yaricap: 4.2 });
  tesviyeEkle({ ad: "Ağıl tabanı", sekil: "dikdortgen", x: -39, z: 60, en: 14, boy: 9, donus: 0.5, gecis: 5 });
  console.info("[tesviye] sınama alanları (x, z): Kurgan tabanı (9, 36), Otağ tabanı (66, -9), Ağıl tabanı (-39, 60)");
}
