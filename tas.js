// tas.js — TAŞ VE KAYALAR (aşama 2/5, parça: taş/kaya)
// Dış model/resim yok: geometri ve doku tamamen koddan üretilir.
// Kullanım: const tas = tasOlustur(); sahne.add(tas.mesh);   (her karede tas.guncelle(konum, oncekiKonum, dt))
//
// Bütçe: 3 kaya çeşidi x ~320 üçgen. Çeşit başına tek InstancedMesh (3 çizim çağrısı).
// Masaüstünde ~900 taş (320 üçgen/taş), dokunmatik ekranda ~500 taş (180 üçgen/taş).

import * as THREE from "three";
import { yukseklik } from "./harita.js";

// ---------------------------------------------------------------------------
// Yardımcılar: tohumlu rastgele + gürültü (aynı açılış = aynı dağılım)
// ---------------------------------------------------------------------------

function tohumluUretec(tohum) {
  let durum = tohum >>> 0;
  return () => {
    durum = (durum + 0x6d2b79f5) >>> 0;
    let t = Math.imul(durum ^ (durum >>> 15), durum | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tam sayı ızgara noktası için 0..1 arası sabit değer.
function karma(i, j, k, tohum) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683) ^ Math.imul(tohum, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const yumusat = (t) => t * t * (3 - 2 * t);
const karistir = (a, b, t) => a + (b - a) * t;

function gurultu2(x, z, tohum) {
  const x0 = Math.floor(x), z0 = Math.floor(z);
  const ux = yumusat(x - x0), uz = yumusat(z - z0);
  return karistir(
    karistir(karma(x0, z0, 0, tohum), karma(x0 + 1, z0, 0, tohum), ux),
    karistir(karma(x0, z0 + 1, 0, tohum), karma(x0 + 1, z0 + 1, 0, tohum), ux),
    uz
  );
}

function gurultu3(x, y, z, tohum) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const ux = yumusat(x - x0), uy = yumusat(y - y0), uz = yumusat(z - z0);
  const alt = (zz) =>
    karistir(
      karistir(karma(x0, y0, zz, tohum), karma(x0 + 1, y0, zz, tohum), ux),
      karistir(karma(x0, y0 + 1, zz, tohum), karma(x0 + 1, y0 + 1, zz, tohum), ux),
      uy
    );
  return karistir(alt(z0), alt(z0 + 1), uz);
}

// Doku için "dikişsiz" (kenarları birbirine bağlanan) gürültü: periyot kadar ızgara.
function donguluGurultu(x, y, periyot, tohum) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const ux = yumusat(x - x0), uy = yumusat(y - y0);
  const dongu = (n) => ((n % periyot) + periyot) % periyot;
  return karistir(
    karistir(karma(dongu(x0), dongu(y0), 0, tohum), karma(dongu(x0 + 1), dongu(y0), 0, tohum), ux),
    karistir(karma(dongu(x0), dongu(y0 + 1), 0, tohum), karma(dongu(x0 + 1), dongu(y0 + 1), 0, tohum), ux),
    uy
  );
}

// ---------------------------------------------------------------------------
// Kaya dokusu (Canvas): gri-kahve zemin, benekler, likenli lekeler, çatlaklar
// ---------------------------------------------------------------------------

function kayaDokusuUret(rastgele) {
  const boyut = 256;
  const tuval = document.createElement("canvas");
  tuval.width = tuval.height = boyut;
  const ctx = tuval.getContext("2d");
  const goruntu = ctx.createImageData(boyut, boyut);

  for (let y = 0; y < boyut; y++) {
    for (let x = 0; x < boyut; x++) {
      const u = x / boyut, v = y / boyut;
      const buyuk = donguluGurultu(u * 4, v * 4, 4, 3);
      const orta = donguluGurultu(u * 16, v * 16, 16, 7);
      const ince = donguluGurultu(u * 64, v * 64, 64, 13);
      const ton = buyuk * 0.5 + orta * 0.3 + ince * 0.2;

      let r = 88 + ton * 84;
      let g = 82 + ton * 76;
      let b = 72 + ton * 66;

      // Likenli, yosunumsu sarı-yeşil lekeler (seyrek)
      const liken = donguluGurultu(u * 8 + 0.5, v * 8 + 0.5, 8, 29);
      if (liken > 0.7) {
        const pay = Math.min(1, (liken - 0.7) * 3) * 0.55;
        r = karistir(r, 118, pay);
        g = karistir(g, 124, pay);
        b = karistir(b, 66, pay);
      }

      const benek = (rastgele() - 0.5) * 22; // ince tanecik
      const i = (y * boyut + x) * 4;
      goruntu.data[i] = Math.max(0, Math.min(255, r + benek));
      goruntu.data[i + 1] = Math.max(0, Math.min(255, g + benek));
      goruntu.data[i + 2] = Math.max(0, Math.min(255, b + benek));
      goruntu.data[i + 3] = 255;
    }
  }
  ctx.putImageData(goruntu, 0, 0);

  // Çatlak çizgileri: rastgele yürüyüşle kırık çizgi, ara sıra dallanma.
  ctx.lineCap = "round";
  const catlakCiz = (x, y, aci, parcaSayisi, kalinlik) => {
    ctx.strokeStyle = "rgba(28,24,20,0.6)";
    ctx.lineWidth = kalinlik;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let p = 0; p < parcaSayisi; p++) {
      aci += (rastgele() - 0.5) * 1.1;
      const uzunluk = 8 + rastgele() * 16;
      x += Math.cos(aci) * uzunluk;
      y += Math.sin(aci) * uzunluk;
      ctx.lineTo(x, y);
      if (rastgele() < 0.18 && kalinlik > 0.8) catlakCiz(x, y, aci + (rastgele() - 0.5) * 2.2, 3, kalinlik * 0.6);
    }
    ctx.stroke();
  };
  for (let c = 0; c < 14; c++) {
    catlakCiz(rastgele() * boyut, rastgele() * boyut, rastgele() * Math.PI * 2, 4 + Math.floor(rastgele() * 5), 1.4);
  }

  const doku = new THREE.CanvasTexture(tuval);
  doku.wrapS = doku.wrapT = THREE.RepeatWrapping;
  doku.colorSpace = THREE.SRGBColorSpace;
  doku.anisotropy = 4;
  return doku;
}

// ---------------------------------------------------------------------------
// Kaya geometrisi: ikosahedron (detay 3 = 320 üçgen) gürültüyle bozulur, yassıltılır.
// ---------------------------------------------------------------------------

