// kazma.js - toprak kazma. Yalnizca kazilan arazi karesi ince izgarayla degistirilir.
import * as THREE from "three";

const BOY = 300, BOLME = 160, INCE = 12;          // harita.js ile ayni boy ve bolme
const KARE = BOY / BOLME, ADIM = KARE / INCE;     // ADIM yaklasik 16 cm
const YARICAP = 0.7, VURUS = 0.15, EN_DERIN = 1.2;

export function kazmaOlustur({ arazi, kamera, yukseklik, degisince = () => {} }) {
  const derinlikler = new Map();   // ince kose -> kazilan derinlik (m)
  const kareler = new Map();       // arazi karesi -> ince ag
  const daireler = [];             // cim maskesi icin
  const grup = new THREE.Group();
  const malzeme = new THREE.MeshStandardMaterial({ map: arazi.material.map, vertexColors: true, roughness: 0.95 });
  const kose = arazi.geometry.attributes.position, yon = arazi.geometry.attributes.normal;
  const dizin = arazi.geometry.index;
  const oku = (i, j) => derinlikler.get(j * 4000 + i) || 0;

  // Kaba arazi ucgeninin uzerinde deger bulur (cizilen yuzeyle birebir ayni).
  function ara(dizi, bilesen, ix, iz, u, v) {
    const n = BOLME + 1, deger = (x, z) => dizi.array[(z * n + x) * 3 + bilesen];
    const a = deger(ix, iz), b = deger(ix, iz + 1), c = deger(ix + 1, iz + 1), d = deger(ix + 1, iz);
    return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
  }

  function kareKur(ix, iz) {
    const anahtar = iz * BOLME + ix;
    let ag = kareler.get(anahtar);
    if (!ag) {
      // Kaba karenin iki ucgenini gizle.
      for (let k = 0; k < 6; k++) dizin.setX(anahtar * 6 + k, 0);
      dizin.needsUpdate = true;
      ag = new THREE.Mesh(new THREE.BufferGeometry(), malzeme);
      ag.receiveShadow = true;
      kareler.set(anahtar, ag);
      grup.add(ag);
    }
    const konumlar = [], normaller = [], uvler = [], renkler = [], indisler = [];
    for (let s = 0; s <= INCE; s++) {
      for (let t = 0; t <= INCE; t++) {
        const i = ix * INCE + t, j = iz * INCE + s, u = t / INCE, v = s / INCE;
        const x = -BOY / 2 + i * ADIM, z = -BOY / 2 + j * ADIM, derin = oku(i, j);
        konumlar.push(x, ara(kose, 1, ix, iz, u, v) - derin, z);
        const ny = ara(yon, 1, ix, iz, u, v);
        const nx = ara(yon, 0, ix, iz, u, v) / ny + (oku(i + 1, j) - oku(i - 1, j)) / (2 * ADIM);
        const nz = ara(yon, 2, ix, iz, u, v) / ny + (oku(i, j + 1) - oku(i, j - 1)) / (2 * ADIM);
        const boy = Math.hypot(nx, 1, nz);
        normaller.push(nx / boy, 1 / boy, nz / boy);
        uvler.push(i / (BOLME * INCE), 1 - j / (BOLME * INCE));
        // Kazilan yer toprak rengine doner, derinlestikce koyulasir.
        const toprak = Math.min(1, derin / 0.06), koyu = 1 - 0.35 * derin / EN_DERIN;
        renkler.push((1 + 0.5 * toprak) * koyu, (1 - 0.4 * toprak) * koyu, (1 + 0.1 * toprak) * koyu);
        if (s < INCE && t < INCE) {
          const a = s * (INCE + 1) + t, b = a + INCE + 1;
          indisler.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    }
    ag.geometry.dispose();
    ag.geometry = new THREE.BufferGeometry();
    ag.geometry.setAttribute("position", new THREE.Float32BufferAttribute(konumlar, 3));
    ag.geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normaller, 3));
    ag.geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvler, 2));
    ag.geometry.setAttribute("color", new THREE.Float32BufferAttribute(renkler, 3));
    ag.geometry.setIndex(indisler);
  }

  function kaz(x, z) {
    if (Math.hypot(x, z) > 140) return;
    const degisen = new Set();
    const bas = (deger) => Math.ceil((deger - YARICAP + BOY / 2) / ADIM);
    const son = (deger) => Math.floor((deger + YARICAP + BOY / 2) / ADIM);
    for (let j = bas(z); j <= son(z); j++) {
      for (let i = bas(x); i <= son(x); i++) {
        const uzaklik = Math.hypot(-BOY / 2 + i * ADIM - x, -BOY / 2 + j * ADIM - z) / YARICAP;
        if (uzaklik >= 1) continue;
        derinlikler.set(j * 4000 + i, Math.min(EN_DERIN, oku(i, j) + VURUS * (1 - uzaklik * uzaklik)));
        // Normal komsu koseden hesaplandigi icin komsu kareler de yenilenir.
        for (const di of [-1, 1]) for (const dj of [-1, 1]) {
          degisen.add(Math.floor((j + dj) / INCE) * BOLME + Math.floor((i + di) / INCE));
        }
      }
    }
    for (const anahtar of degisen) kareKur(anahtar % BOLME, Math.floor(anahtar / BOLME));
    daireler.push({ x, z, yaricap: YARICAP * 0.8 });
    degisince();
  }

  // Oyuncunun 1.4 m onunu kazar.
  const bakis = new THREE.Vector3();
  function onunuKaz() {
    kamera.getWorldDirection(bakis);
    bakis.y = 0;
    bakis.normalize();
    kaz(kamera.position.x + bakis.x * 1.4, kamera.position.z + bakis.z * 1.4);
  }

  const dugme = document.createElement("button");
  dugme.textContent = "Kaz";
  dugme.style.cssText = "position:fixed;right:16px;bottom:calc(24px + env(safe-area-inset-bottom,0px));width:72px;height:72px;" +
    "border-radius:50%;border:2px solid #fff8;background:#5a3d22cc;color:#fff;font:600 17px system-ui,sans-serif;" +
    "z-index:12;touch-action:none;user-select:none";
  dugme.addEventListener("pointerdown", (olay) => { olay.preventDefault(); olay.stopPropagation(); onunuKaz(); });
  dugme.addEventListener("touchstart", (olay) => olay.stopPropagation());
  document.body.appendChild(dugme);
  addEventListener("keydown", (olay) => { if (olay.code === "KeyE") onunuKaz(); });

  return {
    mesh: grup,
    daireler,
    // Kazilmis hali de hesaba katan zemin yuksekligi.
    zemin(x, z) {
      const gx = (x + BOY / 2) / ADIM, gz = (z + BOY / 2) / ADIM;
      const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j;
      const derin = (oku(i, j) * (1 - u) + oku(i + 1, j) * u) * (1 - v) +
                    (oku(i, j + 1) * (1 - u) + oku(i + 1, j + 1) * u) * v;
      return yukseklik(x, z) - derin;
    },
  };
}
