// ates.js — ATEŞ (1.9.2)
// Oyuncunun önüne kurulan taş halkalı, odunlu ocak ateşi. "Ateş" düğmesi (ya da T tuşu): yakında ateş yoksa önüne yeni ateş kurar;
// yakında yanan ateş varsa söndürür; sönmüş/közdeki ateş varsa yeniden yakar. En çok `enCok` ateş (fazlasında en eskisi gider).
// Görünüm (hepsi koddan, dış resim yok):
//   - Alev: yukarı kıvrılan, renk geçişli (beyaz-sarı -> turuncu -> kızıl) HDR noktalar (toplamalı karışım; bloom yakalar), rüzgârla yatar.
//   - Kıvılcım: küçük, parlak, titreşen; rüzgârla savrulur.
//   - Duman: yumuşak gri bulut, yükselip genişler, rüzgârla eğilir; gece ateşle altı turuncu aydınlanır.
//   - Taş halka, çapraz odunlar (yanarken kızaran), köz/kül zemini.
//   - Işık: önceden kurulmuş sabit sayıda nokta ışık (açılışta; ışık sayısı değişince tüm gölgelendiriciler yeniden derlenirdi), titreşen turuncu ışık.
// Yağmur (1.9.5.1): her ateşin kendi odun ıslaklığı var; yağmurda odun ıslanır, alev ve ışık küçülür, kıvılcım söner, duman artar, ateş çabuk tükenir;
//   ıslaklık 1'e varınca ateş söner; yağmur dinince alevin ısısıyla kurur. `atesOlustur({ ..., yagmur })` (0-1) ile beslenir.
// Rüzgâr (1.9.5.2): alev rüzgârla yatar (1.9.2); fırtınada ayrıca alev hamlede çömelip titrer, ışık daha çok titreşir, kıvılcım çok daha uzağa savrulur, rüzgâr ateşi besleyip yanmayı hızlandırır.
// Ömür: tam alev `yanmaSuresi`, sonra alev `sonmeSuresi` içinde köze iner, köz `kozSuresi` içinde söner (taş, odun ve kül kalır).
// Kullanım: const ates = atesOlustur({ zemin, degisince, isikGucu }); sahne.add(ates.mesh);
//           her karede: ates.guncelle(kamera, saniye, gecenSure);  düğme/tuş kendiliğinden bağlanır (ates.yak(kamera) da çağrılabilir).

import * as THREE from "three";
import { YON, hamle, ruzgarCarpani, firtinaSeviye } from "./ruzgar.js";
import { isikHavuzuOlustur } from "./isikhavuzu.js";
import { pikselOrani } from "./piksel.js";