// Üç kaya çeşidi. yassilik: yükseklik oranı, gerilme: yatay uzama.
const KAYA_CESITLERI = [
  { tohum: 11, genlik: 0.22, frekans: 1.3, yassilik: 0.72, gerilmeX: 1.0, gerilmeZ: 1.0, agirlik: 0.4 }, // yuvarlak taş
  { tohum: 47, genlik: 0.34, frekans: 2.1, yassilik: 0.6, gerilmeX: 1.1, gerilmeZ: 0.9, agirlik: 0.35 }, // köşeli kaya
  { tohum: 93, genlik: 0.2, frekans: 1.6, yassilik: 0.38, gerilmeX: 1.3, gerilmeZ: 1.0, agirlik: 0.25 }, // yassı taş
];

function kayaGeometrisiUret(cesit, ayrinti) {
  const geometri = new THREE.IcosahedronGeometry(1, ayrinti); // indexsiz: köşeler tekrarlı
  const pozisyon = geometri.attributes.position;
  const yon = new THREE.Vector3();

  // Aynı konumdaki köşeler aynı değeri alır (gürültü yalnızca yöne bağlı) → yırtık yok.
  for (let i = 0; i < pozisyon.count; i++) {
    yon.fromBufferAttribute(pozisyon, i).normalize();
    const p = cesit.frekans;
    const n =
      gurultu3(yon.x * p + 10, yon.y * p + 10, yon.z * p + 10, cesit.tohum) * 0.65 +
      gurultu3(yon.x * p * 2.3 + 40, yon.y * p * 2.3 + 40, yon.z * p * 2.3 + 40, cesit.tohum + 1) * 0.35;
    const olcek = 1 + (n - 0.5) * 2 * cesit.genlik;
    pozisyon.setXYZ(
      i,
      yon.x * olcek * cesit.gerilmeX,
      yon.y * olcek * cesit.yassilik,
      yon.z * olcek * cesit.gerilmeZ
    );
  }

  // Yüz normallerini hesapla, her yüze baskın eksene göre UV ver (kutu eşleme).
  geometri.computeVertexNormals();
  const normal = geometri.attributes.normal;
  const uvDizisi = new Float32Array(pozisyon.count * 2);
  for (let ucgen = 0; ucgen < pozisyon.count; ucgen += 3) {
    const nx = Math.abs(normal.getX(ucgen)), ny = Math.abs(normal.getY(ucgen)), nz = Math.abs(normal.getZ(ucgen));
    for (let k = 0; k < 3; k++) {
      const i = ucgen + k;
      const x = pozisyon.getX(i), y = pozisyon.getY(i), z = pozisyon.getZ(i);
      let u, v;
      if (ny >= nx && ny >= nz) { u = x; v = z; }
      else if (nx >= nz) { u = z; v = y; }
      else { u = x; v = y; }
      uvDizisi[i * 2] = u * 0.8;
      uvDizisi[i * 2 + 1] = v * 0.8;
    }
  }
  geometri.setAttribute("uv", new THREE.BufferAttribute(uvDizisi, 2));

  // Yumuşak (gerçekçi) gölgeleme: aynı konumdaki köşelerin normallerini ortala.
  const toplam = new Map();
  const anahtar = (i) =>
    Math.round(pozisyon.getX(i) * 1e4) + "_" + Math.round(pozisyon.getY(i) * 1e4) + "_" + Math.round(pozisyon.getZ(i) * 1e4);
  for (let i = 0; i < pozisyon.count; i++) {
    const a = anahtar(i);
    const t = toplam.get(a) || [0, 0, 0];
    t[0] += normal.getX(i); t[1] += normal.getY(i); t[2] += normal.getZ(i);
    toplam.set(a, t);
  }
  const yumusakNormal = new THREE.Vector3();
  for (let i = 0; i < pozisyon.count; i++) {
    const t = toplam.get(anahtar(i));
    yumusakNormal.set(t[0], t[1], t[2]).normalize();
    normal.setXYZ(i, yumusakNormal.x, yumusakNormal.y, yumusakNormal.z);
  }
  normal.needsUpdate = true;
  geometri.computeBoundingSphere();
  return geometri;
}

// ---------------------------------------------------------------------------
// Toprak izi: kalkan taşın altında kalan, kenarı düzensiz ve yumuşak toprak.
// ---------------------------------------------------------------------------

function toprakDokusuUret(yumusakKenar = true) {
  const boyut = 128;
  const tuval = document.createElement("canvas");
  tuval.width = tuval.height = boyut;
  const ctx = tuval.getContext("2d");
  const goruntu = ctx.createImageData(boyut, boyut);
  for (let y = 0; y < boyut; y++) {
    for (let x = 0; x < boyut; x++) {
      const tane = donguluGurultu(x / 4, y / 4, 32, 51) * 0.6 + donguluGurultu(x / 2, y / 2, 64, 57) * 0.4;
      const kenar = Math.hypot(x - 63.5, y - 63.5) / 64 + (donguluGurultu(x / 16, y / 16, 8, 61) - 0.5) * 0.3;
      const i = (y * boyut + x) * 4;
      const ton = 0.65 + tane * 0.7;
      goruntu.data[i] = 255 * Math.min(1, ton);
      goruntu.data[i + 1] = 250 * Math.min(1, ton);
      goruntu.data[i + 2] = 245 * Math.min(1, ton);
      goruntu.data[i + 3] = yumusakKenar ? 255 * Math.max(0, Math.min(1, (0.98 - kenar) / 0.18)) : 255;
    }
  }
  ctx.putImageData(goruntu, 0, 0);
  const doku = new THREE.CanvasTexture(tuval);
  doku.colorSpace = THREE.SRGBColorSpace;
  return doku;
}

// Arazi ağının (harita.js: 300 m, 160 bölme) gerçek üçgen yüzeyi: iz yere tam otursun.
function araziYuzeyi(x, z, haritaBoyutu, normal) {
  const hucre = haritaBoyutu / 160;
  const i = Math.floor((x + haritaBoyutu / 2) / hucre), j = Math.floor((z + haritaBoyutu / 2) / hucre);
  const x0 = i * hucre - haritaBoyutu / 2, z0 = j * hucre - haritaBoyutu / 2;
  const u = (x - x0) / hucre, v = (z - z0) / hucre;
  const h10 = yukseklik(x0 + hucre, z0), h01 = yukseklik(x0, z0 + hucre);
  if (u + v <= 1) {
    const h00 = yukseklik(x0, z0);
    normal.set(h00 - h10, hucre, h00 - h01).normalize();
    return h00 + (h10 - h00) * u + (h01 - h00) * v;
  }
  const h11 = yukseklik(x0 + hucre, z0 + hucre);
  normal.set(h01 - h11, hucre, h10 - h11).normalize();
  return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
}

