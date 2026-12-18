// kazma.js - toprak kazma. Yalnizca kazilan arazi karesi ince izgarayla degistirilir.
import * as THREE from "three";
import { bolgeRengi } from "./harita.js";

const BOY = 300, BOLME = 160, INCE = 20;          // harita.js ile ayni boy ve bolme
const KARE = BOY / BOLME, ADIM = KARE / INCE;     // ADIM yaklasik 9 cm
const YARICAP = 0.7, VURUS = 0.15, EN_DERIN = 4.8;   // en derin 4.8 m (eskiden 1.2 m)

// Kazma katmanlari (asama 1.5.2): derinlige gore gecis sinirlari (m).
// 0 - HUMUS_SINIR: humus + los, HUMUS_SINIR - KIL_SINIR: kirmizi ve gri-yesil kil, KIL_SINIR - EN_DERIN: tasli taban.
// Renk sinirlari golgelendiricide (0.45 / 1.2 / 2.2 / 3.0 m) bu sinirlarla uyumludur.
const HUMUS_SINIR = 1.2, KIL_SINIR = 3.0;

// Katmana gore kazi zorlugu: derinlik arttikca her vurusta eklenen derinlik azalir.
function sertlikCarpani(derinlik) {
  if (derinlik < HUMUS_SINIR) return 1;      // humus: normal hiz
  if (derinlik < KIL_SINIR) return 0.55;     // kil: belirgin yavas
  return 0.25;                               // tasli taban: cok yavas
}

const karma = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };

// Toprak rengi tamamen kodla (golgelendirici) uretilir; resim/Canvas dokusu YOK.
// Gurultu dunya konumunun 3 boyutuyla hesaplanir (x, y, z); bu yuzden dik cukur
// duvarlarinda doku uzamaz, bukulmez.
const TOPRAK_GOLGELENDIRICI = `
float kHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float kGurultu(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(kHash(i), kHash(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(kHash(i + vec3(0.0, 1.0, 0.0)), kHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(kHash(i + vec3(0.0, 0.0, 1.0)), kHash(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(kHash(i + vec3(0.0, 1.0, 1.0)), kHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}
vec3 kSRGB(vec3 c) { return pow(c, vec3(2.2)); }

// yer: dunya konumu, uzaklik: kameraya mesafe, derinlik: kazilan derinlik (m) - katman rengini secer
// Katmanlar (yukaridan asagi): humus (kara) -> los (sari-bej) -> kirmizi kil (kiremit) -> gri-yesil kil -> tasli taban (gri)
// Katman sinirlari duz degil, gurultuyle dalgali; gecisler dar tutulur ki katmanlar net secilsin.
vec3 kToprakRengi(vec3 yer, float uzaklik, float derinlik) {
  float yakin = 1.0 - smoothstep(3.0, 10.0, uzaklik);
  float orta = 1.0 - smoothstep(12.0, 35.0, uzaklik);
  float buyuk = kGurultu(yer * 5.0);
  float kesekDeseni = kGurultu(yer * 14.0);
  float tane = kGurultu(yer * 48.0);
  float kesek = smoothstep(0.30, 0.72, buyuk * 0.6 + mix(0.5, kesekDeseni, orta) * 0.4);

  float d = derinlik + (kGurultu(vec3(yer.x * 1.7, 3.1, yer.z * 1.7)) - 0.5) * 0.35;
  float s1 = smoothstep(0.42, 0.50, d);   // humus -> los
  float s2 = smoothstep(1.17, 1.25, d);   // los -> kirmizi kil
  float s3 = smoothstep(2.17, 2.25, d);   // kirmizi kil -> gri-yesil kil
  float s4 = smoothstep(2.95, 3.03, d);   // gri-yesil kil -> tasli taban
  float leke = smoothstep(0.55, 0.70, kGurultu(yer * 2.5 + vec3(7.0)));

  vec3 koyu = kSRGB(vec3(0.15, 0.10, 0.06));  vec3 acik = kSRGB(vec3(0.30, 0.21, 0.13));  // humus
  koyu = mix(koyu, kSRGB(vec3(0.50, 0.38, 0.20)), s1);  acik = mix(acik, kSRGB(vec3(0.74, 0.60, 0.36)), s1);  // los
  koyu = mix(koyu, kSRGB(vec3(0.47, 0.20, 0.11)), s2);  acik = mix(acik, kSRGB(vec3(0.74, 0.38, 0.20)), s2);  // kirmizi kil
  koyu = mix(koyu, kSRGB(vec3(0.33, 0.37, 0.34)), s3);  acik = mix(acik, kSRGB(vec3(0.56, 0.60, 0.54)), s3);  // gri-yesil kil
  koyu = mix(koyu, kSRGB(vec3(0.24, 0.23, 0.22)), s4);  acik = mix(acik, kSRGB(vec3(0.50, 0.48, 0.45)), s4);  // tasli taban

  // Kirmizi kilde gri-yesil lekeler, gri-yesil kilde pas lekeleri
  acik = mix(acik, kSRGB(vec3(0.60, 0.62, 0.55)), leke * s2 * (1.0 - s3) * 0.6);
  koyu = mix(koyu, kSRGB(vec3(0.45, 0.22, 0.10)), leke * s3 * (1.0 - s4) * 0.7);

  vec3 renk = mix(koyu, acik, kesek);
  renk *= 0.80 + 0.40 * mix(0.5, tane, yakin);
  renk *= 0.75 + 0.25 * mix(0.5, kesekDeseni, orta);
  // Los ve kilde ince yatay seritler (tortul tabaka izi)
  renk *= 1.0 + 0.05 * sin(d * 38.0 + kGurultu(yer * 3.0) * 5.0) * s1 * (1.0 - s4);
  // Tasli tabanda acik renkli kirec parcalari ve cakil
  renk += kSRGB(vec3(0.75, 0.72, 0.62)) * pow(tane, 8.0) * s4 * 0.35;
  float cakil = smoothstep(0.78, 0.82, kGurultu(yer * 9.0));
  renk = mix(renk, kSRGB(vec3(0.62, 0.60, 0.55)), cakil * s4 * 0.8);
  return renk;
}
`;

