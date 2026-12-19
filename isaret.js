// isaret.js — İŞARET KOYMA (aşama 1.6.9)
// Oyuncu bir yere KAZIK çakabilir ya da TAŞ YIĞINI (üst üste dizilmiş yassı taşlar) dikip yerini hatırlayabilir.
// İşaretler tarayıcıda saklanır (localStorage): oyunu kapatıp açınca aynı yerde durur.
// Mini haritada ve pusulada görünür (bkz. minharita.js, pusula.js: `isaretler` seçeneği).
//
// Gerçek 3B ve gerçekçi:
//  - Kazık: elle yontulmuş, hafif eğri, çatlaklı, yıpranmış ahşap; üstü eğik kesik; dibinde sıkıştırılmış toprak
//    ve çevresine dayanmış küçük taşlar. Ahşap dokusu Canvas ile kodda üretilir.
//  - Taş yığını: her taşın üstü ve altı düzdür; bir sonraki taş, bir öncekinin düz yüzüne gerçekten oturur
//    (havada durmaz, içine girmez). Taşlar yukarı doğru küçülür, hafif kayık durur. Dibi zeminin en alçak
//    noktasına göre gömülür, böylece eğimde altı boş kalmaz.
//  - Her işaretin "tohum"u vardır: şekli rastgele ama her açılışta aynıdır.
// Harici dosya yok. Fizik yok (işaretler sabit; yürürken içinden geçilmez, yığının çevresinden dolanılır).
//
// Kullanım (ana.js): const isaret = isaretOlustur({ degisince });  sahne.add(isaret.mesh);
//   döngüde: isaret.guncelle(kamera);   isaret.daireler: çim/döküntü/bitki dışlaması için daireler (aynı dizi güncellenir)
//   isaret.liste(): [{ tur: "kazik" | "yigin", x, z }]  (mini harita ve pusula bunu okur)
// Tuşlar (masaüstü): F kazık, G taş yığını, X en yakın işareti sök. Mobil: sağ alttaki düğmeler.

import * as THREE from "three";
import { zemin } from "./yasamortak.js";
import { bolgeRengi } from "./harita.js";

const EN_COK = 10;            // aynı anda en çok işaret (mobil çizim bütçesi)
const ONUNE_MESAFE = 1.7;     // işaret oyuncunun bu kadar önüne konur (m)
const SOKME_MENZIL = 3.2;     // sökmek için işarete en çok bu kadar yakın olunmalı (m)
const ARA_MESAFE = 1.1;       // iki işaret arası en az (m)
const SAKLAMA_ANAHTARI = "bozkirObasi.isaretler.v1";
const YARICAP = { kazik: 0.25, yigin: 0.55 };   // çimin kalkacağı ve yürümeyi engelleyen daire (m)
const CARPMA = { kazik: 0.12, yigin: 0.5 };     // oyuncunun içine giremeyeceği yarıçap (m)

