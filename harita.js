// harita.js — ARAZİ / HARİTA (v2, aşama 1/5)
// Dış dosya/heightmap resmi yok: yükseklik ve doku tamamen koddan,
// basit bir "değer gürültüsü" (value noise) ile üretiliyor.
// yukseklik(x,z) başka dosyalardan da çağrılabilir (örn. bir nesneyi
// zemine oturtmak için) — bu yüzden ayrıca dışa aktarılıyor.

import * as THREE from "three";

function tohumluRastgele(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function degerGurultusu(x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const yumusat = (t) => t * t * (3 - 2 * t);
  const a = tohumluRastgele(x0, y0);
  const b = tohumluRastgele(x0 + 1, y0);
  const c = tohumluRastgele(x0, y0 + 1);
  const d = tohumluRastgele(x0 + 1, y0 + 1);
  const ux = yumusat(fx), uy = yumusat(fy);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function katmanliGurultu(x, y, katmanSayisi = 4) {
  let toplam = 0, genlik = 1, frekans = 1, maksGenlik = 0;
  for (let i = 0; i < katmanSayisi; i++) {
    toplam += degerGurultusu(x * frekans, y * frekans) * genlik;
    maksGenlik += genlik;
    genlik *= 0.5;
    frekans *= 2;
  }
  return toplam / maksGenlik;
}

// Dünya koordinatında (x,z) için zemin yüksekliği.
// Düşük frekans: geniş bozkır dalgalanmaları. Yüksek frekans: ince pürüz.
export function yukseklik(x, z) {
  const genis = katmanliGurultu(x * 0.012, z * 0.012, 4);
  const ince = katmanliGurultu(x * 0.08, z * 0.08, 2);
  return genis * 9 + ince * 0.6;
}

function araziDokusuUret() {
  const boyut = 512;
  const tuval = document.createElement("canvas");
  tuval.width = tuval.height = boyut;
  const ctx = tuval.getContext("2d");
  const goruntu = ctx.createImageData(boyut, boyut);
  const cim = [86, 102, 45];
  const toprak = [130, 112, 62];
  for (let y = 0; y < boyut; y++) {
    for (let x = 0; x < boyut; x++) {
      const i = (y * boyut + x) * 4;
      const t = Math.max(0, Math.min(1, katmanliGurultu(x * 0.08, y * 0.08, 3)));
      goruntu.data[i] = cim[0] + (toprak[0] - cim[0]) * t * 0.35;
      goruntu.data[i + 1] = cim[1] + (toprak[1] - cim[1]) * t * 0.35;
      goruntu.data[i + 2] = cim[2] + (toprak[2] - cim[2]) * t * 0.35;
      goruntu.data[i + 3] = 255;
    }
  }
  ctx.putImageData(goruntu, 0, 0);
  // Ot cizgileri: cimin bittigi uzaklikta zemin ciplak gorunmesin.
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 6000; i++) {
    const x = tohumluRastgele(i, 1) * boyut, y = tohumluRastgele(i, 2) * boyut;
    ctx.strokeStyle = tohumluRastgele(i, 3) < 0.6 ? "rgba(160,157,88,0.55)" : "rgba(52,66,26,0.5)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (tohumluRastgele(i, 4) - 0.5) * 8, y - 4 - tohumluRastgele(i, 5) * 8);
    ctx.stroke();
  }
  const doku = new THREE.CanvasTexture(tuval);
  doku.wrapS = doku.wrapT = THREE.RepeatWrapping;
  doku.repeat.set(40, 40);
  doku.colorSpace = THREE.SRGBColorSpace;
  doku.anisotropy = 8; // egik bakista uzak zemin bulaniklasmasin
  return doku;
}

// genislik/derinlik: dünya birimi (metre gibi düşünülebilir).
// segment: mobil FPS bütçesi için 160 seçildi (161x161 köşe, ~51k üçgen,
// tek çizim çağrısı). Telefonda FPS düşükse HARITA.md'deki nota bakıp
// bu sayıyı düşürün.
export function araziOlustur({ genislik = 300, derinlik = 300, segment = 160 } = {}) {
  const geometri = new THREE.PlaneGeometry(genislik, derinlik, segment, segment);
  geometri.rotateX(-Math.PI / 2);

  const pozisyon = geometri.attributes.position;
  for (let i = 0; i < pozisyon.count; i++) {
    const x = pozisyon.getX(i);
    const z = pozisyon.getZ(i);
    pozisyon.setY(i, yukseklik(x, z));
  }
  geometri.computeVertexNormals();

  const malzeme = new THREE.MeshStandardMaterial({
    map: araziDokusuUret(),
    roughness: 0.95,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geometri, malzeme);
  mesh.receiveShadow = true;
  mesh.userData.tip = "arazi";
  return mesh;
}