// Taşın oturacağı zemin: formül (yukseklik) değil, ekranda çizilen arazi üçgeni.
const gecici = new THREE.Vector3();
const zeminYuzeyi = (x, z, haritaBoyutu) => araziYuzeyi(x, z, haritaBoyutu, gecici);

// ---------------------------------------------------------------------------
// Taş-taş teması: her taşın üst ve alt yüzeyi küçük bir yükseklik ızgarasına çıkarılır.
// Bir taş, altındakilere değdiği ilk yükseklikte durur; böylece iç içe girmez.
// ---------------------------------------------------------------------------

const PROFIL_HUCRESI = 0.025; // m
const TEMAS_PAYI = 0.012; // taşlar birbirine bu kadar oturabilir (havada durmuş görünmesin)

function profilUret(geometri, donus, olcek) {
  const kaynak = geometri.attributes.position;
  const koseler = new Float32Array(kaynak.count * 3);
  const nokta = new THREE.Vector3();
  let erim = 0;
  for (let i = 0; i < kaynak.count; i++) {
    nokta.fromBufferAttribute(kaynak, i).multiply(olcek).applyQuaternion(donus);
    nokta.toArray(koseler, i * 3);
    erim = Math.max(erim, Math.abs(nokta.x), Math.abs(nokta.z));
  }
  const yari = Math.ceil(erim / PROFIL_HUCRESI);
  const en = yari * 2 + 1;
  const ust = new Float32Array(en * en).fill(-Infinity);
  const alt = new Float32Array(en * en).fill(Infinity);
  for (let i = 0; i < koseler.length; i += 9) {
    const ax = koseler[i], ay = koseler[i + 1], az = koseler[i + 2];
    const bx = koseler[i + 3], by = koseler[i + 4], bz = koseler[i + 5];
    const cx = koseler[i + 6], cy = koseler[i + 7], cz = koseler[i + 8];
    const alan = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(alan) < 1e-12) continue;
    const i0 = Math.ceil(Math.min(ax, bx, cx) / PROFIL_HUCRESI), i1 = Math.floor(Math.max(ax, bx, cx) / PROFIL_HUCRESI);
    const j0 = Math.ceil(Math.min(az, bz, cz) / PROFIL_HUCRESI), j1 = Math.floor(Math.max(az, bz, cz) / PROFIL_HUCRESI);
    for (let j = j0; j <= j1; j++) {
      const z = j * PROFIL_HUCRESI;
      for (let k = i0; k <= i1; k++) {
        const x = k * PROFIL_HUCRESI;
        const agirlikA = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / alan;
        const agirlikB = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / alan;
        const agirlikC = 1 - agirlikA - agirlikB;
        if (agirlikA < -1e-6 || agirlikB < -1e-6 || agirlikC < -1e-6) continue;
        const y = agirlikA * ay + agirlikB * by + agirlikC * cy;
        const h = (j + yari) * en + k + yari;
        if (y > ust[h]) ust[h] = y;
        if (y < alt[h]) alt[h] = y;
      }
    }
  }
  return { yari, en, ust, alt };
}

// (x,z) noktasındaki taşın, "diger" taşına değmeden inebileceği en alçak merkez yüksekliği.
function temasYuksekligi(x, z, profil, diger, digerProfili) {
  const kayX = Math.round((x - diger.x) / PROFIL_HUCRESI), kayZ = Math.round((z - diger.z) / PROFIL_HUCRESI);
  const toplamYari = profil.yari + digerProfili.yari;
  if (Math.abs(kayX) > toplamYari || Math.abs(kayZ) > toplamYari) return -Infinity;
  let enYuksek = -Infinity;
  const j0 = Math.max(-profil.yari, -digerProfili.yari - kayZ), j1 = Math.min(profil.yari, digerProfili.yari - kayZ);
  const i0 = Math.max(-profil.yari, -digerProfili.yari - kayX), i1 = Math.min(profil.yari, digerProfili.yari - kayX);
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const fark = digerProfili.ust[(j + kayZ + digerProfili.yari) * digerProfili.en + i + kayX + digerProfili.yari]
        - profil.alt[(j + profil.yari) * profil.en + i + profil.yari];
      if (fark > enYuksek && fark !== Infinity) enYuksek = fark;
    }
  }
  return diger.konum.y + enYuksek - TEMAS_PAYI;
}

// Taşın (x,z)'de nerede duracağı ve orada dengede olup olmadığı.
// Dengede = yere değiyor, ya da temas noktaları ağırlık merkezini çevreliyor.
// Dengede değilse kacX/kacZ, taşın kayıp düşeceği yönü verir.
function durusBul(x, z, profil, altlar, zeminY, profilAl) {
  let y = zeminY;
  for (const diger of altlar) y = Math.max(y, temasYuksekligi(x, z, profil, diger, profilAl(diger)));
  if (y < zeminY + 0.02) return { y, dengeli: true, tastaDuruyor: y > zeminY, kacX: 0, kacZ: 0 };

  const acilar = [];
  let merkezde = false, toplamX = 0, toplamZ = 0;
  for (const diger of altlar) {
    const digerProfili = profilAl(diger);
    const kayX = Math.round((x - diger.x) / PROFIL_HUCRESI), kayZ = Math.round((z - diger.z) / PROFIL_HUCRESI);
    const esik = y + TEMAS_PAYI - diger.konum.y - 0.028;
    for (let j = -profil.yari; j <= profil.yari; j++) {
      const satir = j + kayZ + digerProfili.yari;
      if (satir < 0 || satir >= digerProfili.en) continue;
      for (let i = -profil.yari; i <= profil.yari; i++) {
        const sutun = i + kayX + digerProfili.yari;
        if (sutun < 0 || sutun >= digerProfili.en) continue;
        const fark = digerProfili.ust[satir * digerProfili.en + sutun] - profil.alt[(j + profil.yari) * profil.en + i + profil.yari];
        if (!Number.isFinite(fark) || fark < esik) continue;
        const uzaklik = Math.hypot(i, j);
        if (uzaklik * PROFIL_HUCRESI < 0.04) { merkezde = true; continue; }
        acilar.push(Math.atan2(j, i));
        toplamX += i / uzaklik;
        toplamZ += j / uzaklik;
      }
    }
  }
  if (merkezde) return { y, dengeli: true, tastaDuruyor: true, kacX: 0, kacZ: 0 };
  acilar.sort((a, b) => a - b);
  let enGenisBosluk = acilar.length ? acilar[0] + Math.PI * 2 - acilar[acilar.length - 1] : Math.PI * 2;
  for (let k = 1; k < acilar.length; k++) enGenisBosluk = Math.max(enGenisBosluk, acilar[k] - acilar[k - 1]);
  if (enGenisBosluk <= Math.PI * 1.04) return { y, dengeli: true, tastaDuruyor: true, kacX: 0, kacZ: 0 };
  const boy = Math.hypot(toplamX, toplamZ);
  return boy < 1e-6
    ? { y, dengeli: false, tastaDuruyor: true, kacX: 1, kacZ: 0 }
    : { y, dengeli: false, tastaDuruyor: true, kacX: -toplamX / boy, kacZ: -toplamZ / boy };
}