// ---------------------------------------------------------------- rastgelelik
function uretec(tohum) {
  let d = tohum >>> 0;
  return function () {
    d = (d + 0x6d2b79f5) >>> 0;
    let t = d;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- dokular (Canvas, kodla)
function tuvalYap(w, h) {
  const t = document.createElement("canvas");
  t.width = w; t.height = h;
  return { t, g: t.getContext("2d") };
}

function dokuYap(tuval, tekrar) {
  const d = new THREE.CanvasTexture(tuval);
  d.wrapS = d.wrapT = THREE.RepeatWrapping;
  d.colorSpace = THREE.SRGBColorSpace;
  d.anisotropy = 4;
  if (tekrar) d.repeat.set(tekrar[0], tekrar[1]);
  return d;
}

// Yıpranmış ahşap: dikey lifler, damarlar, birkaç budak, üstte gri solma, çatlak çizgileri. Yatayda dikişsiz.
function ahsapDokulari() {
  const W = 128, H = 512;
  const renk = tuvalYap(W, H), kabartma = tuvalYap(W, H);
  const r = uretec(7), g = renk.g, k = kabartma.g;
  const renkGecisi = g.createLinearGradient(0, 0, 0, H);
  renkGecisi.addColorStop(0, "rgb(132,112,88)");      // üst: güneşten solmuş, grileşmiş
  renkGecisi.addColorStop(0.35, "rgb(116,90,62)");
  renkGecisi.addColorStop(1, "rgb(92,68,46)");         // alt: nemli, koyu
  g.fillStyle = renkGecisi; g.fillRect(0, 0, W, H);
  k.fillStyle = "rgb(128,128,128)"; k.fillRect(0, 0, W, H);
  const cizgi = (x, y0, y1, genislik, c1, c2, sapma) => {
    for (const dx of [-W, 0, W]) {
      for (const [ctx, c] of [[g, c1], [k, c2]]) {
        ctx.strokeStyle = c; ctx.lineWidth = genislik;
        ctx.beginPath();
        for (let y = y0; y <= y1; y += 8) {
          const xx = x + dx + Math.sin(y * 0.03 + x) * sapma;
          if (y === y0) ctx.moveTo(xx, y); else ctx.lineTo(xx, y);
        }
        ctx.stroke();
      }
    }
  };
  for (let i = 0; i < 170; i++) {            // lifler
    const x = r() * W, y0 = r() * H * 0.6, y1 = y0 + 60 + r() * 360;
    const koyu = r() < 0.55;
    cizgi(x, y0, Math.min(H, y1), 0.6 + r() * 2.2,
      koyu ? `rgba(40,28,16,${0.08 + r() * 0.16})` : `rgba(190,165,130,${0.06 + r() * 0.12})`,
      koyu ? "rgba(70,70,70,0.5)" : "rgba(190,190,190,0.35)", 2 + r() * 3);
  }
  for (let i = 0; i < 9; i++) {              // derin çatlaklar
    const x = r() * W, y0 = r() * H * 0.8;
    cizgi(x, y0, Math.min(H, y0 + 40 + r() * 140), 0.8 + r() * 0.8, "rgba(22,14,8,0.75)", "rgba(20,20,20,0.9)", 1.5);
  }
  for (let i = 0; i < 3; i++) {              // budaklar
    const x = r() * W, y = 60 + r() * (H - 120), rx = 4 + r() * 5, ry = rx * (1.4 + r());
    for (const dx of [-W, 0, W]) {
      for (const [ctx, c0, c1] of [[g, "rgba(40,26,14,0.95)", "rgba(90,64,40,0)"], [k, "rgba(40,40,40,1)", "rgba(128,128,128,0)"]]) {
        const gr = ctx.createRadialGradient(x + dx, y, 0, x + dx, y, ry * 1.8);
        gr.addColorStop(0, c0); gr.addColorStop(1, c1);
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.ellipse(x + dx, y, rx * 1.8, ry * 1.8, 0, 0, 6.2832); ctx.fill();
      }
    }
  }
  for (let i = 0; i < 900; i++) {            // ince gözenek ve toz
    const x = r() * W, y = r() * H;
    g.fillStyle = r() < 0.5 ? "rgba(0,0,0,0.10)" : "rgba(255,240,210,0.07)";
    g.fillRect(x, y, 1 + r() * 2, 1 + r() * 3);
  }
  return { renk: dokuYap(renk.t, null), kabartma: dokuYap(kabartma.t, null) };
}

// Taş: gri-kahve benekli yüzey, açık/koyu lekeler, soluk liken yamaları, ince çatlaklar.
function tasDokulari() {
  const W = 256, H = 256;
  const renk = tuvalYap(W, H), kabartma = tuvalYap(W, H);
  const r = uretec(21), g = renk.g, k = kabartma.g;
  g.fillStyle = "rgb(150,142,130)"; g.fillRect(0, 0, W, H);
  k.fillStyle = "rgb(128,128,128)"; k.fillRect(0, 0, W, H);
  const leke = (c, ctx, n, rmin, rmax, a0, a1) => {
    for (let i = 0; i < n; i++) {
      const x = r() * W, y = r() * H, rr = rmin + r() * (rmax - rmin);
      for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) {
        const gr = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rr);
        gr.addColorStop(0, c.replace("A", String(a0 + r() * (a1 - a0)))); gr.addColorStop(1, c.replace("A", "0"));
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(x + dx, y + dy, rr, 0, 6.2832); ctx.fill();
      }
    }
  };
  leke("rgba(70,62,54,A)", g, 60, 12, 46, 0.08, 0.22);      // koyu lekeler
  leke("rgba(170,160,144,A)", g, 60, 10, 40, 0.1, 0.26);   // açık lekeler
  leke("rgba(140,104,70,A)", g, 28, 10, 34, 0.08, 0.2);    // pas/kahve
  leke("rgba(150,158,104,A)", g, 14, 6, 20, 0.12, 0.26);   // liken
  leke("rgba(96,96,96,A)", k, 90, 8, 30, 0.2, 0.5);
  leke("rgba(176,176,176,A)", k, 80, 6, 24, 0.2, 0.5);
  for (let i = 0; i < 3500; i++) {                         // tanecik
    const x = r() * W, y = r() * H, a = r() < 0.5;
    g.fillStyle = a ? "rgba(255,250,240,0.12)" : "rgba(0,0,0,0.14)";
    g.fillRect(x, y, 1 + r() * 1.6, 1 + r() * 1.6);
    k.fillStyle = a ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.2)";
    k.fillRect(x, y, 1 + r() * 1.6, 1 + r() * 1.6);
  }
  for (let i = 0; i < 7; i++) {                            // ince çatlak
    let x = r() * W, y = r() * H;
    g.strokeStyle = "rgba(25,22,18,0.55)"; g.lineWidth = 0.8;
    k.strokeStyle = "rgba(30,30,30,0.8)"; k.lineWidth = 1;
    g.beginPath(); k.beginPath(); g.moveTo(x, y); k.moveTo(x, y);
    for (let j = 0; j < 8; j++) { x += (r() - 0.4) * 18; y += (r() - 0.5) * 18; g.lineTo(x, y); k.lineTo(x, y); }
    g.stroke(); k.stroke();
  }
  return { renk: dokuYap(renk.t, [1.3, 1.3]), kabartma: dokuYap(kabartma.t, [1.3, 1.3]) };
}