export function kazmaOlustur({ arazi, kamera, yukseklik, degisince = () => {} }) {
  const derinlikler = new Map();   // ince kose -> kazilan derinlik (m)
  const kareler = new Map();       // arazi karesi -> ince ag
  const daireler = [];             // cim maskesi icin
  const grup = new THREE.Group();
  const malzeme = new THREE.MeshStandardMaterial({ map: arazi.material.map, vertexColors: true, roughness: 0.95 });
  // Kazilan yerde cim zemin dokusu yerine kodla uretilen toprak gosterilir.
  malzeme.onBeforeCompile = (golgeleyici) => {
    // aDerin: kazilan derinlik (m). Ucgen icinde dogrusal degistigi icin dik duvarda da
    // toprak orani her pikselde dogru hesaplanir (cim dokusu duvara uzamaz).
    golgeleyici.vertexShader = "attribute float aDerin; varying float vDerin; varying vec3 vYer;\n" +
      golgeleyici.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvDerin = aDerin; vYer = position;");
    golgeleyici.fragmentShader = "varying float vDerin; varying vec3 vYer;\n" + TOPRAK_GOLGELENDIRICI +
      golgeleyici.fragmentShader.replace("#include <color_fragment>",
        "#include <color_fragment>\n" +
        "if (vDerin > 0.0) {\n" +
        "  float oran = clamp(vDerin / 0.05 * (0.6 + 0.8 * kGurultu(vYer * 40.0)), 0.0, 1.0);\n" +
        "  vec3 toprak = kToprakRengi(vYer, length(vViewPosition), vDerin) * (1.0 - 0.25 * min(1.0, vDerin / 4.0));\n" +
        "  diffuseColor.rgb = mix(diffuseColor.rgb, toprak, oran);\n" +
        "}");
  };
  malzeme.customProgramCacheKey = () => "kazma-toprak-7";
  const kose = arazi.geometry.attributes.position, yon = arazi.geometry.attributes.normal;
  const dizin = arazi.geometry.index;
  const oku = (i, j) => derinlikler.get(j * 4000 + i) || 0;

  // Kazilan derinlige keseklerin girinti cikintisini ekler (kazilmamis yerde sifir).
  const cukur = (i, j) => {
    const derin = oku(i, j);
    if (!derin) return 0;
    const kesek = (karma(Math.floor(i / 3), Math.floor(j / 3)) - 0.5) * 0.09 + (karma(i, j) - 0.5) * 0.05;
    return derin + kesek * Math.min(1, derin / 0.1);
  };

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
    const konumlar = [], normaller = [], uvler = [], derinler = [], renkler = [], indisler = [];
    const renk = new THREE.Color();
    for (let s = 0; s <= INCE; s++) {
      for (let t = 0; t <= INCE; t++) {
        const i = ix * INCE + t, j = iz * INCE + s, u = t / INCE, v = s / INCE;
        const x = -BOY / 2 + i * ADIM, z = -BOY / 2 + j * ADIM, derin = cukur(i, j);
        konumlar.push(x, ara(kose, 1, ix, iz, u, v) - derin, z);
        const ny = ara(yon, 1, ix, iz, u, v);
        const nx = ara(yon, 0, ix, iz, u, v) / ny + (cukur(i + 1, j) - cukur(i - 1, j)) / (2 * ADIM);
        const nz = ara(yon, 2, ix, iz, u, v) / ny + (cukur(i, j + 1) - cukur(i, j - 1)) / (2 * ADIM);
        const boy = Math.hypot(nx, 1, nz);
        normaller.push(nx / boy, 1 / boy, nz / boy);
        uvler.push(i / (BOLME * INCE), 1 - j / (BOLME * INCE));
        derinler.push(oku(i, j));
        bolgeRengi(x, z, renk);   // kazilmamis kisim cevresiyle ayni bolge rengi
        renkler.push(renk.r, renk.g, renk.b);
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
    ag.geometry.setAttribute("aDerin", new THREE.Float32BufferAttribute(derinler, 1));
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
        const mevcut = oku(i, j);
        const artis = VURUS * sertlikCarpani(mevcut) * (1 - uzaklik * uzaklik);
        derinlikler.set(j * 4000 + i, Math.min(EN_DERIN, mevcut + artis));
        // Normal komsu koseden hesaplandigi icin komsu kareler de yenilenir.
        for (const di of [-1, 1]) for (const dj of [-1, 1]) {
          degisen.add(Math.floor((j + dj) / INCE) * BOLME + Math.floor((i + di) / INCE));
        }
      }
    }
    for (const anahtar of degisen) kareKur(anahtar % BOLME, Math.floor(anahtar / BOLME));
    daireler.push({ x, z, yaricap: YARICAP * 0.95 });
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
      if (Math.abs(x) >= BOY / 2 || Math.abs(z) >= BOY / 2) return yukseklik(x, z);
      const gx = (x + BOY / 2) / ADIM, gz = (z + BOY / 2) / ADIM;
      const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j;
      const derin = (oku(i, j) * (1 - u) + oku(i + 1, j) * u) * (1 - v) +
                    (oku(i, j + 1) * (1 - u) + oku(i + 1, j + 1) * u) * v;
      return yukseklik(x, z) - derin;
    },
  };
}
