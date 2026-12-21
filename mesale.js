// mesale.js — MESALE (1.9.3)
// Elde tasinan ates. "Mesale" dugmesi (ya da R tusu): elde mesale yoksa mesaleyi alip yakar; mesale elde yaniyorsa sondurup birakir.
// Gorunum (hepsi koddan, dis resim yok):
//   - Sap: islenmemis, egri, dugumlu bozkir agaci dali (kabuklu doku, kesilmis dal koku). Bas: yag emdirilmis keçe/yun sargi (lifli,
//     yag lekeli; ust ucu alevden komurlesmis, hafif kizarir), iki deri serit bag (dugumden sarkan uc). Zift/katran varsayilmaz (mesale-2).
//   - Alev: ates.js ile ayni aile (yukari kivrilan, renk gecisli, "en buyuk deger" karisimi), ama kucuk; rüzgarla yatar,
//     yururken / donerken ucun hizina gore arkaya yatar (alev yürüyüsü geriden izler).
//   - Kivilcim (8) ve duman (8): kucuk havuzlar, sonduruldugunda duman bir an artar.
//   - Isik: ortak isik havuzundan (isikhavuzu.js, 1.9.4) oncelikli kaynak; titreyen turuncu, golgesiz; ucun ustunde durur, yurudukce sallanir.
//   - Duruş: kameranin sag-alt onunda; yururken hafif sallanir (adim hizina gore), donerken kamerayi geriden izler (eylemsizlik).
// Kullanim: const mesale = mesaleOlustur({ kamera, isikGucu }); sahne.add(mesale.mesh);
//           her karede: mesale.guncelle(kamera, saniye, gecenSure);  dugme/tus kendiliginden baglanir.
// Hava (1.9.5.4): yagmur ve kar meshalenin keçe basini isitir (yag emdirilmis keçe suyu gec alir): alev kuculur, kivilcim azalir, duman artar,
//           baş kararip parlar; islaklik 1'e varinca mesale soner. Firtinada alev comelir ve titrer, isik titresimi ve kivilcim savrulmasi artar.
//           Yagmur/kar dininca elde yanan mesale kurur. Sondurup yeniden alinan mesale kuru baslar. Ruzgar mesaleyi sondurmez.
// Not: ao.js derinlik gecisinde mesale.mesh gizlenmelidir (kameraya cok yakin, AO'yu bozar): aoOlustur({ gizle }) listesine eklenir.

import * as THREE from "three";
import { YON, hamle, ruzgarCarpani, firtinaSeviye } from "./ruzgar.js";
import { isikHavuzuOlustur } from "./isikhavuzu.js";
import { pikselOrani } from "./piksel.js";

export const MESALE_AYAR = {
  konum: [0.31, -0.47, -0.80],   // kamera uzayinda sapin dibi (sag, asagi, ileri) (m)
  egim: [-0.26, 0.0, 0.15],       // sapin kamera uzayindaki yatisi (rad): ust ucu ileri ve hafif sola
  olcek: 0.85,                   // sap boyu carpani (ekranda cok buyuk durmasin)
  isikYukseklik: 0.9,            // isik ucun bu kadar ustunde (m): basa cok yakin olursa baş yassi turuncu taşar
  isikGucu: 9.0,                 // nokta isik siddeti (tam alev)
  isikMenzil: 14,                // m
  alevBoy: 0.34,                 // alev yuksekligi (m)
  cikisSuresi: 0.45,             // mesale asagidan kalkip yerine gelir (sn)
  sonmeSuresi: 0.7,              // sondurulunce alev sonme suresi (sn)
  dumanSuresi: 3.0,              // sonunce duman patlamasi (sn)
  tepkiHizi: 14,                 // donerken mesalenin kamerayi izleme hizi (buyuk = siki)
  sallanma: 1.0,                 // yururken sallanma carpani (0 = sabit)
  // Hava (1.9.5.4)
  yagmurEsigi: 0.15,             // bu yagmur siddetinin altinda keçe islanmaz
  islanmaSuresi: 80,             // tam saganakta basin islanip 1'e varma suresi (sn; alev direnci uzatir)
  alevDirenci: 0.35,             // tam alev islanmayi bu oranda yavaslatir
  kurumaSuresi: 150,             // yagmur/kar yokken yanan mesalenin kuruma suresi (sn, alev gucune gore 2,5 kata kadar hizlanir)
  alevKaybi: 0.55,               // bas tam islakken alev gucu kaybi
  yagmurAlevKaybi: 0.2,          // yagmurun dogrudan alev gucu kaybi
  karIslatma: 0.35,              // kar yagisi, ayni siddette yagmura gore bu kadar islatir (kar yavas erir)
  karAlevKaybi: 0.12,            // kar yagisinin dogrudan alev gucu kaybi
  hamleCokme: 0.22,              // firtinada guclu hamle alev gucunu bu orana kadar comeltir (ates.js'ten kucuk: alev zaten kucuk)
  titreme: 0.1,                  // firtinada alev gucunun ek hizli titremesi
  isikTitreme: 1.4,              // firtinada isik titresim genligi carpani (1 + bu x firtina x hamle)
  kivilcimRuzgar: 1.4,           // firtinada kivilcim savrulmasi (1 + bu x firtina x hamle) kat
};