// ---------------------------------------------------------------- geometri
// Yassı taş: değişken yarıçaplı küre; üstü ve altı düzlemle kesilir (yığındaki taşlar birbirine bu düz yüzle oturur).
// Dönüş: { geometri, yarimYukseklik } — düz yüzler y = ±yarimYukseklik'tedir.
function tasGeometrisi(rastgele, rx, ry, rz) {
  const g = new THREE.SphereGeometry(1, 14, 10);
  const p = g.attributes.position;
  const f1 = rastgele() * 6.28, f2 = rastgele() * 6.28, f3 = rastgele() * 6.28, f4 = rastgele() * 6.28;
  const kesim = 0.55 * ry;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 0.5 * Math.sin(x * 3.1 + f1) * Math.cos(y * 2.7 + f2)
      + 0.3 * Math.sin(z * 4.3 + x * 1.7 + f3) + 0.2 * Math.sin(y * 6.1 + z * 5.3 + f4);
    const k = 1 + 0.16 * n;
    p.setXYZ(i, x * k * rx, Math.max(-kesim, Math.min(kesim, y * k * ry)), z * k * rz);
  }
  g.computeVertexNormals();
  return { geometri: g, yarimYukseklik: kesim };
}

// Kazık: ~0,46 m gömülü + 1,1 m açıkta. Hafif eğri, hafif eğik, üstü yamuk kesik.
const KAZIK_ALT = -0.46, KAZIK_UST = 1.1;
function kazikGeometrisi(rastgele) {
  const R = 10, S = 14;
  const ph1 = rastgele() * 6.28, ph2 = rastgele() * 6.28, ph3 = rastgele() * 6.28;
  const egimX = (rastgele() - 0.5) * 0.045, egimZ = (rastgele() - 0.5) * 0.045;
  const kesikYonu = rastgele() * 6.28, kesikEgim = 0.025 + rastgele() * 0.03;
  const yaricap0 = 0.043 + rastgele() * 0.01;
  const konum = [], uv = [], indis = [];
  for (let s = 0; s <= S; s++) {
    const t = s / S, y0 = KAZIK_ALT + t * (KAZIK_UST - KAZIK_ALT);
    for (let i = 0; i <= R; i++) {
      const a = (i % R) / R * 6.2832;
      let rr = yaricap0 * (1 + 0.1 * Math.sin(y0 * 5 + ph1) + 0.06 * Math.sin(y0 * 13 + ph2) + 0.06 * Math.sin(a * 3 + ph3 + y0 * 4));
      if (y0 < -0.1) rr *= 1 - 0.35 * Math.min(1, (-0.1 - y0) / 0.36);   // gömülü ucu sivrilir
      let y = y0;
      if (s === S) y += kesikEgim * Math.cos(a - kesikYonu) + 0.004 * Math.sin(a * 5 + ph2);   // üstteki kesik
      konum.push(Math.cos(a) * rr + y0 * egimX, y, Math.sin(a) * rr + y0 * egimZ);
      uv.push(i / R, t * 2.4);
    }
  }
  const sat = R + 1;
  for (let s = 0; s < S; s++) {
    for (let i = 0; i < R; i++) {
      const a = s * sat + i, b = a + 1, c = a + sat, d = c + 1;
      indis.push(a, b, c, b, d, c);
    }
  }
  const yan = new THREE.BufferGeometry();
  yan.setAttribute("position", new THREE.Float32BufferAttribute(konum, 3));
  yan.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  yan.setIndex(indis);
  yan.computeVertexNormals();
  // Dikiş çizgisi görünmesin: ilk ve son sütunun normalleri birleştirilir.
  const nrm = yan.attributes.normal;
  for (let s = 0; s <= S; s++) {
    const a = s * sat, b = s * sat + R;
    const nx = nrm.getX(a) + nrm.getX(b), ny = nrm.getY(a) + nrm.getY(b), nz = nrm.getZ(a) + nrm.getZ(b);
    const u = Math.hypot(nx, ny, nz) || 1;
    nrm.setXYZ(a, nx / u, ny / u, nz / u); nrm.setXYZ(b, nx / u, ny / u, nz / u);
  }
  // Üst kapak: kesik yüzey (kendi köşeleri, düz normal).
  const ust = [], ustUv = [], ustIndis = [];
  const son = S * sat;
  const mx = (konum[son * 3] + konum[(son + R / 2) * 3]) / 2, my = KAZIK_UST, mz = (konum[son * 3 + 2] + konum[(son + R / 2) * 3 + 2]) / 2;
  ust.push(mx, my, mz); ustUv.push(0.5, 0.5);
  for (let i = 0; i < R; i++) {
    ust.push(konum[(son + i) * 3], konum[(son + i) * 3 + 1], konum[(son + i) * 3 + 2]);
    const a = i / R * 6.2832; ustUv.push(0.5 + Math.cos(a) * 0.4, 0.5 + Math.sin(a) * 0.4);
  }
  for (let i = 0; i < R; i++) ustIndis.push(0, 1 + ((i + 1) % R), 1 + i);
  const kapak = new THREE.BufferGeometry();
  kapak.setAttribute("position", new THREE.Float32BufferAttribute(ust, 3));
  kapak.setAttribute("uv", new THREE.Float32BufferAttribute(ustUv, 2));
  kapak.setIndex(ustIndis);
  kapak.computeVertexNormals();
  return { yan, kapak };
}