export const ATES_AYAR = {
  enCok: 3,              // aynı anda en çok ateş (dokunmatikte 2)
  onMesafe: 1.7,         // yeni ateş oyuncunun bu kadar önüne kurulur (m)
  yakinMenzil: 2.6,      // düğme: bu mesafedeki ateşe işlem yapar (m)
  aralik: 1.8,           // iki ateş arası en az (m)
  carpma: 0.7,           // yürürken ateşin içinden geçilmez (yarıçap, m)
  yanmaSuresi: 540,      // tam alevle yanma (sn)
  sonmeSuresi: 25,       // alev köze iner (sn)
  kozSuresi: 160,        // köz söner (sn)
  isikGucu: 8,           // nokta ışık şiddeti (tam alev)
  isikMenzil: 18,        // m
  alevBoy: 1.1,          // alev yüksekliği (m)
  // Yağmur (1.9.5.1)
  yagmurEsigi: 0.15,     // bu yağmur şiddetinin altında odun ıslanmaz
  islanmaSuresi: 120,    // tam sağanakta, alevsiz odunun ıslanıp 1'e varma süresi (sn)
  alevDirenci: 0.45,     // tam alev ıslanmayı bu oranda yavaşlatır
  kurumaSuresi: 240,     // yağmur yokken yanan ateşin odunu kuruma süresi (sn, alev gücüne göre 2,5 kata kadar hızlanır)
  alevKaybi: 0.6,        // odun tam ıslakken alev gücü kaybı
  yagmurAlevKaybi: 0.25, // yağmurun doğrudan alev gücü kaybı
  yagmurHizlanma: 1.2,   // sağanakta yanma süresi (1 + bu) kat hızlı ilerler
  yakmaEsigi: 0.85,      // odun ıslaklığı bunun üstündeyse ateş yakılamaz
  // Rüzgâr (1.9.5.2)
  hamleCokme: 0.3,       // fırtınada güçlü hamle alev gücünü bu orana kadar çömeltir
  titreme: 0.12,         // fırtınada alev gücünün ek hızlı titremesi
  isikTitreme: 1.8,      // fırtınada ışık titreşim genliği çarpanı (1 + bu x fırtına x hamle)
  kivilcimRuzgar: 1.6,   // fırtınada kıvılcım savrulması (1 + bu x fırtına x hamle) kat
  ruzgarHizlanma: 0.6,   // fırtınalı hamlede yanma süresi (1 + bu) kata kadar hızlı ilerler
  // Kar (1.9.5.3): ateşin çevresinde kar erir (karortusu.js `karSicakAyarla`)
  eriyikYaricap: 2.6,    // tam ısınmış ateşin eritip açtığı zemin yarıçapı (m)
  isinmaHizi: 0.12,      // zemin ısınma hızı (1/sn; ~25 sn'de neredeyse tam)
  karKapamaHizi: 0.012,  // kar YAĞARKEN açılan zemin yeniden kapanma hızı (1/sn x kar şiddeti; yağış yokken açık kalır)
};

const ALEV_N = 34, KIVILCIM_N = 14, DUMAN_N = 16;
const rastgele = (a, b) => a + Math.random() * (b - a);
const adim = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const pur = (t, s) => 0.78 + 0.14 * Math.sin(t * 13 + s) + 0.08 * Math.sin(t * 29 + s * 2.3) + 0.06 * Math.sin(t * 47.3 + s * 5.1);

