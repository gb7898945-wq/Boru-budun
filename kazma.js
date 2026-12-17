// kazma.js - toprak kazma. Yalnizca kazilan arazi karesi ince izgarayla degistirilir.
import * as THREE from "three";

const BOY = 300, BOLME = 160, INCE = 20;          // harita.js ile ayni boy ve bolme
const KARE = BOY / BOLME, ADIM = KARE / INCE;     // ADIM yaklasik 9 cm
const YARICAP = 0.7, VURUS = 0.15, EN_DERIN = 1.2;

const karma = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };

// Kesekli toprak dokusu: her tanenin altinda golge, ustunde isik.
function toprakDokusu() {
  const tuval = document.createElement("canvas");
  tuval.width = tuval.height = 256;
  const ctx = tuval.getContext("2d");
  ctx.fillStyle = "#5c4029";
  ctx.fillRect(0, 0, 256, 256);
  const daire = (x, y, r, renk) => { ctx.fillStyle = renk; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
  const tonlar = ["#6e4e33", "#7d5c3e", "#4a321f", "#66482f"];
  for (let n = 0; n < 2600; n++) {
    const x = karma(n, 1) * 256, y = karma(n, 2) * 256, r = 1 + karma(n, 3) ** 3 * 6;
    daire(x + 1, y + 2, r, "#2b1c10");
    daire(x, y, r, tonlar[n % 4]);
    daire(x - r * 0.3, y - r * 0.3, r * 0.4, "rgba(176,140,100,0.35)");
  }
  const doku = new THREE.CanvasTexture(tuval);
  doku.wrapS = doku.wrapT = THREE.RepeatWrapping;
  doku.colorSpace = THREE.SRGBColorSpace;
  doku.anisotropy = 8;
  return doku;
}

export function kazmaOlustur({ arazi, kamera, yukseklik, degisince = () => {} }) {
  const derinlikler = new Map();   // ince kose -> kazilan derinlik (m)
  const kareler = new Map();       // arazi karesi -> ince ag
  const daireler = [];             // cim maskesi icin
  const grup = new THREE.Group();
  const malzeme = new THREE.MeshStandardMaterial({ map: arazi.material.map, roughness: 0.95 });
  // Kazilan yerde cim zemin dokusu yerine toprak dokusu gosterilir.
  const toprakHaritasi = { value: toprakDokusu() };
  malzeme.onBeforeCompile = (golgeleyici) => {
    golgeleyici.uniforms.uToprak = toprakHaritasi;
    golgeleyici.vertexShader = "attribute vec2 aToprak; varying vec2 vToprak; varying vec2 vYer;\n" +
      golgeleyici.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvToprak = aToprak; vYer = position.xz;");
    golgeleyici.fragmentShader = "uniform sampler2D uToprak; varying vec2 vToprak; varying vec2 vYer;\n" +
      golgeleyici.fragmentShader.replace("#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uToprak, vYer * 0.9).rgb * vToprak.y, vToprak.x);");
  };
  malzeme.customProgramCacheKey = () => "kazma-toprak";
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
    const konumlar = [], normaller = [], uvler = [], topraklar = [], indisler = [];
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
        // x: toprak orani (kenari duzensiz), y: derinlikle koyulasma.
        const oran = Math.max(0, Math.min(1, oku(i, j) / 0.05 * (0.6 + 0.8 * karma(i, j))));
        topraklar.push(oran, 1 - 0.45 * oku(i, j) / EN_DERIN);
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
    ag.geometry.setAttribute("aToprak", new THREE.Float32BufferAttribute(topraklar, 2));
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