// ---------------------------------------------------------------- malzemeler (hepsi ortak)
let ortak = null;
function ortakMalzemeler() {
  if (ortak) return ortak;
  const ah = ahsapDokulari(), ta = tasDokulari();
  ortak = {
    ahsap: new THREE.MeshStandardMaterial({ map: ah.renk, bumpMap: ah.kabartma, bumpScale: 1.1, roughness: 0.93, metalness: 0 }),
    tas: new THREE.MeshStandardMaterial({ map: ta.renk, bumpMap: ta.kabartma, bumpScale: 1.4, roughness: 0.96, metalness: 0.02 }),
  };
  return ortak;
}

// ---------------------------------------------------------------- işaretler
const gecici = new THREE.Color();

function zeminEnAlcak(x, z, yaricap) {
  let en = zemin(x, z);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.2832;
    en = Math.min(en, zemin(x + Math.cos(a) * yaricap, z + Math.sin(a) * yaricap));
  }
  return en;
}

function mesheEkle(grup, geometri, malzeme, x, y, z) {
  const m = new THREE.Mesh(geometri, malzeme);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  grup.add(m);
  return m;
}

// Çevreye dayanmış / zemine oturmuş küçük taşlar
function kucukTaslar(grup, rastgele, x, z, adet, halkaMin, halkaMax, boyMin, boyMax, malzeme) {
  for (let i = 0; i < adet; i++) {
    const a = rastgele() * 6.2832, uz = halkaMin + rastgele() * (halkaMax - halkaMin);
    const px = x + Math.cos(a) * uz, pz = z + Math.sin(a) * uz;
    const b = boyMin + rastgele() * (boyMax - boyMin);
    const { geometri } = tasGeometrisi(rastgele, b, b * (0.45 + rastgele() * 0.25), b * (0.75 + rastgele() * 0.4));
    const m = mesheEkle(grup, geometri, malzeme, px, zemin(px, pz) + b * 0.18, pz);
    m.rotation.y = rastgele() * 6.2832;
  }
}

