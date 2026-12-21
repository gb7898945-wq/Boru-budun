// dokuntu.js — ZEMİN DÖKÜNTÜLERİ (aşama 1.4)
// Çakıl, taş, dal, saman, kuru yaprak, ot öbekleri (kılaç, yavşan, diken), tezek, kemik.
// Dış model/resim yok: geometri ve renkler koddan üretilir (köşe renkleri).
// Kullanım: const dokuntu = dokuntuOlustur(); sahne.add(dokuntu.mesh);
//           her karede: dokuntu.guncelle(kamera.position, kazma.daireler, karOrtusu.seviye());
// kar-9 (1.8.4.5c): kar örtüsü olan yerde döküntü kar kalınlığı kadar gömülür (karortusu.js `karKalinligiG`, zemindeki kar ile aynı gürültü): küçükler tamamen kaybolur,
//   büyükler kısmen görünür; temas gölgesi solar. Kar çekilince geri çıkar. Seviye 1/50 adımla değişince hücreler yeniden doldurulur (gölgelendirici değişmedi).
// dere-4 (1.10.2.4): kurumuş dere yatağında sürüklenmiş döküntü (`dere.js` `dereDeger`'i okur): suyun getirip bıraktığı kütükler ve kuru dallar
//   yatak yönüne paralel yatar (dış kıvrımda ve kenarda daha çok), yuvarlak çakıl öbekleri çakıllı tabanda toplanır, yatağın üst kenarında kurumuş ot öbekleri biter.
//   Yeni türler listelerin SONUNA eklendi (eski türlerin sırası ve rastgele dizileri değişmez); `dere: true` olan türler yatak dışında hiç aday üretmez.
// İki katman: YAKIN (ufak kırıntı, sık, kısa menzil) ve UZAK (iri parça, uzun menzil).
// Menzil sonunda parçalar küçülerek kaybolur (aniden belirme olmaz). Çarpışma yok.

import * as THREE from "three";
import { yukseklik, bolgeAgirliklari, yolAgirligi } from "./harita.js";
import { karGurultuDegeri, karKalinligiG, karEriyik, karSicakKademe } from "./karortusu.js";
import { dereDeger } from "./dere.js"; // 1.10.2.4: yatak ağırlığı, kenar bandı ve yön

const ARAZI_YARI = 150, KARE = 1.875; // harita.js / dunya.js köşe aralığı
const YUKARI = new THREE.Vector3(0, 1, 0);