// ---------------------------------------------------------------------------
// Dağılım ve oluşturma
// ---------------------------------------------------------------------------

export function tasOlustur({ haritaBoyutu = 300 } = {}) {
  const dokunmatik = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const hedefSayi = dokunmatik ? 500 : 900;
  const rastgele = tohumluUretec(20261217);
  const aralik = (alt, ust) => alt + (ust - alt) * rastgele();

  const sinir = haritaBoyutu / 2 - 10; // kenardan 10 m içeride kal
  const bosYaricap = 6; // başlangıç noktası (0,0) çevresi boş

  // Çeşit başına matris ve renk listeleri.
  const cesitler = KAYA_CESITLERI.map(() => ({ matrisler: [], renkler: [] }));
  let yerlesen = 0;
  const gommeZari = tohumluUretec(4242);
  const daireler = []; // her taşın zeminde kapladığı alan: { x, z, yaricap }
  const geometriler = KAYA_CESITLERI.map((cesit) => kayaGeometrisiUret(cesit, dokunmatik ? 2 : 3));
  const adayZari = tohumluUretec(9917);
  const profilAl = (tasi) => (tasi.profil ??= profilUret(geometriler[tasi.c], tasi.donus, tasi.olcek));

  const konum = new THREE.Vector3();
  const donus = new THREE.Quaternion();
  const olcek = new THREE.Vector3();
  const euler = new THREE.Euler();
  const matris = new THREE.Matrix4();
  const renk = new THREE.Color();

  function cesitSec() {
    let kalan = rastgele();
    for (let i = 0; i < KAYA_CESITLERI.length; i++) {
      kalan -= KAYA_CESITLERI[i].agirlik;
      if (kalan <= 0) return i;
    }
    return 0;
  }

  // boyut: taşın toplam genişliği (m). Zemine oturtur, hafifçe gömer.
  function yerlestir(x, z, boyut, yigin = null) {
    if (Math.abs(x) > sinir || Math.abs(z) > sinir) return false;
    if (Math.hypot(x, z) < bosYaricap) return false;

    const c = cesitSec();
    const cesit = KAYA_CESITLERI[c];
    const yariCap = boyut * 0.5;
    const zeminAl = (px, pz) => Math.min(
      zeminYuzeyi(px, pz, haritaBoyutu),
      zeminYuzeyi(px + yariCap * 0.6, pz, haritaBoyutu),
      zeminYuzeyi(px - yariCap * 0.6, pz, haritaBoyutu),
      zeminYuzeyi(px, pz + yariCap * 0.6, haritaBoyutu),
      zeminYuzeyi(px, pz - yariCap * 0.6, haritaBoyutu)
    );

    const egim = boyut > 1 ? 0.18 : 0.4;
    euler.set((rastgele() - 0.5) * egim, rastgele() * Math.PI * 2, (rastgele() - 0.5) * egim);
    donus.setFromEuler(euler);
    olcek.set(yariCap * aralik(0.85, 1.15), yariCap * aralik(0.9, 1.1), yariCap * aralik(0.85, 1.15));
    const profil = daireler.some((diger) => Math.hypot(diger.x - x, diger.z - z) < boyut + diger.yariCap * 2 + 3)
      ? profilUret(geometriler[c], donus, olcek) : null;
    const inisHesapla = (px, pz) => {
      // Dip, zeminin altında kalır (yaklaşık %20 gömülü).
      const zeminY = zeminAl(px, pz) + yariCap * cesit.yassilik * 0.6 + 0.005;
      if (!profil) return { y: zeminY, dengeli: true, tastaDuruyor: false };
      const altlar = daireler.filter((diger) => Math.hypot(diger.x - px, diger.z - pz) <= (yariCap + diger.yariCap) * 2);
      return durusBul(px, pz, profil, altlar, zeminY, profilAl);
    };
    let inis = inisHesapla(x, z);
    if (yigin) {
      // Birkaç aday nokta denenir: taban taşları boş yere, üst kat taşları en alçak oyuğa oturur.
      let enIyiPuan = Infinity;
      const puanla = (aday) => aday.y + (!aday.dengeli ? 1000 : yigin.ustKat && !aday.tastaDuruyor ? 100 : 0);
      enIyiPuan = puanla(inis);
      for (let deneme = 0; deneme < 28; deneme++) {
        const aci = adayZari() * Math.PI * 2;
        const uzaklik = Math.sqrt(adayZari()) * (yigin.yayilma + (yigin.ustKat ? 0.1 : 0.3));
        const px = yigin.x + Math.cos(aci) * uzaklik, pz = yigin.z + Math.sin(aci) * uzaklik;
        if (Math.abs(px) > sinir || Math.abs(pz) > sinir || Math.hypot(px, pz) < bosYaricap) continue;
        const aday = inisHesapla(px, pz);
        if (puanla(aday) < enIyiPuan - 0.005) { enIyiPuan = puanla(aday); inis = aday; x = px; z = pz; }
      }
      // Hiçbir aday dengeli değilse taş, dengeye ya da yere varana kadar kayar.
      for (let adim = 0; adim < 120 && !inis.dengeli; adim++) {
        x += inis.kacX * 0.03;
        z += inis.kacZ * 0.03;
        inis = inisHesapla(x, z);
      }
    } else if (inis.tastaDuruyor) return false; // serpinti taşı başka bir taşın içine düştü: koyma
    const zemin = zeminAl(x, z);
    konum.set(x, inis.y, z);
    matris.compose(konum, donus, olcek);
    daireler.push({
      x, z, yaricap: 0.45 * (olcek.x * cesit.gerilmeX + olcek.z * cesit.gerilmeZ),
      c, sira: cesitler[c].matrisler.length, yariCap, yassilik: cesit.yassilik,
      konum: konum.clone(), donus: donus.clone(), olcek: olcek.clone(),
      vx: 0, vz: 0, dususHizi: 0, aktif: false, izVar: false, gomme: 0, profil,
    });
    // Yere oturan taşların bir kısmı toprağa gömülü başlar.
    const tasi = daireler[daireler.length - 1];
    if (!inis.tastaDuruyor && !yigin?.ustKat && tasi.yaricap >= 0.1 && gommeZari() < 0.4) {
      const yariBoy = tasi.olcek.y * cesit.yassilik;
      const oran = 0.45 + gommeZari() * 0.25; // boyun toprak altindaki orani
      tasi.gomme = Math.min(0.45, 2 * oran * yariBoy);
      konum.y = zemin + yariBoy * (1 - 2 * oran);
      tasi.konum.copy(konum);
      matris.compose(konum, donus, olcek);
    }

    // Hafif ton farkı: bazı taşlar daha koyu/sıcak, bazıları daha açık/soğuk.
    const parlaklik = aralik(0.72, 1.05);
    renk.setRGB(
      parlaklik * aralik(0.94, 1.06),
      parlaklik * aralik(0.94, 1.06),
      parlaklik * aralik(0.92, 1.08)
    );

    cesitler[c].matrisler.push(matris.clone());
    cesitler[c].renkler.push(renk.clone());
    yerlesen++;
    return true;
  }

  // Küme maskesi: taşlar belli bölgelerde toplanır, aralar boş kalır.
  function kumeOlasiligi(x, z) {
    const kume = gurultu2(x * 0.022, z * 0.022, 5) * 0.7 + gurultu2(x * 0.09, z * 0.09, 9) * 0.3;
    const t = Math.max(0, Math.min(1, (kume - 0.48) / 0.25));
    return t * t + 0.04;
  }

  // Yığınlar: geniş taban, üstte giderek daralan iki kat.
  // yayilma: merkezden en çok uzaklık (m), yukselti: tabandan yükseklik (m).
  const YIGIN_KATLARI = [
    { adet: 10, yayilma: 1.0, enAz: 0.35, enCok: 0.75, yukselti: 0 },
    { adet: 6, yayilma: 0.5, enAz: 0.3, enCok: 0.55, yukselti: 0.17 },
    { adet: 3, yayilma: 0.2, enAz: 0.25, enCok: 0.4, yukselti: 0.34 },
  ];
  function yiginKur(x, z) {
    for (const kat of YIGIN_KATLARI) {
      for (let k = 0; k < kat.adet; k++) {
        const aci = rastgele() * Math.PI * 2;
        const uzaklik = Math.sqrt(rastgele()) * kat.yayilma;
        yerlestir(x + Math.cos(aci) * uzaklik, z + Math.sin(aci) * uzaklik, aralik(kat.enAz, kat.enCok),
          { x, z, yayilma: kat.yayilma, ustKat: kat.yukselti > 0 });
      }
    }
  }
  yiginKur(3, -11); // başlangıca yakın: telefonda hemen görülsün
  const yiginSayisi = dokunmatik ? 12 : 22;
  for (let i = 1; i < yiginSayisi; i++) yiginKur(aralik(-110, 110), aralik(-110, 110));

  const enCokDeneme = hedefSayi * 120;
  for (let deneme = 0; deneme < enCokDeneme && yerlesen < hedefSayi; deneme++) {
    const x = aralik(-sinir, sinir);
    const z = aralik(-sinir, sinir);
    if (rastgele() > kumeOlasiligi(x, z)) continue;

    // Boyut: çoğu küçük (0.1-0.5 m), bir kısmı orta (0.5-1 m), birkaç kaya (1-2.5 m).
    const zar = rastgele();
    let boyut;
    if (zar < 0.03) boyut = aralik(1.0, 2.5);
    else if (zar < 0.15) boyut = aralik(0.5, 1.0);
    else boyut = 0.1 + 0.4 * rastgele() * rastgele();

    if (!yerlestir(x, z, boyut)) continue;

    // Büyük taşların dibinde birkaç ufak taş (gerçekçi serpinti).
    if (boyut > 0.5) {
      const ek = boyut > 1 ? 4 : 2;
      for (let k = 0; k < ek && yerlesen < hedefSayi; k++) {
        const aci = rastgele() * Math.PI * 2;
        const uzaklik = boyut * aralik(0.7, 1.5);
        yerlestir(x + Math.cos(aci) * uzaklik, z + Math.sin(aci) * uzaklik, aralik(0.1, 0.3));
      }
    }
  }

  // Ortak malzeme: tek doku, bump olarak da kullanılır (ek doku maliyeti yok).
  const doku = kayaDokusuUret(tohumluUretec(77));
  const malzeme = new THREE.MeshStandardMaterial({
    map: doku,
    bumpMap: doku,
    bumpScale: 1.0,
    roughness: 0.9,
    metalness: 0.0,
  });

  const grup = new THREE.Group();
  grup.userData.tip = "tas";
  const ornekler = [];
  KAYA_CESITLERI.forEach((cesit, c) => {
    const adet = cesitler[c].matrisler.length;
    if (adet === 0) return;
    const mesh = new THREE.InstancedMesh(geometriler[c], malzeme, adet);
    for (let i = 0; i < adet; i++) {
      mesh.setMatrixAt(i, cesitler[c].matrisler[i]);
      mesh.setColorAt(i, cesitler[c].renkler[i]);
    }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    ornekler[c] = mesh;
    grup.add(mesh);
  });

  // ---- Toprak izleri: nemli (koyu, parlak) ve kuru (açık, mat) ----
  const izler = []; // çim bitmeyen eski taş yerleri: { x, z, yaricap }
  const izGeometrisi = new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2);
  const toprakDokusu = toprakDokusuUret();
  const izMeshi = (renkKodu, puruz) => {
    const mesh = new THREE.InstancedMesh(izGeometrisi, new THREE.MeshStandardMaterial({
      color: renkKodu, map: toprakDokusu, roughness: puruz, metalness: 0,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }), daireler.length);
    mesh.count = 0;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    grup.add(mesh);
    return mesh;
  };
  const nemliIz = izMeshi(0x2e1d10, 0.55);
  const kuruIz = izMeshi(0x6e5034, 1.0);
  const yukariYon = new THREE.Vector3(0, 1, 0);
  const zeminNormali = new THREE.Vector3();
  const izNesnesi = new THREE.Object3D();

  // Alçak yerler ve bazı bölgeler nemli kalır.
  const nemliMi = (x, z) => gurultu2(x * 0.06, z * 0.06, 71) * 0.65 + (1 - yukseklik(x, z) / 9.6) * 0.35 > 0.52;
  // Çanak için kenarı saydam olmayan toprak dokusu (saydamlık köşe renginden gelir).
  const toprakIcDokusu = toprakDokusuUret(false);

  function izBirak(tasi) {
    const { x, z, yaricap } = tasi;
    izler.push({ x, z, yaricap });
    const mesh = nemliMi(x, z) ? nemliIz : kuruIz;
    const y = araziYuzeyi(x, z, haritaBoyutu, zeminNormali);
    izNesnesi.position.set(x, y + 0.008, z);
    izNesnesi.quaternion.setFromUnitVectors(yukariYon, zeminNormali);
    izNesnesi.rotateY(Math.random() * Math.PI * 2);
    izNesnesi.scale.setScalar(yaricap * 1.25);
    izNesnesi.updateMatrix();
    const ton = 0.85 + Math.random() * 0.3;
    mesh.setMatrixAt(mesh.count, izNesnesi.matrix);
    mesh.setColorAt(mesh.count, renk.setRGB(ton, ton * (0.95 + Math.random() * 0.1), ton));
    mesh.count++;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }

  // ---- Çukurlar: arazinin o dairesi çizilmez, yerine toprak çanak konur ----
  const EN_COK_CUKUR = 32; // dolunca en eski çukur kapanıp düz toprak izine döner
  const cukurlar = [];
  const cukurUniformlari = {
    uCukurlar: { value: Array.from({ length: EN_COK_CUKUR }, () => new THREE.Vector3()) },
    uCukurSayisi: { value: 0 },
  };

  function araziyeBagla(arazi) {
    arazi.material.onBeforeCompile = (golgelendirici) => {
      Object.assign(golgelendirici.uniforms, cukurUniformlari);
      golgelendirici.vertexShader = "varying vec2 vCukurXZ;\n" + golgelendirici.vertexShader.replace(
        "#include <begin_vertex>", "#include <begin_vertex>\nvCukurXZ = position.xz;");
      golgelendirici.fragmentShader =
        "varying vec2 vCukurXZ;\nuniform vec3 uCukurlar[" + EN_COK_CUKUR + "];\nuniform int uCukurSayisi;\n" +
        golgelendirici.fragmentShader.replace("#include <clipping_planes_fragment>",
          "#include <clipping_planes_fragment>\n" +
          "for (int i = 0; i < " + EN_COK_CUKUR + "; i++) {\n" +
          "  if (i >= uCukurSayisi) break;\n" +
          "  if (distance(vCukurXZ, uCukurlar[i].xy) < uCukurlar[i].z) discard;\n" +
          "}");
    };
    arazi.material.customProgramCacheKey = () => "arazi-cukur";
    arazi.material.needsUpdate = true;
  }

  function cukurUniformlariniYaz() {
    cukurlar.forEach((cukur, i) => cukurUniformlari.uCukurlar.value[i].set(cukur.x, cukur.z, cukur.r * 1.08));
    cukurUniformlari.uCukurSayisi.value = cukurlar.length;
  }

  function canakGeometrisi(x, z, r, derinlik) {
    const DILIM = 20;
    // [yaricap orani, derinlik orani, saydamlik, parlaklik]
    const halkalar = [[1.35, 0, 0, 1], [1.15, 0, 1, 1], [1, 0, 1, 0.95], [0.72, 0.7, 1, 0.7], [0.38, 0.95, 1, 0.55], [0, 1, 1, 0.5]];
    const kose = [], renkler = [], uv = [], sira = [];
    for (const [oran, derin, alfa, parlak] of halkalar) {
      for (let i = 0; i <= DILIM; i++) {
        const aci = (i / DILIM) * Math.PI * 2;
        const px = x + Math.cos(aci) * r * oran, pz = z + Math.sin(aci) * r * oran;
        kose.push(px, araziYuzeyi(px, pz, haritaBoyutu, zeminNormali) + 0.005 - derin * derinlik, pz);
        renkler.push(parlak, parlak, parlak, alfa);
        uv.push(0.5 + Math.cos(aci) * oran * 0.3, 0.5 + Math.sin(aci) * oran * 0.3);
      }
    }
    for (let h = 0; h < halkalar.length - 1; h++) {
      for (let i = 0; i < DILIM; i++) {
        const d = h * (DILIM + 1) + i, ic = d + DILIM + 1;
        sira.push(d, ic, d + 1, d + 1, ic, ic + 1);
      }
    }
    const geometri = new THREE.BufferGeometry();
    geometri.setAttribute("position", new THREE.Float32BufferAttribute(kose, 3));
    geometri.setAttribute("color", new THREE.Float32BufferAttribute(renkler, 4));
    geometri.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometri.setIndex(sira);
    geometri.computeVertexNormals();
    return geometri;
  }

  function cukurAc(tasi) {
    const { x, z } = tasi;
    const r = tasi.yaricap * 1.05;
    const nemli = nemliMi(x, z);
    const mesh = new THREE.Mesh(canakGeometrisi(x, z, r, tasi.gomme), new THREE.MeshStandardMaterial({
      color: nemli ? 0x2e1d10 : 0x6e5034, map: toprakIcDokusu, roughness: nemli ? 0.55 : 1,
      vertexColors: true, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    mesh.receiveShadow = true;
    grup.add(mesh);
    if (cukurlar.length === EN_COK_CUKUR) {
      const eski = cukurlar.shift();
      grup.remove(eski.mesh);
      eski.mesh.geometry.dispose();
      eski.mesh.material.dispose();
      izBirak(eski.tasKaydi);
    }
    cukurlar.push({ x, z, r, mesh, tasKaydi: { x, z, yaricap: tasi.yaricap } });
    izler.push({ x, z, yaricap: r * 1.2 });
    cukurUniformlariniYaz();
  }

  // ---- Hareket: kütle yarıçapın küpüyle artar ----
  const OYUNCU_YARICAPI = 0.25;
  const AGIR = 0.3; // bu yarıçaptan büyük taş kımıldamaz
  const aktifler = new Set();
  const eksen = new THREE.Vector3();
  const yuvarlanma = new THREE.Quaternion();
  let maskeEskidi = false;

  const oturmaYuksekligi = (tasi) =>
    Math.min(
      zeminYuzeyi(tasi.x, tasi.z, haritaBoyutu),
      zeminYuzeyi(tasi.x + tasi.yariCap * 0.6, tasi.z, haritaBoyutu),
      zeminYuzeyi(tasi.x - tasi.yariCap * 0.6, tasi.z, haritaBoyutu),
      zeminYuzeyi(tasi.x, tasi.z + tasi.yariCap * 0.6, haritaBoyutu),
      zeminYuzeyi(tasi.x, tasi.z - tasi.yariCap * 0.6, haritaBoyutu)
    ) + tasi.yariCap * tasi.yassilik * 0.6 + 0.005;

  // Zemin ya da altta kalan taşlar: hangisi yüksekse taş orada durur.
  // Taş (x,z,y)'de olsaydı altındakilere göre nasıl dururdu?
  function durusu(tasi, x, z, y) {
    const altlar = daireler.filter((diger) => diger !== tasi && diger.konum.y <= y - 0.01
      && Math.hypot(diger.x - x, diger.z - z) <= (tasi.yariCap + diger.yariCap) * 2);
    return durusBul(x, z, profilAl(tasi), altlar, oturmaYuksekligi({ x, z, yariCap: tasi.yariCap, yassilik: tasi.yassilik }), profilAl);
  }

  // Taşın varacağı yer bir kerede hesaplanır. Yol boyunca yükseklik hiç artmaz:
  // taş tırmanamaz, iki yön arasında titreyemez; inecek yer kalmadıysa sıkışıp durur.
  function inisPlanla(tasi) {
    const zeminY = oturmaYuksekligi(tasi);
    if (tasi.konum.y < zeminY) return { x: tasi.x, z: tasi.z, y: zeminY }; // çukurdan çıkan taş
    let x = tasi.x, z = tasi.z, y = tasi.konum.y;
    let durum = durusu(tasi, x, z, y);
    y = Math.min(y, durum.y);
    for (let adim = 0; adim < 40 && !durum.dengeli; adim++) {
      let ilerledi = false;
      for (const sapma of [0, 0.8, -0.8, 1.57, -1.57]) {
        const yonX = durum.kacX * Math.cos(sapma) - durum.kacZ * Math.sin(sapma);
        const yonZ = durum.kacX * Math.sin(sapma) + durum.kacZ * Math.cos(sapma);
        const px = Math.max(-sinir, Math.min(sinir, x + yonX * 0.04));
        const pz = Math.max(-sinir, Math.min(sinir, z + yonZ * 0.04));
        const aday = durusu(tasi, px, pz, y);
        if (aday.y > y + 0.005) continue;
        x = px; z = pz; y = Math.min(y, aday.y); durum = aday;
        ilerledi = true;
        break;
      }
      if (!ilerledi) break;
    }
    return { x, z, y };
  }

  // Hareket eden taşların çevresi: oradaki üst taşlar aralıklarla yeniden denetlenir.
  const sarsilanlar = new Map();
  let denetimSayaci = 0;
  function cevreyiDenetle() {
    const bolgeler = [...sarsilanlar.values()];
    sarsilanlar.clear();
    for (const diger of daireler) {
      if (diger.aktif || diger.konum.y <= oturmaYuksekligi(diger) + 0.03) continue;
      if (!bolgeler.some((b) => Math.hypot(diger.x - b.x, diger.z - b.z) < 2)) continue;
      const plan = inisPlanla(diger);
      if (diger.konum.y - plan.y > 0.02) uyandir(diger);
    }
  }

  function uyandir(tasi) {
    tasi.hedef = null;
    if (tasi.aktif) return;
    tasi.aktif = true;
    aktifler.add(tasi);
  }

  function kaydir(tasi, dx, dz, zincir = 0) {
    const yol = Math.hypot(dx, dz);
    if (yol < 1e-5) return;
    // İlk kımıldamada, yere oturan taş eski yerinde toprak izi bırakır.
    if (!tasi.izVar) {
      tasi.izVar = true;
      if (tasi.gomme > 0) {
        cukurAc(tasi);
        tasi.gomme = 0;
      } else if (tasi.konum.y <= oturmaYuksekligi(tasi) + 0.03) izBirak(tasi);
    }
    tasi.x = Math.max(-sinir, Math.min(sinir, tasi.x + dx));
    tasi.z = Math.max(-sinir, Math.min(sinir, tasi.z + dz));
    if (tasi.c !== 2) { // yassı taş yuvarlanmaz, yalnız kayar
      eksen.set(dz, 0, -dx).normalize();
      tasi.donus.premultiply(yuvarlanma.setFromAxisAngle(eksen, yol / tasi.yariCap));
      tasi.profil = null;
    }
    uyandir(tasi);
    maskeEskidi = true;
    carpistir(tasi, dx, dz, zincir);
    // Üstüne yaslanan taşlar desteğini kaybeder ve düşer.
    for (const diger of daireler) {
      if (diger === tasi || diger.aktif) continue;
      if (Math.hypot(diger.x - tasi.x, diger.z - tasi.z) > tasi.yaricap + diger.yaricap) continue;
      if (diger.konum.y > oturmaYuksekligi(diger) + 0.03) uyandir(diger);
    }
  }

  // Hareket eden taş komşusunun içine giremez. Yalnız bu adımda artan iç içelik düzeltilir:
  // yığında baştan birbirine değen taşlar kendiliğinden dağılmaz.
  function carpistir(tasi, dx, dz, zincir) {
    for (const diger of daireler) {
      if (diger === tasi) continue;
      const enAz = (tasi.yaricap + diger.yaricap) * 0.95;
      const ax = diger.x - tasi.x, az = diger.z - tasi.z;
      if (Math.abs(ax) >= enAz || Math.abs(az) >= enAz) continue;
      const uzaklik = Math.hypot(ax, az);
      if (uzaklik >= enAz || uzaklik < 1e-4) continue;
      // Üst üste duran (yükseklik farkı büyük) taşlar birbirini yana itmez.
      const boylar = tasi.olcek.y * tasi.yassilik + diger.olcek.y * diger.yassilik;
      if (Math.abs(tasi.konum.y - diger.konum.y) > boylar * 0.6) continue;
      const yaklasma = Math.hypot(ax + dx, az + dz) - uzaklik;
      const duzeltme = Math.min(enAz - uzaklik, yaklasma);
      if (duzeltme <= 0) continue;

      const nx = ax / uzaklik, nz = az / uzaklik;
      const sabit = diger.gomme > 0 || diger.yaricap >= AGIR || zincir >= 3;
      const kutle = tasi.yaricap ** 3, digerKutle = diger.yaricap ** 3;
      const pay = sabit ? 0 : kutle / (kutle + digerKutle); // karşı taşın alacağı pay
      tasi.x -= nx * duzeltme * (1 - pay);
      tasi.z -= nz * duzeltme * (1 - pay);

      // Çarpma hızı kütleye göre paylaşılır.
      const hiz = tasi.vx * nx + tasi.vz * nz;
      if (hiz > 0) {
        tasi.vx -= nx * hiz * (sabit ? 1 : 1 - pay);
        tasi.vz -= nz * hiz * (sabit ? 1 : 1 - pay);
        diger.vx += nx * hiz * pay;
        diger.vz += nz * hiz * pay;
      }
      if (!sabit) kaydir(diger, nx * duzeltme * pay, nz * duzeltme * pay, zincir + 1);
    }
  }

  // Taş hareketi bitip çim maskesi yenilenmesi gerekiyorsa true döner.
  function guncelle(oyuncu, onceki, dt) {
    const gecen = Math.max(0.001, Math.min(dt, 0.05));
    const hizX = (oyuncu.x - onceki.x) / gecen, hizZ = (oyuncu.z - onceki.z) / gecen;

    for (const tasi of daireler) {
      const dx = tasi.x - oyuncu.x, dz = tasi.z - oyuncu.z;
      const enYakin = tasi.yaricap + OYUNCU_YARICAPI;
      if (Math.abs(dx) >= enYakin || Math.abs(dz) >= enYakin) continue;
      const uzaklik = Math.hypot(dx, dz);
      if (uzaklik >= enYakin || uzaklik < 1e-4) continue;
      const nx = dx / uzaklik, nz = dz / uzaklik;
      const binme = enYakin - uzaklik;
      const direnc = Math.min(1, Math.pow(tasi.yaricap * (1 + tasi.gomme * 2) / AGIR, 3)); // gömülü taş daha zor oynar
      oyuncu.x -= nx * binme * direnc;
      oyuncu.z -= nz * binme * direnc;
      if (direnc >= 1) continue;
      const gomuluydu = tasi.gomme > 0;
      kaydir(tasi, nx * binme * (1 - direnc), nz * binme * (1 - direnc));
      const carpma = Math.min(5, hizX * nx + hizZ * nz);
      const tekme = carpma * 1.25 * (1 - direnc) * (gomuluydu ? 0.5 : 1);
      if (carpma > 0.5 && tekme > tasi.vx * nx + tasi.vz * nz) {
        tasi.vx = nx * tekme;
        tasi.vz = nz * tekme;
      }
    }

    const degisen = new Set();
    for (const tasi of aktifler) {
      sarsilanlar.set(Math.round(tasi.x) + "_" + Math.round(tasi.z), { x: tasi.x, z: tasi.z });
      let x = tasi.x, z = tasi.z, y = tasi.konum.y, bitti = false;
      const hiz = Math.hypot(tasi.vx, tasi.vz);
      if (hiz > 0.05) {
        kaydir(tasi, tasi.vx * gecen, tasi.vz * gecen);
        // Yokuş aşağı hızlanır; yassı taş çabuk durur, diğerleri yuvarlanır.
        zeminYuzeyi(tasi.x, tasi.z, haritaBoyutu);
        tasi.vx += gecici.x * 7 * gecen;
        tasi.vz += gecici.z * 7 * gecen;
        const yeniHiz = Math.hypot(tasi.vx, tasi.vz);
        const yassi = tasi.c === 2;
        const kalanHiz = Math.max(0, yeniHiz * Math.exp(-(yassi ? 4 : 1.2) * gecen) - (yassi ? 2 : 0.8) * gecen);
        tasi.vx *= kalanHiz / (yeniHiz || 1);
        tasi.vz *= kalanHiz / (yeniHiz || 1);
        x = tasi.x; z = tasi.z;
      } else tasi.vx = tasi.vz = 0;

      const kaydi = Math.hypot(x - tasi.konum.x, z - tasi.konum.z) > 1e-5;
      if (kaydi) {
        // İtilen taş: önü yüksekse tırmanmaz, olduğu yerde kalır.
        tasi.hedef = null;
        const zeminY = oturmaYuksekligi(tasi);
        const durum = durusu(tasi, x, z, y);
        if (durum.y > Math.max(y, zeminY) + 0.04) {
          x = tasi.x = tasi.konum.x;
          z = tasi.z = tasi.konum.z;
          tasi.vx = tasi.vz = 0;
        } else {
          const hedefY = Math.max(durum.y, zeminY);
          if (y > hedefY) {
            tasi.dususHizi += 9.8 * gecen;
            y = Math.max(hedefY, y - tasi.dususHizi * gecen);
          } else {
            y = Math.min(hedefY, y + 2 * gecen);
            tasi.dususHizi = 0;
          }
        }
      } else if (tasi.vx === 0 && tasi.vz === 0) {
        tasi.hedef ??= inisPlanla(tasi);
        const hedef = tasi.hedef;
        const kalan = Math.hypot(hedef.x - x, hedef.z - z), adim = 1.2 * gecen;
        if (kalan <= adim) { x = hedef.x; z = hedef.z; }
        else { x += (hedef.x - x) / kalan * adim; z += (hedef.z - z) / kalan * adim; }
        tasi.x = x; tasi.z = z;
        if (y > hedef.y) {
          tasi.dususHizi += 9.8 * gecen;
          y = Math.max(hedef.y, y - tasi.dususHizi * gecen);
        } else y = Math.min(hedef.y, y + 0.9 * gecen);
        if (kalan > 1e-4 || y !== hedef.y) maskeEskidi = true;
        bitti = x === hedef.x && z === hedef.z && y === hedef.y;
      }

      tasi.konum.set(x, y, z);
      ornekler[tasi.c].setMatrixAt(tasi.sira, matris.compose(tasi.konum, tasi.donus, tasi.olcek));
      degisen.add(ornekler[tasi.c]);
      if (bitti) {
        tasi.dususHizi = 0;
        tasi.hedef = null;
        tasi.aktif = false;
        aktifler.delete(tasi);
      }
    }
    for (const mesh of degisen) mesh.instanceMatrix.needsUpdate = true;
    if (sarsilanlar.size > 0 && (++denetimSayaci % 8 === 0 || aktifler.size === 0)) cevreyiDenetle();

    if (maskeEskidi && aktifler.size === 0) {
      maskeEskidi = false;
      return true;
    }
    return false;
  }

  return { mesh: grup, daireler, izler, guncelle, araziyeBagla };
}