const ALEV_N = 22, KIVILCIM_N = 8, DUMAN_N = 8;
const adim = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const pur = (t, s) => 0.78 + 0.14 * Math.sin(t * 13 + s) + 0.08 * Math.sin(t * 29 + s * 2.3) + 0.06 * Math.sin(t * 47.3 + s * 5.1);

// Kucuk Canvas dokusu: yatay/dikey damarli, benekli yuzey
function dokuYap(w, h, taban, damar, benek, damarYonu) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = taban; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h * 0.03; i++) {
    g.fillStyle = `rgba(${damar},${0.05 + Math.random() * 0.18})`;
    if (damarYonu === "dikey") g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.5, 6 + Math.random() * 40);
    else g.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 10, 2 + Math.random() * 6);
  }
  for (let i = 0; i < w * h * 0.012; i++) {
    g.fillStyle = `rgba(${benek},${0.08 + Math.random() * 0.2})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function mesaleOlustur({ kamera, isikGucu = () => 1, isikHavuzu = null, yagmur = () => 0, kar = () => 0 }) {
  const a = MESALE_AYAR;
  const grup = new THREE.Group();        // sahneye eklenen: sap + parcaciklar + isik
  grup.userData.tip = "mesale";
  const tutamak = new THREE.Group();     // kamerayla birlikte hareket eden sap
  tutamak.visible = false;
  tutamak.scale.setScalar(a.olcek);
  grup.add(tutamak);

  // ---------- Sap ve bas (Goktürk bozkiri: islenmemis agac sap, keçe/yun + hayvan yagi basi, deri serit bag) ----------
  const sapDoku = dokuYap(64, 256, "#6a5640", "34,24,14", "24,18,10", "dikey");
  const sapKabartma = dokuYap(64, 256, "#808080", "0,0,0", "255,255,255", "dikey");
  sapKabartma.colorSpace = THREE.NoColorSpace;
  const sapMalzeme = new THREE.MeshStandardMaterial({ map: sapDoku, bumpMap: sapKabartma, bumpScale: 2.4, roughness: 0.95, metalness: 0.0 });
  sapMalzeme.defines = { KAR_YOK: 1 };   // kar orti mesaleyi boyamasin (karortusu.js)
  const sapGeo = new THREE.CylinderGeometry(0.017, 0.024, 0.58, 10, 8);
  {
    // islenmemis dal: belirgin egri, dugumlu, kalinligi duzensiz
    const p = sapGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + 0.29;
      p.setX(i, p.getX(i) * (1 + 0.14 * Math.sin(y * 19) + 0.08 * Math.sin(y * 47) + (Math.abs(y - 0.2) < 0.03 ? 0.25 : 0)) + 0.012 * Math.sin(y * 7));
      p.setZ(i, p.getZ(i) * (1 + 0.12 * Math.cos(y * 15)) + 0.008 * Math.cos(y * 9.5));
    }
    sapGeo.computeVertexNormals();
  }
  const sap = new THREE.Mesh(sapGeo, sapMalzeme);
  sap.position.y = 0.29;
  tutamak.add(sap);
  {
    // kesilmis dal kokunun kisa cikintisi
    const dal = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.05, 6), sapMalzeme);
    dal.position.set(0.016, 0.2, 0.004); dal.rotation.z = -1.1;
    tutamak.add(dal);
  }

  // Keçe/yun sargi + yag: alt kisim acik ten-gri yagli keçe, ust kisim alevden kararmis/komurlesmis
  const kece = (() => {
    const w = 128, h = 128, c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.fillStyle = "#7a6b55"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {        // yun lifleri
      g.strokeStyle = Math.random() < 0.5 ? `rgba(150,135,110,${0.1 + Math.random() * 0.22})` : `rgba(48,38,28,${0.08 + Math.random() * 0.18})`;
      g.lineWidth = 1;
      const x = Math.random() * w, y = Math.random() * h, l = 3 + Math.random() * 9, a2 = Math.random() * Math.PI;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a2) * l, y + Math.sin(a2) * l); g.stroke();
    }
    for (let i = 0; i < 9; i++) {           // yag lekeleri (koyu, parlak)
      g.fillStyle = `rgba(52,36,20,${0.18 + Math.random() * 0.2})`;
      g.beginPath(); g.ellipse(Math.random() * w, 30 + Math.random() * (h - 30), 8 + Math.random() * 18, 5 + Math.random() * 12, Math.random() * 3, 0, 6.3); g.fill();
    }
    const gr = g.createLinearGradient(0, 0, 0, h * 0.62);   // ust (tuvalin ustu = basin ucu) komurlesmis
    gr.addColorStop(0, "rgba(10,7,5,0.95)"); gr.addColorStop(0.55, "rgba(22,15,9,0.7)"); gr.addColorStop(1, "rgba(22,15,9,0)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  })();
  const basKabartma = dokuYap(64, 64, "#707070", "255,255,255", "0,0,0", "yatay");
  basKabartma.colorSpace = THREE.NoColorSpace;
  const basMalzeme = new THREE.MeshStandardMaterial({ map: kece, bumpMap: basKabartma, bumpScale: 3.0, roughness: 0.9, emissive: new THREE.Color(0, 0, 0) });
  basMalzeme.defines = { KAR_YOK: 1 };
  const basGeo = new THREE.CylinderGeometry(0.052, 0.033, 0.19, 16, 6);
  {
    // sarilmis keçe topagi: dolgun, duzensiz kivrimli; ust kenar kabarik/havli
    const p = basGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), x = p.getX(i), z = p.getZ(i), ac = Math.atan2(z, x);
      const ust = Math.max(0, (y + 0.095) / 0.19 - 0.7) / 0.3;
      const n = 1 + 0.13 * Math.sin(y * 60 + ac * 3) + 0.09 * Math.sin(y * 29 + ac * 7) + 0.07 * Math.sin(ac * 5 + y * 40) + ust * (0.12 + 0.08 * Math.sin(ac * 9));
      p.setX(i, x * n); p.setZ(i, z * n);
    }
    basGeo.computeVertexNormals();
  }
  const bas = new THREE.Mesh(basGeo, basMalzeme);
  bas.position.y = 0.60;
  tutamak.add(bas);
  const bagMalzeme = new THREE.MeshStandardMaterial({ color: 0x3b2818, roughness: 0.78, side: THREE.DoubleSide });   // deri serit
  bagMalzeme.defines = { KAR_YOK: 1 };
  for (const [y, r] of [[0.525, 0.042], [0.585, 0.047]]) {
    const serit = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.97, 0.024, 16, 1, true), bagMalzeme);
    serit.position.y = y; serit.rotation.y = y * 40;
    tutamak.add(serit);
  }
  {
    const uc2 = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.07, 0.003), bagMalzeme);   // dugumden sarkan deri ucu
    uc2.position.set(0.045, 0.5, 0.012); uc2.rotation.z = 0.12; uc2.rotation.y = 0.35;
    tutamak.add(uc2);
  }
  const ALEV_TABANI = 0.70;   // sap yerelinde alevin basladigi yukseklik

  // ---------- Parcaciklar (tek merkez; hepsi golgelendiricide) ----------
  const uniform = {
    uZaman: { value: 0 }, uOlcek: { value: 400 }, uRuzgar: { value: new THREE.Vector2() }, uHiz: { value: new THREE.Vector2() },
    uMerkez: { value: new THREE.Vector3() }, uGuc: { value: 0 }, uDuman: { value: 0 }, uIsik: { value: 1 },
    uKRuzgar: { value: new THREE.Vector2() }, uKiv: { value: 1 },   // 1.9.5.4: kivilcim ruzgari (firtinada daha cok savrulur) ve kivilcim gucu (islakta azalir)
  };
  const vertOrtak = `
    attribute float aTohum;
    uniform float uZaman; uniform float uOlcek; uniform vec2 uRuzgar; uniform vec2 uHiz; uniform vec2 uKRuzgar; uniform vec3 uMerkez; uniform float uGuc; uniform float uDuman;
    varying float vYas; varying float vTohum;`;
  function havuz(adet, vert, frag, harman) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(adet * 3), 3));
    const tohum = new Float32Array(adet);
    for (let i = 0; i < adet; i++) tohum[i] = (i + Math.random()) / adet;
    g.setAttribute("aTohum", new THREE.BufferAttribute(tohum, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: uniform, transparent: true, depthWrite: false,
      blending: (harman === "max" || harman === "onc") ? THREE.CustomBlending : harman, vertexShader: vertOrtak + vert, fragmentShader: frag,
    });
    if (harman === "onc") {   // on-carpimli normal karisim: parlak gokte bile renk kanallari karismaz (max karisimi gunduz gokte pembe cikiyordu)
      m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendEquationAlpha = THREE.AddEquation;
      m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    }
    if (harman === "max") { m.blendEquation = THREE.MaxEquation; m.blendEquationAlpha = THREE.MaxEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneFactor; }
    const p = new THREE.Points(g, m);
    p.frustumCulled = false; p.renderOrder = 4; p.visible = false;
    grup.add(p);
    return p;
  }

  const alev = havuz(ALEV_N, `
    void main() {
      float hiz = 1.1 + aTohum * 0.9;
      float t = fract(uZaman * hiz * 0.95 + aTohum * 7.13);
      float h = t * ${a.alevBoy.toFixed(2)} * uGuc;
      float aci = aTohum * 6.2831 + uZaman * (1.6 + aTohum);
      float r = 0.038 * (1.0 - t * 0.8) * uGuc * (0.35 + 0.65 * fract(aTohum * 13.7));
      vec3 p = uMerkez + vec3(cos(aci) * r + sin(uZaman * 3.7 + aTohum * 20.0) * 0.012 * t, 0.02 + h, sin(aci) * r);
      p.xz += (uRuzgar * 0.9 - uHiz * 0.03) * t * t * uGuc;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vYas = t; vTohum = aTohum;
      gl_PointSize = min(260.0, uOlcek * 0.30 * (1.0 - t * 0.65) * uGuc / max(0.15, -mv.z));
      gl_Position = projectionMatrix * mv;
    }`, `
    varying float vYas; varying float vTohum;
    uniform float uGuc;
    void main() {
      vec2 p = (gl_PointCoord - 0.5) * 2.0; p.y = -p.y;
      float d = length(vec2(p.x * (1.15 + 0.9 * vYas), (p.y - 0.15) * 0.75));
      float al = smoothstep(1.0, 0.15, d);
      al *= al;
      vec3 c0 = vec3(2.3, 1.0, 0.3), c1 = vec3(1.6, 0.52, 0.07), c2 = vec3(0.8, 0.1, 0.02);
      vec3 renk = mix(mix(c0, c1, smoothstep(0.0, 0.35, vYas)), c2, smoothstep(0.35, 0.85, vYas));
      al *= smoothstep(0.0, 0.16, vYas) * (1.0 - smoothstep(0.55, 1.0, vYas)) * 0.95 * smoothstep(0.0, 0.2, uGuc);
      gl_FragColor = vec4(renk * al, al);
    }`, "onc");

  const kivilcim = havuz(KIVILCIM_N, `
    void main() {
      float omur = 0.9 + aTohum * 1.2;
      float t = fract(uZaman / omur + aTohum * 5.3);
      float aci = aTohum * 31.0 + uZaman * (1.0 + aTohum);
      vec3 p = uMerkez + vec3(sin(aci) * 0.09 * t, 0.06 + t * (0.5 + aTohum * 0.5) * uGuc, cos(aci * 1.3) * 0.09 * t);
      p.xz += uKRuzgar * t * t * 1.6 - uHiz * 0.05 * t;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vYas = t; vTohum = aTohum;
      gl_PointSize = max(2.0, uOlcek * 0.012 * (1.0 - t * 0.6) / max(0.15, -mv.z)) * step(0.35, uGuc);
      gl_Position = projectionMatrix * mv;
    }`, `
    uniform float uKiv;
    varying float vYas; varying float vTohum;
    void main() {
      vec2 p = (gl_PointCoord - 0.5) * 2.0;
      float al = smoothstep(1.0, 0.0, length(p)) * uKiv;
      float parilti = 0.55 + 0.45 * sin(vYas * 40.0 + vTohum * 90.0);
      al *= (1.0 - vYas) * smoothstep(0.0, 0.05, vYas) * parilti;
      gl_FragColor = vec4(vec3(4.0, 1.9, 0.5), al);
    }`, THREE.AdditiveBlending);

  const duman = havuz(DUMAN_N, `
    void main() {
      float omur = 2.2 + aTohum * 1.6;
      float t = fract(uZaman / omur + aTohum * 3.7);
      float aci = aTohum * 17.0;
      vec3 p = uMerkez + vec3(sin(aci + t * 2.0) * 0.05 * t, 0.12 + t * 1.1, cos(aci + t * 2.0) * 0.05 * t);
      p.xz += uRuzgar * (0.2 + t * 1.6) * t - uHiz * 0.06 * t;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vYas = t; vTohum = aTohum;
      gl_PointSize = min(280.0, uOlcek * (0.07 + t * 0.2) / max(0.2, -mv.z)) * step(0.02, uDuman);
      gl_Position = projectionMatrix * mv;
    }`, `
    uniform float uIsik; uniform float uDuman;
    varying float vYas; varying float vTohum;
    float karma(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float gurultu(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(karma(i), karma(i + vec2(1.0, 0.0)), f.x), mix(karma(i + vec2(0.0, 1.0)), karma(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      vec2 p = (gl_PointCoord - 0.5) * 2.0;
      float n = gurultu(p * 2.2 + vTohum * 23.0) * 0.6 + gurultu(p * 4.7 + 5.0) * 0.4;
      float d = length(p) + (n - 0.5) * 0.9;
      float al = (1.0 - smoothstep(0.1, 1.0, d));
      al *= al * (1.0 - vYas) * smoothstep(0.0, 0.12, vYas) * 0.14 * uDuman;
      vec3 gri = vec3(0.30, 0.29, 0.28) * (0.18 + 0.82 * uIsik);
      vec3 alt = vec3(1.0, 0.38, 0.09) * 0.5 * (1.0 - smoothstep(0.0, 0.5, vYas)) * uDuman;
      gl_FragColor = vec4(gri * (0.8 + 0.4 * n) + alt, al);
    }`, THREE.NormalBlending);

  // ---------- Isik (acilista kurulur; intensity 0 iken de sahnede sayilir, sahne yeniden derlenmez) ----------
  // 1.9.4: isik ortak havuzdan gelir (ana.js verir); mesale oncelikli kaynaktir, havuzda her zaman bir isik alir. Havuz verilmezse
  // mesale kendi tek isiklik havuzunu kurar (tek basina calisir).
  const ozelHavuz = isikHavuzu ? null : isikHavuzuOlustur({ adet: 1 });
  if (ozelHavuz) grup.add(ozelHavuz.mesh);
  const kaynak = (isikHavuzu || ozelHavuz).kaynakEkle(1000);
  kaynak.menzil = a.isikMenzil;

  // ---------- Bildirim ----------
  const bildirim = document.createElement("div");
  bildirim.style.cssText = "position:fixed;left:50%;bottom:calc(150px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:13;" +
    "padding:8px 14px;border-radius:10px;background:rgba(0,0,0,.6);color:#fff;font:14px system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .25s";
  document.body.appendChild(bildirim);
  let bildirimZamani = 0;
  function bildir(m) {
    bildirim.textContent = m; bildirim.style.opacity = "1";
    clearTimeout(bildirimZamani);
    bildirimZamani = setTimeout(() => { bildirim.style.opacity = "0"; }, 2300);
  }

  // ---------- Durum ----------
  let elde = false;          // mesale elde ve yaniyor
  let islak = 0;             // 1.9.5.4: bas islakligi 0-1 (yagmur/kar islatir, ates kurutur)
  let gorunumIslak = -1;     // malzemelere son uygulanan islaklik (yalniz degisince guncellenir)
  let guc = 0;               // alev gucu 0-1 (yumusak)
  let cikis = 0;             // 0 = asagida, 1 = yerinde
  let dumanBonus = 0;        // sondurulunce 1'den 0'a
  let sonduruldu = -1;       // sondurulme zamani (kendi sayac, sn)
  let sayac = 0;
  let faz = 0, hizYumusak = 0;
  let ilkKare = true;
  const tohum = Math.random() * 100;
  const kuy = new THREE.Quaternion();                 // kamerayi geriden izleyen yonelim
  const hedefQ = new THREE.Quaternion();
  const egimQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(a.egim[0], a.egim[1], a.egim[2], "YXZ"));
  const yerelKonum = new THREE.Vector3(), uc = new THREE.Vector3(), oncekiUc = new THREE.Vector3(), ucHizi = new THREE.Vector3(), ham = new THREE.Vector3();
  const oncekiKonum = new THREE.Vector3();
  const ucYerel = new THREE.Vector3(0, ALEV_TABANI, 0);
  const sonUc = new THREE.Vector3();

  function tikla() {
    if (!elde) {
      elde = true; sonduruldu = -1; dumanBonus = 0; cikis = 0; islak = 0;   // yeni alinan mesale kuru baslar
      tutamak.visible = true; ilkKare = true;
      bildir("Meşale yakıldı.");
    } else {
      sondur("Meşale söndürüldü.");
    }
  }
  function sondur(mesaj) {
    elde = false; sonduruldu = sayac; dumanBonus = 1;
    bildir(mesaj);
  }

  function dugmeYap(yazi, sag, alt, boy, f) {
    const d = document.createElement("button");
    d.textContent = yazi;
    d.style.cssText = `position:fixed;right:${sag}px;bottom:calc(${alt}px + env(safe-area-inset-bottom,0px));width:${boy}px;height:${boy}px;` +
      "border-radius:50%;border:2px solid #fff8;background:#8a3a12cc;color:#fff;font:600 12px system-ui,sans-serif;" +
      "z-index:12;touch-action:none;user-select:none;padding:0";
    d.addEventListener("pointerdown", (o) => { o.preventDefault(); o.stopPropagation(); f(); });
    d.addEventListener("touchstart", (o) => o.stopPropagation());
    document.body.appendChild(d);
    return d;
  }
  dugmeYap("Meşale", 96, 166, 56, tikla);
  addEventListener("keydown", (o) => { if (o.code === "KeyR" && !o.repeat) tikla(); });

  // ---------- Her kare ----------
  function guncelle(kam, simdi, gecen) {
    const dt = Math.min(gecen || 0.016, 0.1);
    sayac += dt;
    if (ozelHavuz) ozelHavuz.guncelle(kam.position, dt);   // yalniz kendi havuzunu kuran kullanimda; ana.js ortak havuzu kendisi gunceller
    // 1.9.5.4: yagmur/kar basi islatir (yalniz elde yanarken); ates kurutur; islaklik 1'e varinca mesale soner
    const yagmurEtki = adim(a.yagmurEsigi, 0.8, Math.min(1, Math.max(0, yagmur())));
    const karEtki = adim(a.yagmurEsigi, 0.8, Math.min(1, Math.max(0, kar())));
    if (elde) {
      const nem = yagmurEtki + a.karIslatma * karEtki;
      if (nem > 0) islak = Math.min(1, islak + dt * nem / a.islanmaSuresi * (1 - a.alevDirenci * guc));
      else islak = Math.max(0, islak - dt / a.kurumaSuresi * (1 + 1.5 * guc));
      if (islak >= 1) sondur(yagmurEtki > 0 ? "Yağmur meşaleyi söndürdü." : "Kar meşaleyi söndürdü.");
    }
    const sonuyor = !elde && sonduruldu >= 0;
    if (!elde && !sonuyor && guc <= 0.001 && dumanBonus <= 0.001) {
      if (tutamak.visible || alev.visible) { tutamak.visible = false; alev.visible = kivilcim.visible = duman.visible = false; }
      kaynak.siddet = 0;
      return;
    }

    // Guc: elde yumusakca 1'e; sondurulunca sonmeSuresi icinde 0'a
    if (elde) guc += (1 - guc) * Math.min(1, dt * 6);
    else guc = Math.max(0, guc - dt / a.sonmeSuresi);
    cikis = elde ? Math.min(1, cikis + dt / a.cikisSuresi) : cikis;
    if (sonuyor) {
      dumanBonus = Math.max(0, 1 - (sayac - sonduruldu) / a.dumanSuresi);
      if (guc <= 0 && tutamak.visible && sayac - sonduruldu > a.sonmeSuresi) tutamak.visible = false;   // mesale birakildi
      if (guc <= 0 && dumanBonus <= 0) sonduruldu = -1;                                                  // duman da bitti: tamamen kapat
    }

    // Yururken adim hizi (yatay)
    if (ilkKare) { oncekiKonum.copy(kam.position); kuy.copy(kam.quaternion); }
    const hiz = Math.min(9, Math.hypot(kam.position.x - oncekiKonum.x, kam.position.z - oncekiKonum.z) / Math.max(dt, 1e-3));
    oncekiKonum.copy(kam.position);
    hizYumusak += (hiz - hizYumusak) * Math.min(1, dt * 6);
    faz += dt * hizYumusak * 1.45;

    if (tutamak.visible && (elde || guc > 0)) {
      // Kamerayi geriden izleme (eylemsizlik): donerken mesale hafifce gecikir
      hedefQ.copy(kam.quaternion);
      kuy.slerp(hedefQ, ilkKare ? 1 : 1 - Math.exp(-dt * a.tepkiHizi));
      // Konum: kamera uzayinda sabit + adim sallanmasi (+ yeni alinirken asagidan kalkis)
      const k = Math.min(1, hizYumusak / 5) * a.sallanma;
      const cik = 1 - (1 - cikis) * (1 - cikis);
      yerelKonum.set(
        a.konum[0] + Math.sin(faz) * 0.018 * k + Math.sin(simdi * 1.3 + tohum) * 0.004,
        a.konum[1] + Math.abs(Math.sin(faz)) * 0.026 * k - 0.045 * k + Math.sin(simdi * 1.7 + tohum * 2) * 0.003 - (1 - cik) * 0.55,
        a.konum[2] + Math.sin(faz * 2) * 0.01 * k
      );
      yerelKonum.applyQuaternion(kuy).add(kam.position);
      tutamak.position.copy(yerelKonum);
      tutamak.quaternion.copy(kuy).multiply(egimQ);
      // Yururken sap hafif one-arkaya doner
      tutamak.rotateX(Math.sin(faz) * 0.05 * k);
      tutamak.updateMatrixWorld(true);
      uc.copy(ucYerel).applyMatrix4(tutamak.matrixWorld);
      sonUc.copy(uc);
    } else {
      uc.copy(sonUc);   // birakilmis: duman son konumda kalir
    }

    // Ucun dunya hizi (alev geriden izler); ilk karede sifir
    if (ilkKare) oncekiUc.copy(uc);
    ham.copy(uc).sub(oncekiUc).divideScalar(Math.max(dt, 1e-3));
    if (ham.length() > 6) ham.setLength(6);
    ucHizi.lerp(ham, Math.min(1, dt * 8));
    oncekiUc.copy(uc);
    ilkKare = false;

    // Ruzgar (ates.js ile ayni yontem)
    const h = hamle(kam.position.x, kam.position.z, simdi);
    const firtinaS = firtinaSeviye(), firtinaH = firtinaS * h;
    // 1.9.5.4: hava alev carpani (kuru ve sakin havada tam 1): islak bas, yagmur, kar, firtinada hamle comelmesi ve hizli titreme
    const alevK = (1 - a.alevKaybi * adim(0.1, 1, islak)) * (1 - a.yagmurAlevKaybi * yagmurEtki) * (1 - a.karAlevKaybi * karEtki)
      * (1 - a.hamleCokme * firtinaH * (0.6 + 0.4 * Math.sin(simdi * 7 + tohum)))
      * (1 - a.titreme * firtinaS * (0.5 + 0.5 * Math.sin(simdi * 23 + tohum * 3)));
    const e = (0.12 + 0.55 * h) * Math.min(2.2, ruzgarCarpani());
    uniform.uRuzgar.value.set(YON.x * e * 0.5, YON.y * e * 0.5);   // mesale alevi kucuk: ruzgar etkisi yariya iner
    uniform.uKRuzgar.value.copy(uniform.uRuzgar.value).multiplyScalar(1 + a.kivilcimRuzgar * firtinaH);
    uniform.uHiz.value.set(ucHizi.x, ucHizi.z);
    uniform.uZaman.value = simdi;
    uniform.uOlcek.value = innerHeight * pikselOrani() * 0.5;
    uniform.uIsik.value = Math.max(0, isikGucu());
    uniform.uMerkez.value.copy(uc);
    const gucH = guc * alevK;
    uniform.uGuc.value = gucH;
    uniform.uKiv.value = (1 - 0.85 * yagmurEtki) * (1 - 0.5 * karEtki) * (1 - 0.7 * adim(0.1, 0.9, islak));
    const dumanHedef = (0.22 * guc + 0.9 * dumanBonus + 0.5 * adim(0.1, 0.9, islak) * guc);   // islak keçe cok tuter
    uniform.uDuman.value = dumanHedef;
    alev.visible = gucH > 0.01;
    kivilcim.visible = gucH > 0.35 && uniform.uKiv.value > 0.05;
    duman.visible = dumanHedef > 0.02;

    // Isik: ucun biraz ustunde, titrer
    const pf = Math.max(0.3, 1 + (pur(simdi, tohum) - 1) * (1 + a.isikTitreme * firtinaH));   // firtinali hamlede isik daha cok titrer (sakinde eskisiyle ayni)
    kaynak.konum.set(uc.x, uc.y + a.isikYukseklik, uc.z);
    kaynak.siddet = a.isikGucu * gucH * pf;
    kaynak.renk.setRGB(1.0, 0.5 + 0.12 * pf - 0.2 * (1 - gucH), 0.2 + 0.05 * pf - 0.1 * (1 - gucH));

    // Islak gorunum: keçe kararir ve yagli/islak parlar, sap hafif kararir (yalniz islaklik degisince)
    if (Math.abs(islak - gorunumIslak) > 0.01) {
      gorunumIslak = islak;
      basMalzeme.color.setScalar(1 - 0.38 * islak); basMalzeme.roughness = 0.9 - 0.38 * islak;
      sapMalzeme.color.setScalar(1 - 0.2 * islak); sapMalzeme.roughness = 0.95 - 0.3 * islak;
    }

    // Bas ici korlu: alevle kizarir
    const kz = gucH * (0.5 + 0.25 * pf);
    basMalzeme.emissive.setRGB(kz * 0.05, kz * 0.01, 0);   // yalniz ust (komurlesmis) kisim kizarmis gibi: keçe fazla parlamaz
  }

  // Onisitma (1.9.4): ilk yakista shader derleme ve doku yukleme takilmasi olmasin. ana.js yukleme ekrani kapanmadan ONCE cagirir.
  function isit(olusturucu, sahne, kam) {
    const onceki = [tutamak.visible, alev.visible, kivilcim.visible, duman.visible];
    tutamak.visible = alev.visible = kivilcim.visible = duman.visible = true;
    try {
      for (const t of [sapDoku, sapKabartma, kece, basKabartma]) olusturucu.initTexture(t);
      olusturucu.compile(sahne, kam);
    } catch (e) { /* onisitma basarisiz olsa da oyun calisir */ }
    [tutamak.visible, alev.visible, kivilcim.visible, duman.visible] = onceki;
  }

  return { mesh: grup, guncelle, tikla, elde: () => elde, isikSayisi: () => 1, isit };
}