export function atesOlustur({ zemin, degisince = () => {}, isikGucu = () => 1, isikHavuzu = null, yagmur = () => 0, kar = () => 0 }) {
  const a = ATES_AYAR;
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const N = dokunmatik ? Math.min(2, a.enCok) : a.enCok;
  const grup = new THREE.Group();
  grup.userData.tip = "ates";
  // Isik (1.9.4): ortak havuzdan kaynak alinir (ana.js verir). Verilmezse ates kendi kucuk havuzunu kurar (eski davranisa yakin, tek basina calisir).
  const ozelHavuz = isikHavuzu ? null : isikHavuzuOlustur({ adet: N });
  const isikH = isikHavuzu || ozelHavuz;
  if (ozelHavuz) grup.add(ozelHavuz.mesh);
  const daireler = [];

  // ---------- Parçacık havuzları (hepsi gölgelendiricide hesaplanır; CPU yalnız merkez ve güç yazar) ----------
  const ortakUniform = {
    uZaman: { value: 0 }, uOlcek: { value: 400 }, uRuzgar: { value: new THREE.Vector2() }, uKRuzgar: { value: new THREE.Vector2() }, uIsik: { value: 1 },
  };
  const ortakVert = `
    attribute vec3 aMerkez; attribute float aTohum; attribute float aGuc;
    uniform float uZaman; uniform float uOlcek; uniform vec2 uRuzgar; uniform vec2 uKRuzgar;
    varying float vYas; varying float vGuc; varying float vTohum;`;

  function havuz(adetBasina, vertGovde, fragGovde, harman, ekstraUniform = {}) {
    const adet = adetBasina * N;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(adet * 3), 3));
    const merkez = new Float32Array(adet * 3), guc = new Float32Array(adet), tohum = new Float32Array(adet);
    for (let i = 0; i < adet; i++) tohum[i] = ((i % adetBasina) + Math.random()) / adetBasina;
    g.setAttribute("aMerkez", new THREE.BufferAttribute(merkez, 3));
    g.setAttribute("aGuc", new THREE.BufferAttribute(guc, 1));
    g.setAttribute("aTohum", new THREE.BufferAttribute(tohum, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { ...ortakUniform, ...ekstraUniform }, transparent: true, depthWrite: false, blending: harman === "max" ? THREE.CustomBlending : harman,
      vertexShader: ortakVert + vertGovde, fragmentShader: fragGovde,
    });
    if (harman === "max") { m.blendEquation = THREE.MaxEquation; m.blendEquationAlpha = THREE.MaxEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneFactor; }
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    p.renderOrder = 3;
    grup.add(p);
    return { g, merkez, guc, adetBasina };
  }

  const alev = havuz(ALEV_N, `
    void main() {
      float hiz = 0.9 + aTohum * 0.8;
      float t = fract(uZaman * hiz * 0.85 + aTohum * 7.13);
      float h = t * ${a.alevBoy.toFixed(2)} * aGuc;
      float aci = aTohum * 6.2831 + uZaman * (1.4 + aTohum);
      float r = 0.17 * (1.0 - t * 0.8) * aGuc * (0.35 + 0.65 * fract(aTohum * 13.7));
      vec3 p = aMerkez + vec3(cos(aci) * r + sin(uZaman * 3.1 + aTohum * 20.0) * 0.05 * t, 0.09 + h, sin(aci) * r);
      p.xz += uRuzgar * t * t * 0.9 * aGuc;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vYas = t; vGuc = aGuc; vTohum = aTohum;
      gl_PointSize = min(220.0, uOlcek * 1.0 * (1.0 - t * 0.65) * aGuc / max(0.2, -mv.z));
      gl_Position = projectionMatrix * mv;
    }`, `
    varying float vYas; varying float vGuc; varying float vTohum;
    void main() {
      vec2 p = (gl_PointCoord - 0.5) * 2.0; p.y = -p.y;
      float d = length(vec2(p.x * (1.15 + 0.9 * vYas), (p.y - 0.15) * 0.75));
      float al = smoothstep(1.0, 0.15, d);
      al *= al;
      vec3 c0 = vec3(2.3, 1.0, 0.3), c1 = vec3(1.6, 0.52, 0.07), c2 = vec3(0.8, 0.1, 0.02);   // alev 'en büyük değer' karışımıyla çizilir: toplamsal karışımda üst üste binen noktalar ACES'te yeşile kaçıyordu
      vec3 renk = mix(mix(c0, c1, smoothstep(0.0, 0.35, vYas)), c2, smoothstep(0.35, 0.85, vYas));
      al *= smoothstep(0.0, 0.16, vYas) * (1.0 - smoothstep(0.55, 1.0, vYas)) * 0.95 * smoothstep(0.0, 0.2, vGuc);
      gl_FragColor = vec4(renk * al, al);
    }`, "max");

  const kivilcim = havuz(KIVILCIM_N, `
    void main() {
      float omur = 1.2 + aTohum * 1.6;
      float t = fract(uZaman / omur + aTohum * 5.3);
      float aci = aTohum * 31.0 + uZaman * (1.0 + aTohum);
      vec3 p = aMerkez + vec3(sin(aci) * 0.28 * t, 0.2 + t * (1.5 + aTohum * 1.5) * aGuc, cos(aci * 1.3) * 0.28 * t);
      p.xz += uKRuzgar * t * t * 3.2;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vYas = t; vGuc = aGuc; vTohum = aTohum;
      gl_PointSize = max(2.0, uOlcek * 0.035 * (1.0 - t * 0.6) / max(0.2, -mv.z)) * step(0.05, aGuc);
      gl_Position = projectionMatrix * mv;
    }`, `
    varying float vYas; varying float vGuc; varying float vTohum;
    void main() {
      vec2 p = (gl_PointCoord - 0.5) * 2.0;
      float al = smoothstep(1.0, 0.0, length(p));
      float parilti = 0.55 + 0.45 * sin(vYas * 40.0 + vTohum * 90.0);
      al *= (1.0 - vYas) * smoothstep(0.0, 0.05, vYas) * parilti * smoothstep(0.3, 0.8, vGuc);
      gl_FragColor = vec4(vec3(4.0, 1.9, 0.5), al);
    }`, THREE.AdditiveBlending);

  const duman = havuz(DUMAN_N, `
    void main() {
      float omur = 4.0 + aTohum * 2.5;
      float t = fract(uZaman / omur + aTohum * 3.7);
      float aci = aTohum * 17.0;
      vec3 p = aMerkez + vec3(sin(aci + t * 2.0) * 0.15 * t, 0.45 + t * 3.2, cos(aci + t * 2.0) * 0.15 * t);
      p.xz += uRuzgar * (0.3 + t * 3.2) * t;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vYas = t; vGuc = aGuc; vTohum = aTohum;
      gl_PointSize = min(300.0, uOlcek * (0.3 + t * 0.7) / max(0.2, -mv.z)) * step(0.02, aGuc);
      gl_Position = projectionMatrix * mv;
    }`, `
    uniform float uIsik;
    varying float vYas; varying float vGuc; varying float vTohum;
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
      al *= al * (1.0 - vYas) * smoothstep(0.0, 0.12, vYas) * 0.16 * vGuc;
      vec3 gri = vec3(0.30, 0.29, 0.28) * (0.18 + 0.82 * uIsik);
      vec3 alt = vec3(1.0, 0.38, 0.09) * 0.55 * (1.0 - smoothstep(0.0, 0.5, vYas));   // ateşin ışığı dumanın altını turuncu boyar
      gl_FragColor = vec4(gri * (0.8 + 0.4 * n) + alt, al);
    }`, THREE.NormalBlending);

  // ---------- Her ateş yuvası: taş halka, odunlar, köz/kül zemini, nokta ışık ----------
  const taslar = [], yuvalar = [];
  const tasGeo = new THREE.IcosahedronGeometry(1, 1);
  const tasMalzeme = new THREE.MeshStandardMaterial({ color: 0x5b5852, roughness: 0.95, flatShading: false });
  const odunGeo = new THREE.CylinderGeometry(0.045, 0.058, 0.78, 7);
  const kulGeo = new THREE.CircleGeometry(0.46, 22);
  kulGeo.rotateX(-Math.PI / 2);
  const yukari = new THREE.Vector3(0, 1, 0), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), qq = new THREE.Quaternion(), mm = new THREE.Matrix4();

  for (let i = 0; i < N; i++) {
    const g = new THREE.Group();
    g.visible = false;
    const tas = new THREE.InstancedMesh(tasGeo, tasMalzeme, 9);
    tas.castShadow = true; tas.receiveShadow = true; tas.frustumCulled = false;
    const odunMalzeme = new THREE.MeshStandardMaterial({ color: 0x2c1b10, roughness: 0.95, emissive: new THREE.Color(0, 0, 0) });
    const oduns = [];
    for (let k = 0; k < 5; k++) {
      const o = new THREE.Mesh(odunGeo, odunMalzeme);
      o.castShadow = true; o.receiveShadow = true;
      g.add(o); oduns.push(o);
    }
    const kulMalzeme = new THREE.MeshBasicMaterial({ color: 0x1a1816, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const kul = new THREE.Mesh(kulGeo, kulMalzeme);
    kul.receiveShadow = false;
    g.add(tas, kul);
    const kaynak = isikH.kaynakEkle();   // 1.9.4: nokta isik havuzdan gelir (gölgesiz; sayi sabit, shader yeniden derlenmez)
    kaynak.menzil = a.isikMenzil;
    grup.add(g);
    yuvalar.push({ g, tas, oduns, odunMalzeme, kul, kulMalzeme, kaynak, kullanimda: false, x: 0, z: 0, y: 0, durum: "yok", yas: 0, guc: 0, koz: 0, islak: 0, sicak: 0, dumanBonus: 0, tohum: Math.random() * 100, sira: 0 });
  }

  let sirayaz = 0;
  function kur(y, x, z) {
    const gy = zemin(x, z);
    Object.assign(y, { kullanimda: true, x, z, y: gy, durum: "yanar", yas: 0, guc: 0, koz: 0, islak: 0, sicak: 0, dumanG: 0, dumanBonus: 0, tohum: Math.random() * 100, sira: ++sirayaz });
    y.g.position.set(x, gy, z);
    y.g.visible = true;
    // Taş halka: 9 taş, eşit olmayan boy ve açı, yere gömülü
    for (let k = 0; k < 9; k++) {
      const aci = (k / 9) * Math.PI * 2 + rastgele(-0.12, 0.12);
      const r = 0.56 + rastgele(-0.05, 0.06);
      const tx = Math.cos(aci) * r, tz = Math.sin(aci) * r;
      const boyut = rastgele(0.11, 0.17);
      const ty = zemin(x + tx, z + tz) - gy + boyut * 0.28;
      qq.setFromEuler(new THREE.Euler(rastgele(0, 3), rastgele(0, 3), rastgele(0, 3)));
      vA.set(boyut * rastgele(0.9, 1.35), boyut * rastgele(0.6, 0.9), boyut * rastgele(0.9, 1.3));
      mm.compose(vB.set(tx, ty, tz), qq, vA);
      y.tas.setMatrixAt(k, mm);
    }
    y.tas.instanceMatrix.needsUpdate = true;
    // Odunlar: dışarıdan merkeze doğru yaslanan 5 kütük (çadır düzeni)
    y.oduns.forEach((o, k) => {
      const aci = (k / 5) * Math.PI * 2 + rastgele(-0.2, 0.2);
      const dis = vA.set(Math.cos(aci) * 0.36, 0.05, Math.sin(aci) * 0.36);
      const ic = vB.set(Math.cos(aci + 0.3) * 0.04, 0.34 + rastgele(-0.03, 0.04), Math.sin(aci + 0.3) * 0.04);
      o.position.copy(dis).add(ic).multiplyScalar(0.5);
      qq.setFromUnitVectors(yukari, vC.copy(ic).sub(dis).normalize());
      o.quaternion.copy(qq);
      o.scale.set(1, rastgele(0.85, 1.05), 1);
    });
    y.kul.position.y = 0.025;
    // Slot kurma: parçacık merkezlerini yaz
    const i = yuvalar.indexOf(y);
    for (const h of [alev, kivilcim, duman]) {
      for (let k = 0; k < h.adetBasina; k++) {
        const o = (i * h.adetBasina + k) * 3;
        h.merkez[o] = x; h.merkez[o + 1] = gy; h.merkez[o + 2] = z;
      }
      h.g.attributes.aMerkez.needsUpdate = true;
    }
    daireleriYenile();
  }

  function daireleriYenile() {
    daireler.length = 0;
    for (const y of yuvalar) if (y.kullanimda) daireler.push({ x: y.x, z: y.z, yaricap: 0.95 });
    degisince();
  }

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

  // ---------- Eylem ----------
  const bakis = new THREE.Vector3();
  function enYakin(konum, menzil) {
    let en = null, enUzak = menzil;
    for (const y of yuvalar) {
      if (!y.kullanimda) continue;
      const u = Math.hypot(y.x - konum.x, y.z - konum.z);
      if (u < enUzak) { enUzak = u; en = y; }
    }
    return en;
  }
  function yak(kamera) {
    const yakin = enYakin(kamera.position, a.yakinMenzil);
    if (yakin) {
      if (yakin.durum === "yanar") { yakin.durum = "soner"; yakin.yas = 0; yakin.dumanBonus = 1; bildir("Ateş söndürüldü."); }
      else if (yakin.islak > a.yakmaEsigi) { bildir("Odun ıslak, yanmıyor."); }   // 1.9.5.1: ıslak odun yanmaz, kuruyunca yakılır
      else { yakin.durum = "yanar"; yakin.yas = 0; yakin.dumanBonus = 0; bildir("Ateş yeniden yakıldı."); }
      return;
    }
    kamera.getWorldDirection(bakis);
    bakis.y = 0;
    if (bakis.lengthSq() < 1e-4) bakis.set(0, 0, -1);
    bakis.normalize();
    const x = Math.round((kamera.position.x + bakis.x * a.onMesafe) * 100) / 100;
    const z = Math.round((kamera.position.z + bakis.z * a.onMesafe) * 100) / 100;
    for (const y of yuvalar) if (y.kullanimda && Math.hypot(y.x - x, y.z - z) < a.aralik) { bildir("Burada zaten bir ateş var."); return; }
    let yuva = yuvalar.find((y) => !y.kullanimda);
    if (!yuva) yuva = yuvalar.reduce((en, y) => (y.sira < en.sira ? y : en), yuvalar[0]);   // en eskisi gider
    kur(yuva, x, z);
    bildir("Ateş yakıldı.");
  }

  function dugmeYap(yazi, sag, alt, boy, tikla) {
    const d = document.createElement("button");
    d.textContent = yazi;
    d.style.cssText = `position:fixed;right:${sag}px;bottom:calc(${alt}px + env(safe-area-inset-bottom,0px));width:${boy}px;height:${boy}px;` +
      "border-radius:50%;border:2px solid #fff8;background:#8a3a12cc;color:#fff;font:600 13px system-ui,sans-serif;" +
      "z-index:12;touch-action:none;user-select:none;padding:0";
    d.addEventListener("pointerdown", (o) => { o.preventDefault(); o.stopPropagation(); if (sonKamera) tikla(sonKamera); });
    d.addEventListener("touchstart", (o) => o.stopPropagation());
    document.body.appendChild(d);
    return d;
  }
  let sonKamera = null;
  dugmeYap("Ateş", 96, 100, 56, (k) => yak(k));
  addEventListener("keydown", (o) => { if (o.code === "KeyT" && !o.repeat && sonKamera) yak(sonKamera); });

  // ---------- Her kare ----------
  const tumHavuzlar = [alev, kivilcim, duman];   // her karede yeni dizi ayrılmasın
  const yaz = (hv, i, deger) => { for (let k = 0; k < hv.adetBasina; k++) hv.guc[i * hv.adetBasina + k] = deger; };
  let ruzgarVek = new THREE.Vector2();
  function guncelle(kamera, simdi, gecen) {
    sonKamera = kamera;
    if (ozelHavuz) ozelHavuz.guncelle(kamera.position, gecen);   // 1.9.4: yalniz kendi havuzunu kuran kullanimda; ana.js ortak havuzu kendisi gunceller
    const dt = Math.min(gecen || 0.016, 0.1);
    ortakUniform.uZaman.value = simdi;
    ortakUniform.uOlcek.value = innerHeight * pikselOrani() * 0.5;
    ortakUniform.uIsik.value = Math.max(0.0, isikGucu());
    // Rüzgâr: yatay eğim (m); hamlede çok, fırtınada daha çok
    const yagmurEtki = adim(a.yagmurEsigi, 0.8, Math.min(1, Math.max(0, yagmur())));   // 1.9.5.1: 0 yok, 1 sağanak
    const h = hamle(kamera.position.x, kamera.position.z, simdi);
    const e = (0.12 + 0.55 * h) * Math.min(2.2, ruzgarCarpani());
    ruzgarVek.set(YON.x * e, YON.y * e);
    ortakUniform.uRuzgar.value.copy(ruzgarVek);
    // 1.9.5.2: fırtınada hamle; kıvılcım rüzgârı daha güçlü, alev çömelir/titrer, yanma hızlanır
    const firtinaH = firtinaSeviye() * h;
    ortakUniform.uKRuzgar.value.copy(ruzgarVek).multiplyScalar(1 + a.kivilcimRuzgar * firtinaH);
    const firtinaS = firtinaSeviye();
    const ruzgarYanma = firtinaS * (0.4 + 0.6 * h);

    let hepsiBos = true;
    yuvalar.forEach((y, i) => {
      if (!y.kullanimda) return;
      hepsiBos = false;
      const uzak = Math.hypot(kamera.position.x - y.x, kamera.position.z - y.z);
      // Yağmur (1.9.5.1): odun ıslanır (alev direnir), yağmur dinince alevin ısısıyla kurur
      if (yagmurEtki > 0) y.islak = Math.min(1, y.islak + dt * yagmurEtki / a.islanmaSuresi * (1 - a.alevDirenci * y.guc));
      else y.islak = Math.max(0, y.islak - dt / a.kurumaSuresi * (y.durum === "yanar" ? 1 + 1.5 * y.guc : 0.4));
      // Zaman çizelgesi (yağmurda yanma ve köz daha çabuk ilerler)
      y.yas += dt * (y.durum === "yanar" ? 1 + a.yagmurHizlanma * yagmurEtki + a.ruzgarHizlanma * ruzgarYanma : y.durum === "koz" ? 1 + 2 * yagmurEtki : 1);
      let alevHedef = 0, kozHedef = 0, dumanHedef = 0;
      if (y.durum === "yanar") {
        const yanis = Math.min(1, y.yas / 6);                       // yanma: 6 sn'de tam alev
        const sonu = y.yas > a.yanmaSuresi ? 1 - Math.min(1, (y.yas - a.yanmaSuresi) / a.sonmeSuresi) : 1;
        alevHedef = yanis * sonu * (1 - a.alevKaybi * adim(0.1, 1, y.islak)) * (1 - a.yagmurAlevKaybi * yagmurEtki)
          * (1 - a.hamleCokme * firtinaH * (0.6 + 0.4 * Math.sin(simdi * 7 + y.tohum)))        // hamlede alev çömelir
          * (1 - a.titreme * firtinaS * (0.5 + 0.5 * Math.sin(simdi * 23 + y.tohum * 3)));     // fırtınada hızlı titreme
        kozHedef = Math.max(0.35 * yanis, 0.35 + 0.65 * alevHedef);
        dumanHedef = 0.45 + 0.4 * alevHedef + 0.6 * adim(0.1, 0.9, y.islak);   // ıslak odun çok tüter
        if (y.islak >= 1) {   // yağmur ateşi söndürdü: alev ~3 sn'de biter, duman patlar
          y.durum = "soner"; y.yas = 0; y.dumanBonus = 1.5;
          if (uzak < 25) bildir("Yağmur ateşi söndürdü.");
        } else if (y.yas > a.yanmaSuresi + a.sonmeSuresi) { y.durum = "koz"; y.yas = 0; }
      } else if (y.durum === "soner") {
        // elle söndürülünce alev ~3 sn'de biter, köz ~20 sn'de, duman kısa patlar
        alevHedef = Math.max(0, 1 - y.yas / 3);
        kozHedef = Math.max(0, 0.5 * (1 - y.yas / 20));
        dumanHedef = y.dumanBonus * Math.max(0, 1 - y.yas / 10);
        if (y.yas > 20) y.durum = "bitti";
      } else if (y.durum === "koz") {
        const k = Math.max(0, 1 - y.yas / a.kozSuresi);
        kozHedef = 0.4 * k; dumanHedef = 0.2 * k;
        if (k <= 0) y.durum = "bitti";
      }
      y.guc += (alevHedef - y.guc) * Math.min(1, dt * 3);
      y.koz += (kozHedef - y.koz) * Math.min(1, dt * 2);
      y.dumanG = (y.dumanG || 0) + (dumanHedef - (y.dumanG || 0)) * Math.min(1, dt * 1.5);
      const goster = uzak < 140 ? 1 : 0;
      // 1.9.5.3: zemin ısınır (ateş yanarken), eriyen yer açık kalır; yalnız kar yağarken yeniden kapanır
      const isiHedef = Math.min(1, y.guc + 0.5 * y.koz);
      if (isiHedef > y.sicak) y.sicak += (isiHedef - y.sicak) * Math.min(1, dt * a.isinmaHizi);
      else y.sicak = Math.max(0, y.sicak - dt * a.karKapamaHizi * Math.min(1, Math.max(0, kar())));

      // Parçacık gücü (kıvılcım yağmurda söner)
      yaz(alev, i, y.guc * goster);
      yaz(kivilcim, i, (y.guc > 0.4 ? y.guc * (1 - 0.85 * yagmurEtki) : 0) * goster);
      yaz(duman, i, y.dumanG * goster);

      // Işık: titreyen turuncu; köz zayıf kırmızı ışık verir
      const pf = Math.max(0.3, 1 + (pur(simdi, y.tohum) - 1) * (1 + a.isikTitreme * firtinaH));   // fırtınalı hamlede ışık daha çok titrer
      y.kaynak.konum.set(y.x + Math.sin(simdi * 5 + y.tohum) * 0.03, y.y + 0.55 + 0.1 * y.guc, y.z + Math.cos(simdi * 4.3 + y.tohum) * 0.03);
      y.kaynak.siddet = a.isikGucu * y.guc * pf + a.isikGucu * 0.14 * y.koz * (0.9 + 0.1 * pf);   // uzaklik sonumu ve secim havuzda (isikhavuzu.js)
      y.kaynak.renk.setRGB(1.0, 0.5 + 0.12 * pf - 0.2 * (1 - y.guc), 0.2 + 0.05 * pf - 0.1 * (1 - y.guc));

      // Odun ve köz görünümü
      const kizar = y.koz * 0.3 + y.guc * 0.04;   // odun yalnız köz ışığıyla içten hafif kızarır
      y.odunMalzeme.emissive.setRGB(kizar * 0.9 * pf, kizar * 0.16 * pf, kizar * 0.02);
      const kul = 0.04, parilti = 0.5 + 0.5 * pur(simdi * 0.7, y.tohum + 3);
      y.kulMalzeme.color.setRGB(kul + y.koz * 0.12 * pf * parilti, kul * 0.9 + y.koz * 0.018 * pf * parilti, kul * 0.8);
      // Sönmüş ateşin odunu kararır
      if (y.durum === "bitti") { y.odunMalzeme.color.setHex(0x1a110b); y.kulMalzeme.color.setRGB(0.05, 0.047, 0.043); }
      else y.odunMalzeme.color.setHex(0x2c1b10);

      // Yürürken ateşin içinden geçilmesin
      const dx = kamera.position.x - y.x, dz = kamera.position.z - y.z, u = Math.hypot(dx, dz);
      if (u < a.carpma) {
        const aci = u > 0.001 ? Math.atan2(dz, dx) : 0;
        kamera.position.x = y.x + Math.cos(aci) * (a.carpma + 0.005);
        kamera.position.z = y.z + Math.sin(aci) * (a.carpma + 0.005);
      }
    });
    if (!hepsiBos) {
      for (let k = 0; k < tumHavuzlar.length; k++) tumHavuzlar[k].g.attributes.aGuc.needsUpdate = true;
    }
  }

  // Onisitma (1.9.4): ilk atesin tas/odun/kul malzemeleri yukleme ekraninda derlensin (ilk kurulusta takilma olmasin).
  function isit(olusturucu, sahne, kam) {
    const y = yuvalar[0], onceki = y.g.visible;
    y.g.visible = true;
    try { olusturucu.compile(sahne, kam); } catch (e) { /* onisitma basarisiz olsa da oyun calisir */ }
    y.g.visible = onceki;
  }

  // 1.9.5.3: kar için sıcak kaynaklar (ana.js her karede karortusu.karSicakAyarla'ya verir); dizi ve nesneler yeniden kullanılır
  const sicakListe = yuvalar.map(() => ({ x: 0, z: 0, yaricap: a.eriyikYaricap, guc: 0 }));
  function sicaklar() {
    yuvalar.forEach((y, i) => {
      const s = sicakListe[i];
      s.x = y.x; s.z = y.z;
      s.guc = y.kullanimda ? adim(0.02, 0.4, y.sicak) : 0;
      s.yaricap = a.eriyikYaricap * (0.35 + 0.65 * y.sicak);
    });
    return sicakListe;
  }

  return { mesh: grup, daireler, yak, guncelle, sicaklar, sayi: () => yuvalar.filter((y) => y.kullanimda).length, yuvalar: () => yuvalar, isit };
}