function kazikKur(isaret) {
  const { x, z, tohum } = isaret;
  const rastgele = uretec(tohum), mal = ortakMalzemeler();
  const grup = new THREE.Group();
  const y0 = zemin(x, z);
  const { yan, kapak } = kazikGeometrisi(rastgele);
  mesheEkle(grup, yan, mal.ahsap, x, y0, z);
  mesheEkle(grup, kapak, mal.ahsap, x, y0, z);
  // Dibinde sıkıştırılmış, biraz bozulmuş toprak: bölgenin kendi renginden biraz koyu.
  bolgeRengi(x, z, gecici); gecici.multiplyScalar(0.69 * 0.72);
  const toprak = new THREE.MeshStandardMaterial({ color: gecici.clone(), roughness: 1, metalness: 0 });
  const tg = new THREE.SphereGeometry(1, 12, 6);
  const p = tg.attributes.position;
  const f = rastgele() * 6.28;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
    const k = 1 + 0.22 * Math.sin(px * 4 + f) * Math.cos(pz * 3.3 - f) + 0.1 * Math.sin(px * 9 + pz * 7);
    p.setXYZ(i, px * k * 0.2, Math.max(0, py) * 0.05, pz * k * 0.18);
  }
  tg.computeVertexNormals();
  mesheEkle(grup, tg, toprak, x, y0 - 0.025, z);
  kucukTaslar(grup, rastgele, x, z, 3 + Math.floor(rastgele() * 3), 0.09, 0.16, 0.045, 0.085, mal.tas);
  grup.userData.atilacak = [yan, kapak, tg, toprak];
  return grup;
}

function yiginKur(isaret) {
  const { x, z, tohum } = isaret;
  const rastgele = uretec(tohum), mal = ortakMalzemeler();
  const grup = new THREE.Group();
  const adet = 5 + Math.floor(rastgele() * 2);
  const r0 = 0.36 + rastgele() * 0.07;
  let imlec = zeminEnAlcak(x, z, r0 * 0.8) - 0.07;   // yığının tabanı: zeminin en alçak noktasının biraz altı
  let oncekiRx = r0 / 0.92, ox = 0, oz = 0;
  const atilacak = [];
  for (let i = 0; i < adet; i++) {
    const kucul = 1 - i * 0.12 - rastgele() * 0.03;
    const rx = r0 * kucul * (0.92 + rastgele() * 0.16);
    const rz = rx * (0.78 + rastgele() * 0.4);
    const ry = rx * (0.42 + rastgele() * 0.16);
    const { geometri, yarimYukseklik } = tasGeometrisi(rastgele, rx, ry, rz);
    // Bir önceki taşın düz üst yüzünün içinde kalacak kadar az kayma (alttaki taş çıkıntısı güvenli).
    if (i > 0) {
      ox += (rastgele() - 0.5) * 0.16 * oncekiRx;
      oz += (rastgele() - 0.5) * 0.16 * oncekiRx;
      const sinir = 0.22 * oncekiRx;
      ox = Math.max(-sinir, Math.min(sinir, ox)); oz = Math.max(-sinir, Math.min(sinir, oz));
    }
    const m = mesheEkle(grup, geometri, mal.tas, x + ox, imlec + yarimYukseklik, z + oz);
    m.rotation.y = rastgele() * 6.2832;
    imlec += 2 * yarimYukseklik;
    oncekiRx = rx;
    atilacak.push(geometri);
  }
  // Tabanda yığına dayanmış ve çevresine dağılmış birkaç küçük taş
  kucukTaslar(grup, rastgele, x, z, 4 + Math.floor(rastgele() * 3), r0 * 0.95, r0 * 1.5, 0.04, 0.09, mal.tas);
  grup.userData.atilacak = atilacak;
  return grup;
}