export function tohumluUretec(tohum) {
  let durum = tohum >>> 0;
  return () => {
    durum = (durum + 0x6d2b79f5) >>> 0;
    let t = Math.imul(durum ^ (durum >>> 15), durum | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Üç boyutlu yumuşak gürültü (taş yüzeyi ve leke için).
export function gurultu(x, y, z) {
  const h = (a, b, c) => { const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return n - Math.floor(n); };
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const s = (t) => t * t * (3 - 2 * t);
  const u = s(x - i), v = s(y - j), w = s(z - k);
  const ara = (a, b, t) => a + (b - a) * t;
  return ara(
    ara(ara(h(i, j, k), h(i + 1, j, k), u), ara(h(i, j + 1, k), h(i + 1, j + 1, k), u), v),
    ara(ara(h(i, j, k + 1), h(i + 1, j, k + 1), u), ara(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v),
    w);
}

export const renk = (hex) => new THREE.Color(hex);
export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// Üçgen biriktirici: konum + normal + köşe rengi.
export function orgu() {
  const konum = [], normal = [], boya = [];
  const n = v3(), e1 = v3(), e2 = v3();
  return {
    // noktalar: 3 Vector3; renkler: 3 Color; normaller verilmezse yüz normali.
    ucgen(noktalar, renkler, normaller) {
      if (!normaller) n.crossVectors(e1.subVectors(noktalar[1], noktalar[0]), e2.subVectors(noktalar[2], noktalar[0])).normalize();
      for (let k = 0; k < 3; k++) {
        const p = noktalar[k], c = renkler[k], m = normaller ? normaller[k] : n;
        konum.push(p.x, p.y, p.z);
        normal.push(m.x, m.y, m.z);
        boya.push(c.r, c.g, c.b);
      }
    },
    bitir() {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(konum, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(boya, 3));
      return g;
    },
  };
}

// Taş: gürültüyle bozulmuş küre, düz kırık yüzler, damarlı renk, altı koyu, üstünde yer yer liken.
// yuvarlak (0-1, 1.10.2.4): dere çakılı gibi suyla aşınmış taş için yüzey tümsekliğini azaltır; 0 = eski davranış (birebir aynı).
export function tasGeometrisi({ tohum, ayrinti, yassi, koseli, anaRenk, liken = 0, yuvarlak = 0 }) {
  const rastgele = tohumluUretec(tohum);
  const kaynak = new THREE.IcosahedronGeometry(1, ayrinti).attributes.position;
  const kesikler = Array.from({ length: koseli }, () => ({
    yon: v3(rastgele() - 0.5, rastgele() - 0.5, rastgele() - 0.5).normalize(), sinir: 0.55 + rastgele() * 0.3,
  }));
  const ana = renk(anaRenk), likenRengi = renk(0xa3a266), koyu = renk(0x3d372e);
  const nokta = (i) => {
    const p = v3().fromBufferAttribute(kaynak, i);
    const olcek = 0.72 + 0.55 * gurultu(p.x * 1.6 + tohum, p.y * 1.6, p.z * 1.6) + 0.14 * gurultu(p.x * 5, p.y * 5 + tohum, p.z * 5);
    p.multiplyScalar(yuvarlak ? 1.065 + (1 - 0.6 * yuvarlak) * (olcek - 1.065) : olcek);
    for (const { yon, sinir } of kesikler) {
      const tasan = p.dot(yon) - sinir;
      if (tasan > 0) p.addScaledVector(yon, -tasan);
    }
    p.y *= yassi;
    return p;
  };
  const boya = (p) => {
    const c = ana.clone().multiplyScalar(0.7 + 0.45 * gurultu(p.x * 4, p.y * 4, p.z * 4 + tohum) + 0.25 * gurultu(p.x * 11, p.y * 11, p.z * 11));
    if (p.y > 0 && liken) c.lerp(likenRengi, liken * Math.max(0, gurultu(p.x * 3 + 9, p.y * 3, p.z * 3) - 0.55) * 3);
    return c.lerp(koyu, Math.min(0.7, Math.max(0, -p.y / yassi + 0.15)));
  };
  const o = orgu();
  for (let i = 0; i < kaynak.count; i += 3) {
    const p = [nokta(i), nokta(i + 1), nokta(i + 2)];
    // Yüz normali merkezden dışa yönle harmanlanır: köşeli ama yontma plastik gibi durmaz.
    const yuz = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize();
    o.ucgen(p, p.map(boya), p.map((q) => v3(q.x, q.y / (yassi * yassi), q.z).normalize().add(yuz).normalize()));
  }
  return o.bitir();
}

// Noktalar boyunca incelen, yuvarlak kesitli çubuk (dal, sap, kemik). Uçlar kapalı.
export function cubuk(o, noktalar, yaricaplar, renkAl, yuz = 5, kap = null) {
  const halkalar = noktalar.map((m, i) => {
    const yon = noktalar[Math.min(i + 1, noktalar.length - 1)].clone().sub(noktalar[Math.max(i - 1, 0)]).normalize();
    const yan = Math.abs(yon.y) > 0.95 ? v3(1, 0, 0) : v3(0, 1, 0).cross(yon).normalize();
    const ust = yon.clone().cross(yan);
    return Array.from({ length: yuz }, (_, k) => {
      const a = (k / yuz) * Math.PI * 2;
      const n = yan.clone().multiplyScalar(Math.cos(a)).addScaledVector(ust, Math.sin(a));
      return { n, p: m.clone().addScaledVector(n, yaricaplar[i]), c: renkAl(i, k) };
    });
  });
  const ekle = (a, b, c) => o.ucgen([a.p, b.p, c.p], [a.c, b.c, c.c], [a.n, b.n, c.n]);
  for (let i = 0; i + 1 < halkalar.length; i++) {
    for (let k = 0; k < yuz; k++) {
      const s = (k + 1) % yuz;
      ekle(halkalar[i][k], halkalar[i][s], halkalar[i + 1][k]);
      ekle(halkalar[i][s], halkalar[i + 1][s], halkalar[i + 1][k]);
    }
  }
  for (const [halka, ters] of [[halkalar[0], true], [halkalar[halkalar.length - 1], false]]) {
    for (let k = 1; k + 1 < yuz; k++) {
      const u = ters ? [halka[0], halka[k + 1], halka[k]] : [halka[0], halka[k], halka[k + 1]];
      o.ucgen(u.map((q) => q.p), kap || [renk(0xb59a72), renk(0xa58a63), renk(0x96794f)]); // kırık uç: açık odun
    }
  }
}

// Eğri büğrü, çatallı kuru dal (yaklaşık 1 birim boy).
function dalGeometrisi(tohum, catal, anaRenk) {
  const rastgele = tohumluUretec(tohum);
  const ana = renk(anaRenk);
  const boya = (i, k) => ana.clone().multiplyScalar(0.65 + 0.7 * gurultu(i * 1.7 + tohum, k * 1.3, 0.5));
  const o = orgu();
  const govde = Array.from({ length: 7 }, (_, i) => v3(-0.5 + i / 6, 0.012 * rastgele(), (rastgele() - 0.5) * 0.13));
  cubuk(o, govde, govde.map((_, i) => 0.032 - 0.0035 * i + 0.006 * rastgele()), boya);
  for (let c = 0; c < catal; c++) {
    const bas = govde[1 + Math.floor(rastgele() * 4)];
    const aci = (rastgele() < 0.5 ? -1 : 1) * (0.5 + rastgele() * 0.7), boy = 0.18 + rastgele() * 0.25;
    const orta = bas.clone().add(v3(Math.cos(aci) * boy * 0.5, 0.025 * rastgele(), Math.sin(aci) * boy * 0.5));
    const uc = orta.clone().add(v3(Math.cos(aci * 0.6) * boy * 0.5, 0.05 * rastgele(), Math.sin(aci * 0.6) * boy * 0.5));
    cubuk(o, [bas, orta, uc], [0.016, 0.01, 0.003], boya, 4);
  }
  return o.bitir();
}

// Sürüklenmiş kütük (1.10.2.4): suyun getirip bıraktığı, kabuğu soyulmuş, güneşte ağarmış kalın gövde parçası.
// Yaklaşık 1 birim boy, x ekseninde (-0.5 .. 0.5); kalın uçta (x < 0) birkaç kök kütüğü, gövdede iki kırık dal kökü.
function kutukGeometrisi(tohum, yuz) {
  const rastgele = tohumluUretec(tohum);
  const o = orgu();
  const ana = renk(0x8b8373);
  const boya = (i, k) => ana.clone().multiplyScalar(0.6 + 0.5 * gurultu(i * 1.3 + tohum, k * 2.1, 1.7) + 0.22 * gurultu(i * 4.1, k * 5.3 + tohum, 0.3));
  const kap = [renk(0x9a8d73), renk(0x8a7d64), renk(0x7a6d56)]; // kırık uç: yıllanmış odun, taze dal kadar açık değil
  const halka = 7;
  const govde = Array.from({ length: halka }, (_, i) => v3(-0.5 + i / (halka - 1), 0.01 * Math.sin(i * 1.9 + tohum), (rastgele() - 0.5) * 0.05));
  const yaricap = govde.map((_, i) => 0.088 * (1 - 0.3 * i / (halka - 1)) * (0.9 + 0.2 * rastgele()));
  cubuk(o, govde, yaricap, boya, yuz, kap);
  for (let c = 0; c < 2; c++) { // kırık dal kökleri
    const bas = govde[1 + Math.floor(rastgele() * 4)].clone();
    const yon = v3((rastgele() - 0.5) * 0.5, 0.8, (rastgele() - 0.5) * 0.9).normalize();
    cubuk(o, [bas, bas.clone().addScaledVector(yon, 0.1 + 0.08 * rastgele())], [0.028, 0.018], boya, 4, kap);
  }
  for (let k = 0; k < 3; k++) { // kalın uçta kök kütükleri
    const a = (k / 3) * Math.PI * 2 + rastgele();
    const bas = v3(-0.46, 0, 0), son = v3(-0.62 - 0.12 * rastgele(), Math.cos(a) * 0.13, Math.sin(a) * 0.13);
    cubuk(o, [bas, bas.clone().lerp(son, 0.55).add(v3(0, 0.015, 0)), son], [0.045, 0.03, 0.012], boya, 4, kap);
  }
  return o.bitir();
}

// Kırılmış dalın bir yarısı (x: -0.5 .. 0). Renk örnekle çarpılır: beyaz tabanlı, uç açık odun.
function yariDalGeometrisi(tohum) {
  const rastgele = tohumluUretec(tohum);
  const boya = (i, k) => renk(0xffffff).multiplyScalar(0.65 + 0.7 * gurultu(i * 1.7 + tohum, k * 1.3, 0.5));
  const o = orgu();
  const govde = Array.from({ length: 4 }, (_, i) => v3(-0.5 + i / 6, 0.012 * rastgele(), (rastgele() - 0.5) * 0.1));
  cubuk(o, govde, [0.032, 0.0295, 0.0265, 0.0235], boya, 5, [renk(0x2a2a28).multiplyScalar(0), renk(0xffffff), renk(0xffffff)].map((c) => c.set(1.7, 1.5, 1.2)));
  const bas = govde[1], aci = 0.9, boy = 0.22;
  const orta = bas.clone().add(v3(Math.cos(aci) * boy * 0.5, 0.02, Math.sin(aci) * boy * 0.5));
  const uc = orta.clone().add(v3(Math.cos(aci * 0.6) * boy * 0.5, 0.04, Math.sin(aci * 0.6) * boy * 0.5));
  cubuk(o, [bas, orta, uc], [0.016, 0.01, 0.003], boya, 4);
  return o.bitir();
}

// Kıvrılarak incelen tek ot yaprağı. Normal yukarı ağırlıklıdır: arkadan bakınca kararmaz.
function yaprakEkle(o, { kok, aci, boy, en, yatma, dip, uc, parca = 3 }) {
  const ileri = v3(Math.cos(aci), 0, Math.sin(aci)), yan = v3(-ileri.z, 0, ileri.x);
  const kesit = [];
  for (let i = 0; i <= parca; i++) {
    const t = i / parca;
    const orta = kok.clone().addScaledVector(ileri, yatma * boy * t * t);
    orta.y += boy * t * (1 - 0.45 * yatma * t);
    const w = en * (1 - t * 0.92);
    const n = v3(0, 1, 0).addScaledVector(ileri, 0.45).normalize();
    kesit.push({ a: orta.clone().addScaledVector(yan, w), b: orta.clone().addScaledVector(yan, -w), c: dip.clone().lerp(uc, t), n });
  }
  for (let i = 0; i < parca; i++) {
    const p = kesit[i], q = kesit[i + 1];
    o.ucgen([p.a, p.b, q.a], [p.c, p.c, q.c], [p.n, p.n, q.n]);
    o.ucgen([p.b, q.b, q.a], [p.c, q.c, q.c], [p.n, q.n, q.n]);
  }
}

// Ot öbeği: yaprak demeti; istenirse tüylü başak (kılaç otu).
function obekGeometrisi({ tohum, yaprak, boy, yatma, en, dip, uc, basak = 0 }) {
  const rastgele = tohumluUretec(tohum);
  const o = orgu();
  const d = renk(dip), u = renk(uc);
  for (let i = 0; i < yaprak; i++) {
    const aci = rastgele() * Math.PI * 2, r = Math.sqrt(rastgele()) * 0.28, ton = 0.75 + rastgele() * 0.5;
    yaprakEkle(o, {
      kok: v3(Math.cos(aci) * r, 0, Math.sin(aci) * r), aci: aci + (rastgele() - 0.5) * 1.2,
      boy: boy * (0.45 + rastgele() * 0.75), en, yatma: yatma * (0.3 + rastgele()),
      dip: d.clone().multiplyScalar(ton), uc: u.clone().multiplyScalar(ton),
    });
  }
  for (let i = 0; i < basak; i++) {
    const aci = rastgele() * Math.PI * 2, h = boy * (1.1 + rastgele() * 0.6);
    const tepe = v3(Math.cos(aci) * h * 0.3, h, Math.sin(aci) * h * 0.3);
    cubuk(o, [v3(0, 0, 0), tepe.clone().multiplyScalar(0.55).add(v3(0, h * 0.08, 0)), tepe], [0.012, 0.009, 0.006], () => u.clone(), 3);
    for (let k = 0; k < 7; k++) {
      yaprakEkle(o, {
        kok: tepe, aci: aci + (rastgele() - 0.5) * 1.5, boy: h * (0.15 + rastgele() * 0.25), en: 0.012, yatma: 1.3,
        dip: renk(0xd8cba4), uc: renk(0xf0e8cf), parca: 2,
      });
    }
  }
  return o.bitir();
}

// Kuru diken: dallanan sert saplar, uçlarda küçük dikenli başlar.
function dikenGeometrisi(tohum, anaRenk) {
  const rastgele = tohumluUretec(tohum);
  const o = orgu();
  const c = renk(anaRenk);
  const boya = () => c.clone().multiplyScalar(0.75 + rastgele() * 0.5);
  for (let s = 0; s < 4; s++) {
    const aci = rastgele() * Math.PI * 2, ac = 0.15 + rastgele() * 0.45, h = 0.6 + rastgele() * 0.5;
    const orta = v3(Math.cos(aci) * ac * 0.4, h * 0.55, Math.sin(aci) * ac * 0.4);
    const tepe = v3(Math.cos(aci) * ac, h, Math.sin(aci) * ac);
    cubuk(o, [v3(0, 0, 0), orta, tepe], [0.022, 0.014, 0.007], boya, 3);
    for (const bas of [orta, tepe, orta.clone().lerp(tepe, 0.5)]) {
      const uc = bas.clone().add(v3((rastgele() - 0.5) * 0.4, rastgele() * 0.2, (rastgele() - 0.5) * 0.4));
      cubuk(o, [bas, uc], [0.008, 0.004], boya, 3);
      for (let k = 0; k < 4; k++) {
        const diken = uc.clone().add(v3(rastgele() - 0.5, rastgele() - 0.3, rastgele() - 0.5).multiplyScalar(0.16));
        cubuk(o, [uc, diken], [0.008, 0.001], boya, 3);
      }
    }
  }
  return o.bitir();
}

// Yere yatmış saman çöpleri.
function samanGeometrisi(tohum) {
  const rastgele = tohumluUretec(tohum);
  const o = orgu();
  const tonlar = [0xa89660, 0x8c7a4c, 0xb8a874, 0x736038].map(renk);
  const n = v3(0, 1, 0);
  for (let i = 0; i < 18; i++) {
    const m = v3(rastgele() - 0.5, 0.01 + rastgele() * 0.04, rastgele() - 0.5);
    const aci = rastgele() * Math.PI, boy = 0.08 + rastgele() * 0.2;
    const d = v3(Math.cos(aci) * boy, (rastgele() - 0.5) * 0.03, Math.sin(aci) * boy);
    const g = v3(-Math.sin(aci) * 0.007, 0, Math.cos(aci) * 0.007);
    const c = tonlar[Math.floor(rastgele() * 4)];
    o.ucgen([m.clone().sub(d).add(g), m.clone().add(d), m.clone().sub(d).sub(g)], [c, c, c], [n, n, n]);
  }
  return o.bitir();
}

// Kuru, kıvrık küçük yapraklar: sivri uçlu oval, orta damarı çukur, kenarı kalkık.
function kuruYaprakGeometrisi(tohum) {
  const rastgele = tohumluUretec(tohum);
  const o = orgu();
  const tonlar = [0x8f6f3c, 0xa88c4e, 0x77603a, 0xb7a064].map(renk);
  for (let i = 0; i < 9; i++) {
    const m = v3((rastgele() - 0.5) * 0.9, 0.02, (rastgele() - 0.5) * 0.9);
    const aci = rastgele() * Math.PI * 2, boy = 0.06 + rastgele() * 0.05, c = tonlar[Math.floor(rastgele() * 4)];
    const ileri = v3(Math.cos(aci), 0, Math.sin(aci)), yan = v3(-ileri.z, 0, ileri.x);
    const kivrim = rastgele() * 0.5, koyu = c.clone().multiplyScalar(0.7);
    const nokta = (t, w) => m.clone().addScaledVector(ileri, t * boy).addScaledVector(yan, w * boy)
      .add(v3(0, boy * (kivrim * t * t + 0.35 * Math.abs(w)), 0));
    const ust = () => { const n = v3((rastgele() - 0.5) * 0.5, 1, (rastgele() - 0.5) * 0.5).normalize(); return [n, n, n]; };
    const damar = [-1, -0.45, 0.15, 0.65, 1].map((t) => nokta(t, 0));
    for (const taraf of [1, -1]) {
      const kenar = [[-1, 0], [-0.55, 0.38], [0.05, 0.48], [0.62, 0.28], [1, 0]].map(([t, w]) => nokta(t, w * taraf));
      for (let k = 0; k < 4; k++) {
        if (k > 0) o.ucgen([damar[k], kenar[k], damar[k + 1]], [koyu, c, koyu], ust());
        if (k < 3) o.ucgen([damar[k + 1], kenar[k], kenar[k + 1]], [koyu, c, c], ust());
      }
    }
  }
  return o.bitir();
}

// Ağarmış uzun kemik.
function kemikGeometrisi() {
  const o = orgu();
  const boya = (i, k) => renk(0xd9d0b8).multiplyScalar(0.75 + 0.35 * gurultu(i * 2.1, k * 1.9, 3));
  const n = [-0.5, -0.43, -0.3, 0, 0.3, 0.43, 0.5].map((x) => v3(x, 0.02 * Math.cos(x * 3), 0.03 * x * x));
  cubuk(o, n, [0.05, 0.085, 0.042, 0.035, 0.045, 0.09, 0.055], boya, 7);
  return o.bitir();
}

// Temas gölgesi: parçayı zemine oturtan yumuşak koyu daire (ortası koyu, kenarı saydam).
function golgeGeometrisi() {
  const konum = [], boya = [];
  const dilim = 10;
  for (let k = 0; k < dilim; k++) {
    const a = (k / dilim) * Math.PI * 2, b = ((k + 1) / dilim) * Math.PI * 2;
    konum.push(0, 0, 0, Math.cos(b), 0, Math.sin(b), Math.cos(a), 0, Math.sin(a));
    boya.push(0, 0, 0, 0.55, 0, 0, 0, 0, 0, 0, 0, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(konum, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(boya, 4));
  return g;
}

// Menzil sonuna doğru parçayı küçülterek gizler.
// puruz: taş, dal ve kemik yüzeyine kodla ince tane/leke ekler.
function solmaEkle(malzeme, menzil, puruz = false) {
  malzeme.onBeforeCompile = (g) => {
    g.vertexShader = g.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\n" +
      "float uzak = distance(instanceMatrix[3].xz, cameraPosition.xz);\n" +
      "transformed *= 1.0 - smoothstep(" + (menzil * 0.7).toFixed(1) + ", " + menzil.toFixed(1) + ", uzak);");
    if (!puruz) return;
    g.vertexShader = "varying vec3 vYer;\n" + g.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\nvYer = (instanceMatrix * vec4(transformed, 1.0)).xyz;");
    g.fragmentShader = "varying vec3 vYer;\n" +
      "float dHash(vec3 p) { p = fract(p * 0.3183099 + 0.1) * 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\n" +
      "float dGur(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);\n" +
      "  return mix(mix(mix(dHash(i), dHash(i + vec3(1,0,0)), f.x), mix(dHash(i + vec3(0,1,0)), dHash(i + vec3(1,1,0)), f.x), f.y),\n" +
      "             mix(mix(dHash(i + vec3(0,0,1)), dHash(i + vec3(1,0,1)), f.x), mix(dHash(i + vec3(0,1,1)), dHash(i + vec3(1,1,1)), f.x), f.y), f.z); }\n" +
      g.fragmentShader.replace("#include <color_fragment>",
        "#include <color_fragment>\n" +
        "float yakinlik = 1.0 - smoothstep(4.0, 14.0, length(vViewPosition));\n" +
        "diffuseColor.rgb *= 1.0 + yakinlik * (1.1 * (dGur(vYer * 45.0) - 0.5) + 0.8 * (dGur(vYer * 160.0) - 0.5));");
  };
  malzeme.customProgramCacheKey = () => "dokuntu-" + menzil + puruz;
  return malzeme;
}

const KAR_GOM_ADIM = 50; // kar seviyesi bu kadar kademeye bölünür; kademe değişince döküntü matrisleri yenilenir
const gecMatris = new THREE.Matrix4(), gecGolge = new THREE.Matrix4(), karSonuc = {};

export function dokuntuOlustur() {
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const oran = dokunmatik ? 0.75 : 1;

  // ---- Türler ----
  // adet: 100 m² başına aday. olcek: [en küçük, en büyük] (m). gom: zemine gömülme / kaldırma (ölçek katı).
  // golge: temas gölgesi yarıçapı (ölçek katı). kume: kaçlık öbekler halinde.
  const sert = { kuru: 1, ciplak: 1, cakil: 1 };
  const yakin = [
    ...[[11, 0.62, 5, 0x878073], [23, 0.45, 8, 0x8a7a64], [37, 0.8, 2, 0x9d9587]].map(([tohum, yassi, koseli, anaRenk]) => ({
      geo: tasGeometrisi({ tohum, ayrinti: dokunmatik ? 0 : 1, yassi, koseli, anaRenk }),
      sert: 0.95, adet: 190, olcek: [0.018, 0.075], gom: 0.2, golge: 1.8, kume: 6, yay: 0.9,
      sans: (b, yol) => 0.4 + 0.6 * b.cakil + 0.35 * b.ciplak + 0.3 * yol,
    })),
    ...[5, 19].map((tohum) => ({
      geo: samanGeometrisi(tohum), adet: 120, olcek: [0.2, 0.45], gom: 0, golge: 0, kume: 3, yay: 0.7,
      sans: (b, yol, cayir) => (0.45 * cayir + 0.9 * b.kuru + 0.3 * b.ciplak + 0.1 * b.cakil) * (1 - 0.8 * yol),
    })),
    {
      geo: kuruYaprakGeometrisi(8), adet: 30, olcek: [0.25, 0.5], gom: -0.01, golge: 0, kume: 2, yay: 0.6,
      sans: (b, yol, cayir) => (0.55 * cayir + 0.4 * b.kuru + 0.2 * b.ciplak) * (1 - yol), cift: true,
    },
    {
      geo: dalGeometrisi(91, 2, 0x9c8260), sert: 0.5, kirilir: true, taban: 0x9c8260, adet: 36, olcek: [0.18, 0.45], gom: 0.028, golge: 0.3, kume: 3, yay: 0.5,
      sans: (b, yol, cayir) => (0.5 * cayir + 0.7 * b.kuru + 0.4 * b.ciplak) * (1 - 0.8 * yol),
    },
    // ---- 1.10.2.4: kurumuş dere yatağı (yalnız yatakta ya da kenarında aday üretir; sans'ın 4. girdisi dereDeger sonucudur) ----
    { // yuvarlak çakıl öbekleri: çakıllı tabanda toplanır, suyla aşınmış (yuvarlak) taşlar
      geo: tasGeometrisi({ tohum: 131, ayrinti: 1, yassi: 0.55, koseli: 0, anaRenk: 0x9a9384, yuvarlak: 1 }),
      dere: true, sert: 0.9, adet: 70, olcek: [0.022, 0.085], gom: 0.25, golge: 1.5, kume: 9, yay: 0.8,
      sans: (b, yol, cayir, d) => d.agirlik * (0.1 + 0.9 * b.cakil) * (1 - yol),
    },
    { // sürüklenmiş kuru dal: ağarmış, yatak yönüne paralel
      geo: dalGeometrisi(137, 3, 0x8d8574), dere: true, yonlu: 0.7, sert: 0.5, kirilir: true, taban: 0x8d8574,
      adet: 30, olcek: [0.25, 0.6], gom: 0.028, golge: 0.3, kume: 3, yay: 0.9,
      sans: (b, yol, cayir, d) => Math.min(1, d.agirlik * (0.5 + 0.4 * d.dis) + 0.15 * d.kenar) * (1 - 0.8 * yol),
    },
    { // yatak kenarında kurumuş, ağarmış ot öbeği
      geo: obekGeometrisi({ tohum: 139, yaprak: dokunmatik ? 10 : 18, boy: 0.55, yatma: 0.85, en: 0.022, dip: 0x78683c, uc: 0xe6d7a0 }),
      dere: true, adet: 45, olcek: [0.22, 0.5], gom: 0, golge: 0.4, kume: 4, yay: 0.7, cift: true,
      sans: (b, yol, cayir, d) => 0.9 * d.kenar * (1 - yol),
    },
  ];
  const uzak = [
    ...[[41, 0.55, 6, 0x8d877b, 1], [53, 0.75, 9, 0x796d5c, 0.6], [67, 0.38, 4, 0x8a8071, 0.9]].map(([tohum, yassi, koseli, anaRenk, liken]) => ({
      geo: tasGeometrisi({ tohum, ayrinti: dokunmatik ? 1 : 2, yassi, koseli, anaRenk, liken }),
      sert: 0.95, adet: 6, olcek: [0.08, 0.26], gom: 0.18, golge: 1.6, kume: 3, yay: 0.8,
      sans: (b) => 0.4 + 0.6 * b.cakil + 0.35 * b.ciplak,
    })),
    ...[[3, 2, 0x8a7458], [13, 4, 0x6a543c], [29, 3, 0x9a8a70]].map(([tohum, catal, anaRenk]) => ({
      geo: dalGeometrisi(tohum, catal, anaRenk), sert: 0.5, kirilir: true, taban: anaRenk, adet: 3, olcek: [0.4, 1.1], gom: 0.028, golge: 0.3, kume: 2, yay: 1,
      sans: (b, yol, cayir) => (0.55 * cayir + 0.8 * b.kuru + 0.45 * b.ciplak) * (1 - yol),
    })),
    { // sarı kuru ot öbeği
      geo: obekGeometrisi({ tohum: 71, yaprak: dokunmatik ? 24 : 48, boy: 1, yatma: 0.7, en: 0.035, dip: 0x6f5c33, uc: 0xe0c984 }),
      adet: 30, olcek: [0.14, 0.4], gom: 0, golge: 0.55, kume: 4, yay: 0.9, cift: true,
      sans: (b, yol, cayir) => (0.55 * cayir + b.kuru + 0.35 * b.ciplak) * (1 - yol),
    },
    { // kılaç otu: ince yaprak ve tüylü başak
      geo: obekGeometrisi({ tohum: 83, yaprak: dokunmatik ? 16 : 24, boy: 0.8, yatma: 0.55, en: 0.02, dip: 0x6b6a38, uc: 0xc8b878, basak: dokunmatik ? 4 : 6 }),
      adet: 11, olcek: [0.3, 0.6], gom: 0, golge: 0.45, kume: 5, yay: 1.3, cift: true,
      sans: (b, yol, cayir) => (0.45 * cayir + 0.8 * b.kuru) * (1 - yol),
    },
    { // yavşan: gümüşi yeşil bodur öbek
      geo: obekGeometrisi({ tohum: 97, yaprak: dokunmatik ? 34 : 80, boy: 0.55, yatma: 0.9, en: 0.03, dip: 0x4f5b3c, uc: 0xaab39a }),
      adet: 9, olcek: [0.25, 0.55], gom: 0, golge: 0.7, kume: 4, yay: 1.2, cift: true,
      sans: (b, yol, cayir) => (0.5 * cayir + 0.6 * b.kuru + 0.45 * b.ciplak + 0.3 * b.cakil) * (1 - yol),
    },
    {
      geo: dikenGeometrisi(101, 0xa58d62), adet: 3, olcek: [0.22, 0.5], gom: 0, golge: 0.45, kume: 3, yay: 1.1,
      sans: (b, yol, cayir) => (0.15 * cayir + 0.6 * b.kuru + 0.7 * b.ciplak + 0.4 * b.cakil) * (1 - yol),
    },
    { // tezek
      geo: tasGeometrisi({ tohum: 113, ayrinti: 1, yassi: 0.32, koseli: 0, anaRenk: 0x4f3d26 }),
      sert: 0.9, adet: 1.2, olcek: [0.07, 0.13], gom: 0.15, golge: 1.5, kume: 4, yay: 0.6, sans: (b) => 0.6 - 0.3 * b.cakil,
    },
    { geo: kemikGeometrisi(), sert: 0.5, adet: 0.12, olcek: [0.25, 0.5], gom: 0.04, golge: 0.35, kume: 1, yay: 0, sans: () => sert.kuru },
    // ---- 1.10.2.4: kurumuş dere yatağı ----
    { // sürüklenmiş kütük: dış kıvrımda ve kenarda takılı kalır, yatak yönüne paralel
      geo: kutukGeometrisi(151, dokunmatik ? 6 : 8), dere: true, yonlu: 0.6, sert: 0.6, adet: 1.5, olcek: [0.6, 1.6], gom: 0.05, golge: 0.4, kume: 2, yay: 1.2,
      sans: (b, yol, cayir, d) => Math.min(1, d.agirlik * (0.25 + 0.75 * d.dis) + 0.1 * d.kenar) * (1 - yol),
    },
    { // iri yuvarlak taşlar (nehir taşı)
      geo: tasGeometrisi({ tohum: 157, ayrinti: dokunmatik ? 1 : 2, yassi: 0.6, koseli: 0, anaRenk: 0x948b7c, yuvarlak: 1 }),
      dere: true, sert: 0.9, adet: 5, olcek: [0.08, 0.24], gom: 0.22, golge: 1.5, kume: 4, yay: 1.1,
      sans: (b, yol, cayir, d) => d.agirlik * (0.15 + 0.85 * b.cakil) * (1 - yol),
    },
    { // yatak kenarında iri, kurumuş, başaklı ot
      geo: obekGeometrisi({ tohum: 163, yaprak: dokunmatik ? 22 : 40, boy: 0.9, yatma: 0.6, en: 0.02, dip: 0x6b5f36, uc: 0xe2d09a, basak: dokunmatik ? 4 : 6 }),
      dere: true, adet: 14, olcek: [0.3, 0.7], gom: 0, golge: 0.5, kume: 4, yay: 1.1, cift: true,
      sans: (b, yol, cayir, d) => 0.9 * d.kenar * (1 - yol),
    },
  ];

  const grup = new THREE.Group();
  grup.userData.tip = "dokuntu";

  // ---- Zemin: çizilen arazi üçgeninin yüksekliği ve normali ----
  const koseler = new Map();
  const kose = (i, j) => {
    const a = i + "," + j;
    let h = koseler.get(a);
    if (h === undefined) {
      if (koseler.size > 20000) koseler.clear();
      koseler.set(a, (h = yukseklik(i * KARE - ARAZI_YARI, j * KARE - ARAZI_YARI)));
    }
    return h;
  };
  function zemin(x, z, normal) {
    const gx = (x + ARAZI_YARI) / KARE, gz = (z + ARAZI_YARI) / KARE;
    const ix = Math.floor(gx), iz = Math.floor(gz), u = gx - ix, v = gz - iz;
    const b = kose(ix, iz + 1), d = kose(ix + 1, iz);
    if (u + v <= 1) {
      const a = kose(ix, iz);
      normal.set(a - d, KARE, a - b).normalize();
      return a + (d - a) * u + (b - a) * v;
    }
    const c = kose(ix + 1, iz + 1);
    normal.set(b - c, KARE, d - c).normalize();
    return c + (b - c) * (1 - u) + (d - c) * (1 - v);
  }

  // ---- Kırılan dallar ----
  const kirikKapasite = 400;
  const kirikMesh = new THREE.InstancedMesh(
    yariDalGeometrisi(5), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), kirikKapasite);
  kirikMesh.setColorAt(0, new THREE.Color(1, 1, 1));
  kirikMesh.receiveShadow = true;
  kirikMesh.frustumCulled = false;
  kirikMesh.count = 0;
  grup.add(kirikMesh);
  const kirikSeti = new Set(); // kırılmış dalların anahtarları: hücre yeniden kurulsa da kırık kalır
  let kirikSayaci = 0, sesBaglami = null;

  // Çıt sesi: kısa, süzülmüş gürültü patlaması (ses dosyası yok).
  function kirikSesi() {
    try {
      sesBaglami = sesBaglami || new (window.AudioContext || window.webkitAudioContext)();
      if (sesBaglami.state === "suspended") sesBaglami.resume();
      const uzunluk = Math.floor(sesBaglami.sampleRate * 0.09);
      const tampon = sesBaglami.createBuffer(1, uzunluk, sesBaglami.sampleRate);
      const veri = tampon.getChannelData(0);
      for (let i = 0; i < uzunluk; i++) {
        const t = i / uzunluk;
        veri[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3) * (i % 900 < 60 ? 1 : 0.45);
      }
      const kaynak = sesBaglami.createBufferSource(), suzgec = sesBaglami.createBiquadFilter(), kazanc = sesBaglami.createGain();
      kaynak.buffer = tampon;
      suzgec.type = "bandpass"; suzgec.frequency.value = 1800 + Math.random() * 1500; suzgec.Q.value = 0.8;
      kazanc.gain.value = 0.5;
      kaynak.connect(suzgec).connect(kazanc).connect(sesBaglami.destination);
      kaynak.start();
    } catch (hata) { /* ses olmasa da oyun çalışır */ }
  }

  function dalKir(oge, tur) {
    kirikSeti.add(oge.anahtar);
    const renkli = new THREE.Color(tur.taban).multiplyScalar(oge.ton);
    // İki yarı birbirinden biraz ayrılır ve hafif açılır; ikincisi ters çevrilir.
    for (const [kayma, aci] of [[-0.05, 0.22], [0.05, Math.PI - 0.22]]) {
      const parca = oge.matris.clone().multiply(new THREE.Matrix4().compose(
        v3(kayma, 0, (kayma > 0 ? 1 : -1) * 0.02), new THREE.Quaternion().setFromAxisAngle(YUKARI, aci), v3(1, 1, 1)));
      const sira = kirikSayaci++ % kirikKapasite;
      kirikMesh.setMatrixAt(sira, parca);
      kirikMesh.setColorAt(sira, renkli);
    }
    kirikMesh.count = Math.min(kirikSayaci, kirikKapasite);
    kirikMesh.instanceMatrix.needsUpdate = true;
    kirikMesh.instanceColor.needsUpdate = true;
    kirikSesi();
  }

  // ---- Katman: hücre hücre üretim, ortak temas gölgesi ----
  // yurume-2: yürürken yeni hücre kurma ve döküntüyü yeniden doldurma kare başına küçük bütçeyle yapılır (tek karede 40-50 ms'lik takılma oluyordu).
  const SIFIR_MATRIS = new THREE.Matrix4().makeScale(0, 0, 0); // gizlenen örnek
  const HUCRE_BUTCESI_MS = 2;     // kare başına hücre kurmaya en çok bu kadar (küme sınırında bırakılır)
  const DOLDUR_BUTCESI_MS = 2;    // kare başına yeniden doldurmaya en çok bu kadar (tür sınırında bırakılır)
  const DOLDUR_ARALIK_MS = 150;   // hücre kurulurken iki yeniden doldurma arası en az bu kadar süre
  function katmanKur(turler, hucre, menzil, tohumEki, digeri, hiz) {
    const alanOrani = (hucre * hucre) / 100;
    const gorunenAlan = Math.PI * (menzil + hucre * 0.7) ** 2 / 100;
    let golgeKapasitesi = 0;
    for (const tur of turler) {
      tur.adet *= oran;
      const malzeme = new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.93, side: tur.cift ? THREE.DoubleSide : THREE.FrontSide,
      });
      // Yapraklarda arka yüz normali ters çevrilmez: öbek arkadan kapkara görünmesin.
      solmaEkle(malzeme, menzil, !tur.cift);
      if (tur.cift) {
        const once = malzeme.onBeforeCompile;
        malzeme.onBeforeCompile = (g) => {
          once(g);
          g.fragmentShader = g.fragmentShader.replace("#include <normal_fragment_begin>",
            "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
        };
        malzeme.customProgramCacheKey = () => "dokuntu-yaprak-" + menzil;
      }
      // Kümeler eşit dağılmadığı için kapasiteye pay bırakılır.
      const kapasite = Math.ceil(gorunenAlan * tur.adet * 1.1) + tur.kume * 4;
      tur.mesh = new THREE.InstancedMesh(tur.geo, malzeme, kapasite);
      tur.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      tur.mesh.receiveShadow = true;
      tur.mesh.castShadow = !dokunmatik && tur.olcek[1] >= 0.2;
      tur.mesh.frustumCulled = false; // hep oyuncunun çevresinde
      tur.mesh.count = 0;
      grup.add(tur.mesh);
      if (tur.golge) golgeKapasitesi += kapasite;
    }
    const golgeMalzemesi = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const golge = new THREE.InstancedMesh(golgeGeometrisi(), solmaEkle(golgeMalzemesi, menzil), golgeKapasitesi);
    golge.frustumCulled = false;
    golge.count = 0;
    grup.add(golge);

    const hucreler = new Map(); // "i,j" -> tür başına öğe listesi
    const yedek = new Map(); // öteki katmanın sorguları için geçici hücreler
    const normal = v3(), donus = new THREE.Quaternion(), egim = new THREE.Quaternion(), bolge = {}, dereO = {};

    // yurume-2: hücre artık kümelerle adım adım kurulabilir (generator); her küme sonrası `yield` ile kare bütçesine bölünür.
    // Eşzamanlı kullanım (açılış, öteki katmanın `cakisiyor` sorgusu) `hucreKur` sarmalayıcısıdır: sonucu ve görüntüyü değiştirmez.
    function* hucreKurAdimli(i, j) {
      const sertler = []; // bu hücrede yer kaplayan taş/dal/tezek/kemik: birbirine girmesin
      const sonuc = [];
      for (let sira = 0; sira < turler.length; sira++) {
        const tur = turler[sira];
        const rastgele = tohumluUretec(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(sira + tohumEki, 83492791));
        const ogeler = [];
        const beklenen = tur.adet * alanOrani;
        const kumeSayisi = Math.floor(beklenen / tur.kume + rastgele());
        for (let k = 0; k < kumeSayisi; k++) {
          const kx = (i + rastgele()) * hucre, kz = (j + rastgele()) * hucre;
          // 1.10.2.4: yatak türleri önce ucuz süzgeçten geçer (yatağı olmayan yerde dereDeger tek aramayla çıkar); bolgeAgirliklari yalnız yatakta çağrılır.
          let yonAcisi = 0;
          if (tur.dere) {
            dereDeger(kx, kz, dereO);
            if (dereO.agirlik < 0.02 && dereO.kenar < 0.02) continue;
            yonAcisi = Math.atan2(-dereO.yonz, dereO.yonx); // x ekseni (geometrinin uzun ekseni) yatak yönüne döner
          }
          bolgeAgirliklari(kx, kz, bolge);
          const cayir = Math.max(0, 1 - bolge.kuru - bolge.ciplak - bolge.cakil);
          const sans = tur.sans(bolge, yolAgirligi(kx, kz), cayir, dereO);
          if (rastgele() >= sans) continue;
          const kumeTonu = 0.85 + rastgele() * 0.3;
          for (let n = 0; n < tur.kume; n++) {
            const a = rastgele() * Math.PI * 2, r = tur.yay * rastgele() * rastgele() * 1.6;
            const x = kx + Math.cos(a) * r, z = kz + Math.sin(a) * r;
            // yonlu türler (sürüklenmiş dal, kütük): yatak yönüne paralel, iki uçtan biri rastgele, en çok `yonlu` radyan sapma
            const don = tur.yonlu ? yonAcisi + (rastgele() < 0.5 ? 0 : Math.PI) + (rastgele() - 0.5) * tur.yonlu : rastgele() * Math.PI * 2;
            const t = rastgele(), ton = kumeTonu * (0.82 + rastgele() * 0.36);
            const sicak = (rastgele() - 0.5) * 0.14;
            // Çoğu ufak, arada irisi.
            const olcek = tur.olcek[0] + (tur.olcek[1] - tur.olcek[0]) * t * t;
            const y = zemin(x, z, normal);
            egim.setFromUnitVectors(YUKARI, normal);
            donus.setFromAxisAngle(YUKARI, don).premultiply(egim);
            const boyut = v3(olcek * (0.8 + rastgele() * 0.4), olcek * (0.75 + rastgele() * 0.5), olcek * (0.8 + rastgele() * 0.4));
            // Sert nesneler: hücre kenarından ve birbirinden uzak durur.
            if (tur.sert) {
              const yari = Math.max(boyut.x, boyut.z) * 1.2 * tur.sert;
              if (x < i * hucre + yari || x > (i + 1) * hucre - yari || z < j * hucre + yari || z > (j + 1) * hucre - yari) continue;
              if (sertler.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < (s.r + yari) ** 2)) continue;
              if (digeri && digeri.cakisiyor(x, z, yari)) continue;
              sertler.push({ x, z, r: yari });
            }
            const oge = {
              x, z, ton,
              anahtar: tur.kirilir ? i + "," + j + "," + tohumEki + "," + sira + "," + ogeler.length : null,
              parca: tur.kirilir ? (() => {
                const yon = v3(1, 0, 0).applyQuaternion(donus).multiplyScalar(0.5 * boyut.x);
                return { ax: x - yon.x, az: z - yon.z, bx: x + yon.x, bz: z + yon.z };
              })() : null,
              matris: new THREE.Matrix4().compose(v3(x, y + tur.gom * olcek, z), donus, boyut),
              renk: new THREE.Color(ton * (1 + sicak), ton, ton * (1 - sicak)),
              golge: null,
            };
            if (tur.golge) {
              const g = olcek * tur.golge;
              oge.golge = new THREE.Matrix4().compose(v3(x, y + 0.008, z), egim, v3(g, 1, g));
            }
            ogeler.push(oge);
          }
          yield; // yurume-2: küme bitti, kare bütçesi dolduysa burada bırakılır
        }
        sonuc.push(ogeler);
      }
      sonuc.sertler = sertler;
      return sonuc;
    }

    function hucreKur(i, j) {
      const adimlar = hucreKurAdimli(i, j);
      let sonuc;
      while (!(sonuc = adimlar.next()).done) { /* bitene kadar */ }
      return sonuc.value;
    }

    function hucreAl(i, j) {
      const anahtar = i + "," + j;
      let veri = hucreler.get(anahtar) || yedek.get(anahtar);
      if (!veri) {
        if (yedek.size > 300) yedek.clear();
        yedek.set(anahtar, (veri = hucreKur(i, j)));
      }
      return veri;
    }

    // Öteki katman: (x,z) çevresinde r yarıçaplı bir nesne buradaki sert nesnelerle çakışır mı?
    function cakisiyor(x, z, r) {
      const gorulen = new Set(), pay = r + 0.7;
      for (const dx of [-1, 0, 1]) {
        for (const dz of [-1, 0, 1]) {
          const ci = Math.floor((x + dx * pay) / hucre), cj = Math.floor((z + dz * pay) / hucre);
          const anahtar = ci + "," + cj;
          if (gorulen.has(anahtar)) continue;
          gorulen.add(anahtar);
          if (hucreAl(ci, cj).sertler.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < (s.r + r) ** 2)) return true;
        }
      }
      return false;
    }

    // Oyuncu hareket ederken ayağının altındaki kuru dalı kırar.
    function kirmaKontrol(oyuncu) {
      const ci = Math.floor(oyuncu.x / hucre), cj = Math.floor(oyuncu.z / hucre);
      let kirdi = false;
      for (let j = cj - 1; j <= cj + 1; j++) {
        for (let i = ci - 1; i <= ci + 1; i++) {
          const veri = hucreler.get(i + "," + j);
          if (!veri) continue;
          turler.forEach((tur, sira) => {
            if (!tur.kirilir) return;
            for (const oge of veri[sira]) {
              if (kirikSeti.has(oge.anahtar)) continue;
              const p = oge.parca, dx = p.bx - p.ax, dz = p.bz - p.az;
              const t = Math.max(0, Math.min(1, ((oyuncu.x - p.ax) * dx + (oyuncu.z - p.az) * dz) / (dx * dx + dz * dz)));
              if (Math.hypot(oyuncu.x - (p.ax + dx * t), oyuncu.z - (p.az + dz * t)) < 0.3) {
                dalKir(oge, tur);
                // yurume-2: kırılan dal, tüm döküntüyü yeniden doldurmadan (ağır) anında gizlenir; asıl yenileme kare bütçesiyle arkadan gelir
                if (oge.idx !== undefined && oge.idx < tur.mesh.count) {
                  tur.mesh.setMatrixAt(oge.idx, SIFIR_MATRIS);
                  tur.mesh.instanceMatrix.needsUpdate = true;
                }
                kirdi = true;
              }
            }
          });
        }
      }
      return kirdi;
    }

    let karKademe = 0; // kar-9: güncel kar kademesi (0 = kar yok)
    let sonSicakKademe = 0; // 1.9.5.3: ateşin eriyik alanı değişince (karda) döküntü yeniden gömülür
    // yurume-2: gölge matrisleri önce ara belleğe yazılır (türler farklı karelerde işlense de sıra bozulmaz), iş bitince tek seferde kopyalanır.
    const golgeAraBellek = new Float32Array(golgeKapasitesi * 16);
    function* doldurAdimli(kazilan) {
      let golgeSayisi = 0;
      const karVar = karKademe > 0, karSeviye = karKademe / KAR_GOM_ADIM;
      for (let sira = 0; sira < turler.length; sira++) {
        const tur = turler[sira];
        const { mesh } = tur;
        let sayi = 0;
        for (const hucreVerisi of hucreler.values()) {
          for (const oge of hucreVerisi[sira]) {
            if (sayi >= mesh.instanceMatrix.count) break;
            if (oge.anahtar && kirikSeti.has(oge.anahtar)) continue; // kırılmış
            // Kazılan yerde döküntü kalmaz.
            if (kazilan.some((d) => (d.x - oge.x) ** 2 + (d.z - oge.z) ** 2 < d.yaricap ** 2)) continue;
            // kar-9: kar örtüsü kalınlığı kadar göm (dünya y'sinde aşağı); gölge kar kalınlaştıkça solar
            let kalin = 0;
            if (karVar) {
              if (oge.karG === undefined) oge.karG = karGurultuDegeri(oge.x, oge.z);
              kalin = karKalinligiG(oge.karG, karSeviye, 0, karSonuc, karEriyik(oge.x, oge.z)).kalinlik; // 1.9.5.3: ateşin erittiği yerde gömülmez
            }
            if (kalin > 0.002) {
              gecMatris.copy(oge.matris);
              gecMatris.elements[13] -= kalin;
              mesh.setMatrixAt(sayi, gecMatris);
            } else mesh.setMatrixAt(sayi, oge.matris);
            mesh.setColorAt(sayi, oge.renk);
            oge.idx = sayi; // yurume-2: kırılınca bu örnek anında gizlenebilsin
            sayi++;
            if (oge.golge) {
              const sol = kalin > 0.002 ? 1 - Math.min(1, kalin / 0.03) : 1;
              if (golgeSayisi >= golgeKapasitesi) continue;
              if (sol >= 0.999) oge.golge.toArray(golgeAraBellek, 16 * golgeSayisi++);
              else if (sol > 0.05) {
                gecGolge.copy(oge.golge);
                const e = gecGolge.elements;
                e[0] *= sol; e[1] *= sol; e[2] *= sol; e[8] *= sol; e[9] *= sol; e[10] *= sol; // yalnız yatay eksenler küçülür
                gecGolge.toArray(golgeAraBellek, 16 * golgeSayisi++);
              }
            }
          }
        }
        mesh.count = sayi;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
        yield; // yurume-2: bir tür bitti; kare bütçesi dolduysa sıradaki tür sonraki karede
      }
      golge.instanceMatrix.array.set(golgeAraBellek.subarray(0, golgeSayisi * 16));
      golge.count = golgeSayisi;
      golge.instanceMatrix.needsUpdate = true;
    }

    function doldur(kazilan) {
      isDoldur = null; // bekleyen adım adım iş varsa bu eşzamanlı çalışma onun yerine geçer
      const adimlar = doldurAdimli(kazilan);
      while (!adimlar.next().done) { /* bitene kadar */ }
    }

    let sonAnahtar = "", sonKazi = 0, eksik = [];
    let ilk = true;
    let suren = null;            // yurume-2: kurulmakta olan hücre { a, adimlar }
    let isDoldur = null;         // yurume-2: adım adım süren yeniden doldurma işi
    let doldurIstegi = false, sonDoldur = 0;

    const katman = (oyuncu, kazilan, hareket, kar = 0) => {
      const kademe = kar > 0.02 ? Math.round(Math.min(1, kar) * KAR_GOM_ADIM) : 0;
      const anahtar = Math.floor(oyuncu.x / hucre) + "," + Math.floor(oyuncu.z / hucre);
      let degisti = false; // hücre/kar değişimi: yeniden doldurma kare bütçesiyle yayılır
      let acil = ilk;      // kazı ve dal kırma: hemen yansımalı
      if (kazilan.length !== sonKazi) { sonKazi = kazilan.length; acil = true; }
      if (kademe !== karKademe) { karKademe = kademe; degisti = true; } // kar-9
      const sicakK = karSicakKademe();
      if (sicakK !== sonSicakKademe) { sonSicakKademe = sicakK; if (karKademe > 0) degisti = true; } // 1.9.5.3
      if (anahtar !== sonAnahtar) {
        sonAnahtar = anahtar;
        const ortaI = Math.floor(oyuncu.x / hucre), ortaJ = Math.floor(oyuncu.z / hucre);
        const cap = Math.ceil(menzil / hucre) + 1;
        const gerekli = new Map();
        for (let j = ortaJ - cap; j <= ortaJ + cap; j++) {
          for (let i = ortaI - cap; i <= ortaI + cap; i++) {
            const mesafe = Math.hypot((i + 0.5) * hucre - oyuncu.x, (j + 0.5) * hucre - oyuncu.z);
            if (mesafe <= menzil + hucre * 0.7) gerekli.set(i + "," + j, { i, j, mesafe });
          }
        }
        for (const a of hucreler.keys()) if (!gerekli.has(a)) { hucreler.delete(a); degisti = true; }
        eksik = [...gerekli].filter(([a]) => !hucreler.has(a)).sort((a, b) => a[1].mesafe - b[1].mesafe);
        if (suren && !gerekli.has(suren.a)) suren = null; // menzilden çıktı: yarım kalan hücre bırakılır
      }
      if (ilk) {
        // Açılışta hepsi hemen.
        for (const [a, { i, j }] of eksik.splice(0)) {
          hucreler.set(a, yedek.get(a) || hucreKur(i, j));
          yedek.delete(a);
        }
      } else {
        // Oyun sırasında: en yakın eksik hücre, kare başına HUCRE_BUTCESI_MS kadar kümeler halinde kurulur (yurume-2).
        const bitis = performance.now() + HUCRE_BUTCESI_MS;
        while (true) {
          if (!suren) {
            if (eksik.length === 0) break;
            const [a, { i, j }] = eksik.shift();
            if (hucreler.has(a)) continue;
            const hazir = yedek.get(a);
            if (hazir) { hucreler.set(a, hazir); yedek.delete(a); degisti = true; continue; }
            suren = { a, adimlar: hucreKurAdimli(i, j) };
          }
          const r = suren.adimlar.next();
          if (r.done) { hucreler.set(suren.a, r.value); yedek.delete(suren.a); suren = null; degisti = true; }
          if (performance.now() > bitis) break;
        }
      }
      ilk = false;
      if (hareket && kirmaKontrol(oyuncu)) { degisti = true; doldurIstegi = true; } // yurume-2: kırılan dal zaten gizlendi; yenileme bütçeyle
      if (acil) {
        doldur(kazilan);
        doldurIstegi = false;
        sonDoldur = performance.now();
      } else {
        if (degisti) doldurIstegi = true;
        // Hücreler hâlâ kuruluyorsa yeniden doldurma seyrek yapılır; hepsi bitince hemen.
        if (!isDoldur && doldurIstegi && ((eksik.length === 0 && !suren) || performance.now() - sonDoldur > DOLDUR_ARALIK_MS)) {
          doldurIstegi = false;
          isDoldur = doldurAdimli(kazilan);
        }
        if (isDoldur) {
          const bitis = performance.now() + DOLDUR_BUTCESI_MS;
          let r;
          do { r = isDoldur.next(); } while (!r.done && performance.now() < bitis);
          if (r.done) { isDoldur = null; sonDoldur = performance.now(); }
        }
      }
    };
    katman.cakisiyor = cakisiyor;
    katman.dallar = () => [...hucreler.values()].flatMap((v) => turler.flatMap((t, k) => (t.kirilir ? v[k] : []))).filter((o) => !kirikSeti.has(o.anahtar)).map((o) => [o.x, o.z]);
    return katman;
  }

  const uzakKatman = katmanKur(uzak, 10, dokunmatik ? 30 : 55, 101, null, 1);
  const yakinKatman = katmanKur(yakin, 4, dokunmatik ? 12 : 22, 1, uzakKatman, 2);
  const katmanlar = [yakinKatman, uzakKatman];
  const sonOyuncu = new THREE.Vector3(1e9, 0, 1e9);

  return {
    mesh: grup,
    guncelle(oyuncu, kazilan = [], kar = 0) {
      // Yerinde dururken dal kırılmaz; yürüyünce kırılır.
      const hareket = sonOyuncu.x < 1e8 && Math.hypot(oyuncu.x - sonOyuncu.x, oyuncu.z - sonOyuncu.z) > 0.005;
      sonOyuncu.copy(oyuncu);
      for (const katman of katmanlar) katman(oyuncu, kazilan, hareket, kar);
    },
    kirikSayisi: () => kirikSayaci / 2,
    dallar: () => katmanlar.flatMap((k) => k.dallar()),
  };
}
