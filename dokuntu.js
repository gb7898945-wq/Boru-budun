// dokuntu.js — ZEMİN DÖKÜNTÜLERİ: çakıl, kuru dal, kuru ot tutamı (aşama 1.4)
// Dış model/resim yok: geometri ve renkler koddan üretilir.
// Kullanım: const dokuntu = dokuntuOlustur(); sahne.add(dokuntu.mesh);
//           her karede: dokuntu.guncelle(kamera.position, kazma.daireler);
// Yalnız oyuncunun çevresi çizilir; hücre tohumu sabit olduğu için dönünce aynı yerde çıkar.
// Küçük oldukları için çarpışma ve gölge düşürme yok (mobil FPS), gölge alırlar.

import * as THREE from "three";
import { yukseklik, bolgeAgirliklari, yolAgirligi } from "./harita.js";

const HUCRE = 8;                      // hücre kenarı (m)
const ARAZI_YARI = 150, KARE = 1.875; // harita.js / dunya.js köşe aralığı

function tohumluUretec(tohum) {
  let durum = tohum >>> 0;
  return () => {
    durum = (durum + 0x6d2b79f5) >>> 0;
    let t = Math.imul(durum ^ (durum >>> 15), durum | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Çizilen zemin üçgeninin üstündeki yükseklik (küçük nesneler gömülmesin, havada kalmasın).
function zeminYuksekligi(x, z) {
  const gx = (x + ARAZI_YARI) / KARE, gz = (z + ARAZI_YARI) / KARE;
  const ix = Math.floor(gx), iz = Math.floor(gz), u = gx - ix, v = gz - iz;
  const h = (i, j) => yukseklik(i * KARE - ARAZI_YARI, j * KARE - ARAZI_YARI);
  const b = h(ix, iz + 1), d = h(ix + 1, iz);
  if (u + v <= 1) {
    const a = h(ix, iz);
    return a + (d - a) * u + (b - a) * v;
  }
  const c = h(ix + 1, iz + 1);
  return c + (b - c) * (1 - u) + (d - c) * (1 - v);
}

function geometriYap(konumlar) {
  const geometri = new THREE.BufferGeometry();
  geometri.setAttribute("position", new THREE.Float32BufferAttribute(konumlar, 3));
  geometri.computeVertexNormals();
  return geometri;
}

// Köşeli, düzensiz küçük taş (20 üçgen).
function cakilGeometrisi() {
  const geometri = new THREE.IcosahedronGeometry(1, 0);
  const p = geometri.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // Aynı köşe her üçgende aynı miktarda oynar: yüzeyde yarık oluşmaz.
    const k = 1 + 0.35 * Math.sin(x * 5.1 + y * 7.3 + z * 3.7);
    p.setXYZ(i, x * k, y * k * 0.6, z * k);
  }
  geometri.computeVertexNormals();
  return geometri;
}

// İki uç arasında üç yüzlü ince çubuk.
function cubukEkle(konumlar, a, b, kalinA, kalinB) {
  const yon = new THREE.Vector3().subVectors(b, a).normalize();
  const yan = new THREE.Vector3(0, 1, 0).cross(yon).normalize();
  const ust = new THREE.Vector3().crossVectors(yon, yan);
  const halka = (merkez, r) => [0, 1, 2].map((k) => {
    const aci = (k / 3) * Math.PI * 2;
    return merkez.clone().addScaledVector(yan, Math.cos(aci) * r).addScaledVector(ust, Math.sin(aci) * r);
  });
  const alt = halka(a, kalinA), uc = halka(b, kalinB);
  for (let k = 0; k < 3; k++) {
    const s = (k + 1) % 3;
    for (const n of [alt[k], alt[s], uc[k], alt[s], uc[s], uc[k]]) konumlar.push(n.x, n.y, n.z);
  }
}

// Kırık uçlu, çatallı kuru dal (yaklaşık 1 birim boy).
function dalGeometrisi() {
  const n = (x, y, z) => new THREE.Vector3(x, y, z);
  const konumlar = [];
  cubukEkle(konumlar, n(-0.5, 0, 0), n(-0.05, 0.02, 0.06), 0.035, 0.028);
  cubukEkle(konumlar, n(-0.05, 0.02, 0.06), n(0.5, 0, -0.02), 0.028, 0.012);
  cubukEkle(konumlar, n(-0.05, 0.02, 0.06), n(0.22, 0.05, 0.3), 0.018, 0.007);
  cubukEkle(konumlar, n(0.18, 0.01, 0.025), n(0.34, 0.03, -0.18), 0.012, 0.005);
  return geometriYap(konumlar);
}

// Sararmış ot tutamı: dışa yatan ince yapraklar.
function tutamGeometrisi() {
  const rastgele = tohumluUretec(77);
  const konumlar = [];
  for (let i = 0; i < 16; i++) {
    const aci = rastgele() * Math.PI * 2, c = Math.cos(aci), s = Math.sin(aci);
    const kok = rastgele() * 0.25, acilma = 0.3 + rastgele() * 0.7, boy = 0.5 + rastgele() * 0.6;
    const en = 0.04;
    const x = c * kok, z = s * kok;
    konumlar.push(x - s * en, 0, z + c * en, x + s * en, 0, z - c * en, x + c * acilma, boy, z + s * acilma);
  }
  return geometriYap(konumlar);
}

export function dokuntuOlustur() {
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const menzil = dokunmatik ? 30 : 45;
  const oran = dokunmatik ? 0.7 : 1;
  const kapasiteOrani = Math.PI * (menzil + HUCRE) ** 2 / (HUCRE * HUCRE);
  const grup = new THREE.Group();
  grup.userData.tip = "dokuntu";

  // adet: hücre başına aday sayısı. Kabul olasılığı bölgeye göre belirlenir.
  const turler = [
    { ad: "cakil", adet: 40, geometri: cakilGeometrisi(), renkler: [0xb5ada0, 0x9a8f7f, 0xc9c1b2, 0x8c8173] },
    { ad: "dal", adet: 7, geometri: dalGeometrisi(), renkler: [0x6e5a43, 0x857259, 0x5a4a38] },
    { ad: "tutam", adet: 16, geometri: tutamGeometrisi(), renkler: [0xb8a262, 0x9d8a50, 0xc7b47a] },
  ];
  for (const tur of turler) {
    tur.adet = Math.round(tur.adet * oran);
    const malzeme = new THREE.MeshStandardMaterial({
      roughness: 0.95,
      flatShading: tur.ad === "cakil",
      side: tur.ad === "tutam" ? THREE.DoubleSide : THREE.FrontSide,
    });
    tur.mesh = new THREE.InstancedMesh(tur.geometri, malzeme, Math.ceil(kapasiteOrani * tur.adet));
    tur.mesh.receiveShadow = true;
    tur.mesh.frustumCulled = false; // hep oyuncunun çevresinde
    tur.mesh.count = 0;
    grup.add(tur.mesh);
  }

  const bolge = {};
  // Bu noktada bu türün bulunma olasılığı.
  function olasilik(ad, x, z) {
    bolgeAgirliklari(x, z, bolge);
    const yol = yolAgirligi(x, z);
    const cayir = Math.max(0, 1 - bolge.kuru - bolge.ciplak - bolge.cakil);
    if (ad === "cakil") return Math.min(1, 0.08 + 0.9 * bolge.cakil + 0.3 * bolge.ciplak + 0.25 * yol);
    if (ad === "dal") return (0.35 * cayir + 0.6 * bolge.kuru + 0.3 * bolge.ciplak) * (1 - yol);
    return Math.min(1, 0.1 * cayir + 0.85 * bolge.kuru + 0.15 * bolge.ciplak) * (1 - yol);
  }

  const hucreler = new Map(); // "i,j" -> tür başına öğe listesi
  const yukari = new THREE.Vector3(0, 1, 0);

  function hucreKur(i, j) {
    return turler.map((tur, sira) => {
      const rastgele = tohumluUretec(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(sira + 1, 83492791));
      const ogeler = [];
      for (let k = 0; k < tur.adet; k++) {
        // Sayılar her aday için aynı sırada çekilir.
        const x = (i + rastgele()) * HUCRE, z = (j + rastgele()) * HUCRE;
        const sans = rastgele(), don = rastgele() * Math.PI * 2, boyut = rastgele();
        const renkSirasi = Math.floor(rastgele() * tur.renkler.length);
        if (sans >= olasilik(tur.ad, x, z)) continue;
        let olcek, kaldirma;
        if (tur.ad === "cakil") {
          olcek = 0.025 + 0.075 * boyut * boyut; // çoğu ufak, arada irisi
          kaldirma = olcek * 0.2;
        } else if (tur.ad === "dal") {
          olcek = 0.3 + 0.6 * boyut;
          kaldirma = 0.03 * olcek;
        } else {
          olcek = 0.12 + 0.16 * boyut;
          kaldirma = -0.01;
        }
        // Dal eğime yatar: iki ucu da yere değsin.
        const donus = new THREE.Quaternion().setFromAxisAngle(yukari, don);
        if (tur.ad === "dal") {
          const e = 0.3;
          const normal = new THREE.Vector3(
            zeminYuksekligi(x - e, z) - zeminYuksekligi(x + e, z), 2 * e,
            zeminYuksekligi(x, z - e) - zeminYuksekligi(x, z + e)
          ).normalize();
          donus.premultiply(new THREE.Quaternion().setFromUnitVectors(yukari, normal));
        }
        const matris = new THREE.Matrix4().compose(
          new THREE.Vector3(x, zeminYuksekligi(x, z) + kaldirma, z), donus, new THREE.Vector3().setScalar(olcek)
        );
        ogeler.push({ x, z, matris, renk: new THREE.Color(tur.renkler[renkSirasi]) });
      }
      return ogeler;
    });
  }

  function yerlestir(oyuncu, kazilan) {
    const gerekli = [];
    const ortaI = Math.floor(oyuncu.x / HUCRE), ortaJ = Math.floor(oyuncu.z / HUCRE);
    const cap = Math.ceil(menzil / HUCRE);
    for (let j = ortaJ - cap; j <= ortaJ + cap; j++) {
      for (let i = ortaI - cap; i <= ortaI + cap; i++) {
        const mesafe = Math.hypot((i + 0.5) * HUCRE - oyuncu.x, (j + 0.5) * HUCRE - oyuncu.z);
        if (mesafe <= menzil) gerekli.push({ i, j, mesafe });
      }
    }
    gerekli.sort((a, b) => a.mesafe - b.mesafe);
    const yeni = new Map();
    for (const { i, j } of gerekli) {
      const anahtar = i + "," + j;
      yeni.set(anahtar, hucreler.get(anahtar) || hucreKur(i, j));
    }
    hucreler.clear();
    for (const [anahtar, deger] of yeni) hucreler.set(anahtar, deger);

    turler.forEach((tur, sira) => {
      const { mesh } = tur;
      let sayi = 0;
      for (const hucre of hucreler.values()) {
        for (const oge of hucre[sira]) {
          if (sayi >= mesh.instanceMatrix.count) break;
          // Kazılan yerde döküntü kalmaz.
          if (kazilan.some((d) => Math.hypot(d.x - oge.x, d.z - oge.z) < d.yaricap)) continue;
          mesh.setMatrixAt(sayi, oge.matris);
          mesh.setColorAt(sayi, oge.renk);
          sayi++;
        }
      }
      mesh.count = sayi;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }

  let sonAnahtar = "", sonKazi = 0;

  return {
    mesh: grup,
    guncelle(oyuncu, kazilan = []) {
      // Yalnız yeni hücreye geçince ya da kazı yapılınca yenilenir.
      const anahtar = Math.floor(oyuncu.x / HUCRE) + "," + Math.floor(oyuncu.z / HUCRE);
      if (anahtar === sonAnahtar && kazilan.length === sonKazi) return;
      sonAnahtar = anahtar;
      sonKazi = kazilan.length;
      yerlestir(oyuncu, kazilan);
    },
  };
}