// ---------------------------------------------------------------- ana oluşturucu
export function isaretOlustur({ degisince = () => {} } = {}) {
  const sahneGrubu = new THREE.Group();
  const kayitlar = [];       // { tur, x, z, tohum, grup }
  const daireler = [];       // çim/döküntü/bitki dışlaması için; aynı dizi yerinde güncellenir
  const ozet = [];           // { tur, x, z } (mini harita ve pusula için; aynı dizi yerinde güncellenir)

  function ozetleriYenile() {
    daireler.length = 0; ozet.length = 0;
    for (const k of kayitlar) {
      daireler.push({ x: k.x, z: k.z, yaricap: YARICAP[k.tur] });
      ozet.push({ tur: k.tur, x: k.x, z: k.z });
    }
  }

  function kaydet() {
    try {
      localStorage.setItem(SAKLAMA_ANAHTARI, JSON.stringify(kayitlar.map(({ tur, x, z, tohum }) => ({ tur, x, z, tohum }))));
    } catch (e) { /* özel pencere vb.: işaretler yalnız bu oturumda kalır */ }
  }

  function ekle(tur, x, z, tohum) {
    const grup = tur === "kazik" ? kazikKur({ x, z, tohum }) : yiginKur({ x, z, tohum });
    sahneGrubu.add(grup);
    kayitlar.push({ tur, x, z, tohum, grup });
    ozetleriYenile();
  }

  function kaldir(k) {
    sahneGrubu.remove(k.grup);
    for (const g of k.grup.userData.atilacak) g.dispose();
    kayitlar.splice(kayitlar.indexOf(k), 1);
    ozetleriYenile();
  }

  // Kayıtlı işaretleri geri yükle
  try {
    const ham = JSON.parse(localStorage.getItem(SAKLAMA_ANAHTARI) || "[]");
    if (Array.isArray(ham)) {
      for (const k of ham.slice(0, EN_COK)) {
        if ((k.tur === "kazik" || k.tur === "yigin") && Number.isFinite(k.x) && Number.isFinite(k.z) && Number.isFinite(k.tohum)) ekle(k.tur, k.x, k.z, k.tohum);
      }
    }
  } catch (e) { /* bozuk kayıt: boş başla */ }

  // ---- Küçük bildirim ----
  const bildirim = document.createElement("div");
  bildirim.style.cssText =
    "position:fixed;left:50%;bottom:calc(112px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);max-width:80vw;" +
    "padding:7px 14px;border-radius:14px;background:rgba(26,23,16,.82);color:#f2e6c9;font:13px Georgia,serif;" +
    "pointer-events:none;opacity:0;transition:opacity .35s;z-index:13;text-align:center";
  document.body.appendChild(bildirim);
  let bildirimZamani = 0;
  function bildir(metin) {
    bildirim.textContent = metin;
    bildirim.style.opacity = "1";
    clearTimeout(bildirimZamani);
    bildirimZamani = setTimeout(() => { bildirim.style.opacity = "0"; }, 2300);
  }

  // ---- Eylemler ----
  const bakis = new THREE.Vector3();
  function dik(tur, kamera) {
    if (kayitlar.length >= EN_COK) { bildir(`En çok ${EN_COK} işaret dikilebilir. Birini sök.`); return; }
    kamera.getWorldDirection(bakis);
    bakis.y = 0;
    if (bakis.lengthSq() < 1e-4) bakis.set(0, 0, -1);
    bakis.normalize();
    const x = Math.round((kamera.position.x + bakis.x * ONUNE_MESAFE) * 100) / 100;
    const z = Math.round((kamera.position.z + bakis.z * ONUNE_MESAFE) * 100) / 100;
    for (const k of kayitlar) {
      if (Math.hypot(k.x - x, k.z - z) < ARA_MESAFE) { bildir("Burada zaten bir işaret var."); return; }
    }
    ekle(tur, x, z, 1 + Math.floor(Math.random() * 2147483000));
    kaydet(); degisince();
    bildir(tur === "kazik" ? "Kazık çakıldı." : "Taş yığını dizildi.");
  }

  function enYakin(konum, menzil) {
    let en = null, enUzak = menzil;
    for (const k of kayitlar) {
      const u = Math.hypot(k.x - konum.x, k.z - konum.z);
      if (u < enUzak) { enUzak = u; en = k; }
    }
    return en;
  }

  function sok(kamera) {
    const k = enYakin(kamera.position, SOKME_MENZIL);
    if (!k) { bildir("Yakında sökülecek işaret yok."); return; }
    const tur = k.tur;
    kaldir(k);
    kaydet(); degisince();
    bildir(tur === "kazik" ? "Kazık söküldü." : "Taş yığını dağıtıldı.");
  }

  // ---- Düğmeler (sağ alt; "Kaz" düğmesinin üstünde ve solunda) ----
  let sonKamera = null;
  function dugmeYap(yazi, sag, alt, boy, tikla) {
    const d = document.createElement("button");
    d.textContent = yazi;
    d.style.cssText = `position:fixed;right:${sag}px;bottom:calc(${alt}px + env(safe-area-inset-bottom,0px));width:${boy}px;height:${boy}px;` +
      "border-radius:50%;border:2px solid #fff8;background:#5a3d22cc;color:#fff;font:600 13px system-ui,sans-serif;" +
      "z-index:12;touch-action:none;user-select:none;padding:0";
    d.addEventListener("pointerdown", (o) => { o.preventDefault(); o.stopPropagation(); if (sonKamera) tikla(sonKamera); });
    d.addEventListener("touchstart", (o) => o.stopPropagation());
    document.body.appendChild(d);
    return d;
  }
  dugmeYap("Kazık", 24, 108, 56, (k) => dik("kazik", k));
  dugmeYap("Yığın", 24, 174, 56, (k) => dik("yigin", k));
  const sokDugmesi = dugmeYap("Sök", 100, 32, 56, (k) => sok(k));
  sokDugmesi.style.display = "none";
  sokDugmesi.style.background = "#6b2a1ecc";

  addEventListener("keydown", (o) => {
    if (!sonKamera || o.repeat) return;
    if (o.code === "KeyF") dik("kazik", sonKamera);
    else if (o.code === "KeyG") dik("yigin", sonKamera);
    else if (o.code === "KeyX") sok(sonKamera);
  });

  // ---- Her kare: yürürken yığının/kazığın içinden geçilmesin, "Sök" düğmesi yakınlıkta görünsün ----
  function guncelle(kamera) {
    sonKamera = kamera;
    let yakinda = false;
    for (const k of kayitlar) {
      const dx = kamera.position.x - k.x, dz = kamera.position.z - k.z;
      const u = Math.hypot(dx, dz), sinir = CARPMA[k.tur] + 0.3;
      if (u < SOKME_MENZIL) yakinda = true;
      if (u < sinir) {
        const a = u > 0.001 ? Math.atan2(dz, dx) : 0;
        kamera.position.x = k.x + Math.cos(a) * (sinir + 0.005);
        kamera.position.z = k.z + Math.sin(a) * (sinir + 0.005);
      }
    }
    const goster = yakinda ? "block" : "none";
    if (sokDugmesi.style.display !== goster) sokDugmesi.style.display = goster;
  }

  ozetleriYenile();
  return { mesh: sahneGrubu, daireler, liste: () => ozet, guncelle };
}
