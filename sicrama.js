// sicrama.js — YAĞMUR DAMLASI ZEMİNE ÇARPINCA (aşama 1.8.3.2)
// Her çarpma iki şeyden oluşur: (1) yere yatık, genişleyip sönen ince halka; (2) dört küçük sıçrayan damlacık (kısa bir yay çizip düşer).
// Çarpma noktaları oyuncunun çevresinde (13 m) rastgele seçilir; çoğu bakılan yönün önüne düşer (görünmeyen yere iş yapılmaz),
// yakına doğru daha sık. Yükseklik, kazılmış hali de hesaba katan zemin fonksiyonundan okunur (kazma.zemin).
// Şiddet hava.js'ten gelir (yagmur.js ile aynı): şiddet arttıkça saniyedeki çarpma sayısı artar.
// Not: yalnız ARAZİ üstüne düşer; taş, kazık ve yapı üstü sıçrama sonraya bırakıldı. Dikkat: shader içine ASCII dışı karakter yazılmaz.
// Kullanım: const sicrama = sicramaOlustur({ olusturucu, kamera, hava, zemin, renk, isikGucu }); sahne.add(sicrama.mesh);
//           her karede (yagmur.guncelle'den SONRA): sicrama.guncelle(kamera.position, saniye, gecen);

import * as THREE from "three";

export const SICRAMA_AYAR = {
  yaricap: 13, // oyuncunun çevresinde çarpma alanı (m)
  saniyedeEnCok: 260, // şiddet 1 iken saniyede çarpma (masaüstü)
  saniyedeEnCokDokunmatik: 150,
  havuz: 200, // aynı anda yaşayabilecek en çok çarpma
  havuzDokunmatik: 120,
  omur: 0.45, // halkanın ömrü (sn); damlacıklar yere inince erken biter
  alfa: 0.5, // halka ve damlacıkların en çok opaklığı
  enAzPiksel: 1.2, // damlacık şeridinin ekranda en az genişliği (piksel)
  onKoni: 0.7, // çarpmaların bu oranı bakılan yönün önüne düşer
};

const BEYAZ = new THREE.Color(1, 1, 1);

const KOSE_SHADER = /* glsl */ `
uniform float uZaman, uOmur, uPiksel, uAlfa;
attribute float aParca;
attribute vec4 aKonum;
attribute vec2 aRast;
attribute vec2 aEgim;
varying vec2 vUV;
varying float vAlfa;
varying float vTur;
void main() {
  float yas = uZaman - aKonum.w;
  vUV = position.xy;
  vTur = aParca;
  vAlfa = 0.0;
  if (yas < 0.0 || yas > uOmur) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float k = yas / uOmur;
  float uzak = length(aKonum.xyz - cameraPosition);
  float uzakSolma = 1.0 - smoothstep(8.0, 13.0, uzak);
  if (aParca < 0.5) {
    // Halka: yere yatik, hizla acilir sonra yavas
    float acilma = 1.0 - (1.0 - k) * (1.0 - k);
    float yaricap = (0.014 + 0.07 * acilma) * (0.8 + 0.5 * aRast.x) * (1.0 + 0.05 * uzak);
    // Halka zeminin egimine yatirilir (aEgim: x ve z yonunde yukseklik degisimi): egimli yerde toprak icine gomulup kesilmez
    float hx = position.x * yaricap, hz = position.y * yaricap;
    vec3 d = aKonum.xyz + vec3(hx, 0.014 + yaricap * 0.3 + aEgim.x * hx + aEgim.y * hz, hz);
    gl_Position = projectionMatrix * viewMatrix * vec4(d, 1.0);
    float sonme = 1.0 - k;
    vAlfa = uAlfa * 0.55 * sonme * sonme * uzakSolma;
  } else {
    // Damlacik: kisa bir yay (yukari firlar, yercekimiyle iner), kisa ve ince serit
    float a = aRast.x * 6.2832 + aParca * 1.5708 + aRast.y * 2.0;
    float vh = 0.3 + 0.5 * fract(aRast.y * 7.0 + aParca * 0.37);
    float vy = 0.8 + 0.8 * fract(aRast.x * 5.0 + aParca * 0.61);
    vec3 hiz = vec3(cos(a) * vh, vy - 9.8 * yas, sin(a) * vh);
    vec3 p = aKonum.xyz + vec3(cos(a) * vh * yas, vy * yas - 4.9 * yas * yas + 0.012, sin(a) * vh * yas);
    if (p.y < aKonum.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec3 kuyruk = p - hiz * 0.03;
    vec4 vb = viewMatrix * vec4(p, 1.0);
    vec4 vk = viewMatrix * vec4(kuyruk, 1.0);
    vec3 vp = mix(vb.xyz, vk.xyz, position.y);
    vec3 yan = cross(vk.xyz - vb.xyz, vec3(0.0, 0.0, 1.0));
    float yl = length(yan);
    yan = yl > 0.00001 ? yan / yl : vec3(1.0, 0.0, 0.0);
    float derin = max(-vp.z, 0.01);
    float genislik = 0.006;
    float w = max(genislik, derin * uPiksel);
    vp += yan * (w * 0.5 * position.x);
    gl_Position = projectionMatrix * vec4(vp, 1.0);
    float incelik = clamp(genislik / w, 0.3, 1.0);
    vAlfa = uAlfa * 1.1 * (1.0 - k) * incelik * uzakSolma * smoothstep(0.3, 1.0, derin);
  }
}`;

const PARCA_SHADER = /* glsl */ `
uniform vec3 uRenk;
varying vec2 vUV;
varying float vAlfa;
varying float vTur;
void main() {
  float a;
  if (vTur < 0.5) {
    float r = length(vUV);
    a = smoothstep(0.55, 0.78, r) * (1.0 - smoothstep(0.88, 1.0, r));
  } else {
    a = 1.0 - vUV.x * vUV.x;
  }
  a *= vAlfa;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uRenk, a);
  #include <colorspace_fragment>
}`;

export function sicramaOlustur({ olusturucu, kamera, hava, zemin, renk, isikGucu }) {
  const a = SICRAMA_AYAR;
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const havuz = dokunmatik ? a.havuzDokunmatik : a.havuz;
  const enCok = dokunmatik ? a.saniyedeEnCokDokunmatik : a.saniyedeEnCok;

  // Taban geometri: 5 dörtgen (1 halka + 4 damlacık), 20 köşe. Halka köşeleri -1..1 karesi; damlacık köşeleri x -1..1, y 0..1.
  const konum = [], parca = [], indis = [];
  for (let p = 0; p < 5; p++) {
    const k = p === 0 ? [-1, -1, 1, -1, -1, 1, 1, 1] : [-1, 0, 1, 0, -1, 1, 1, 1];
    for (let i = 0; i < 4; i++) { konum.push(k[i * 2], k[i * 2 + 1], 0); parca.push(p); }
    const t = p * 4;
    indis.push(t, t + 1, t + 2, t + 2, t + 1, t + 3);
  }
  const geometri = new THREE.InstancedBufferGeometry();
  geometri.setAttribute("position", new THREE.Float32BufferAttribute(konum, 3));
  geometri.setAttribute("aParca", new THREE.Float32BufferAttribute(parca, 1));
  geometri.setIndex(indis);
  const konumVeri = new Float32Array(havuz * 4);
  const rastVeri = new Float32Array(havuz * 2);
  const egimVeri = new Float32Array(havuz * 2);
  for (let i = 0; i < havuz; i++) konumVeri[i * 4 + 3] = -100; // başlangıçta hepsi ölü
  const konumOzni = new THREE.InstancedBufferAttribute(konumVeri, 4);
  konumOzni.setUsage(THREE.DynamicDrawUsage);
  const rastOzni = new THREE.InstancedBufferAttribute(rastVeri, 2);
  rastOzni.setUsage(THREE.DynamicDrawUsage);
  geometri.setAttribute("aKonum", konumOzni);
  geometri.setAttribute("aRast", rastOzni);
  const egimOzni = new THREE.InstancedBufferAttribute(egimVeri, 2);
  egimOzni.setUsage(THREE.DynamicDrawUsage);
  geometri.setAttribute("aEgim", egimOzni);
  geometri.instanceCount = havuz;

  const u = {
    uZaman: { value: 0 },
    uOmur: { value: a.omur },
    uPiksel: { value: 0.002 },
    uAlfa: { value: a.alfa },
    uRenk: { value: new THREE.Color(0.7, 0.75, 0.8) },
  };
  const malzeme = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: KOSE_SHADER,
    fragmentShader: PARCA_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometri, malzeme);
  mesh.frustumCulled = false; // konumlar shader'da hesaplanır
  mesh.visible = false;
  mesh.renderOrder = 4;

  let sira = 0; // havuzda sıradaki yer (halka tampon)
  let birikim = 0; // kesirli çarpma birikimi
  let tohum = 7771219;
  const rastgele = () => {   // mulberry32
    tohum = (tohum + 0x6d2b79f5) >>> 0;
    let z = tohum;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
  const yon = new THREE.Vector3();
  const boyut = new THREE.Vector2();

  function yeniCarpma(kx, kz, bakis, t) {
    const koni = rastgele() < a.onKoni;
    const aci = koni ? bakis + (rastgele() + rastgele() + rastgele() - 1.5) * 1.1 : rastgele() * Math.PI * 2;
    const r = 0.8 + (a.yaricap - 0.8) * Math.pow(rastgele(), 1.5); // yakına doğru daha sık
    const x = kx + Math.cos(aci) * r, z = kz + Math.sin(aci) * r;
    const i = sira; sira = (sira + 1) % havuz;
    konumVeri[i * 4] = x; konumVeri[i * 4 + 1] = zemin(x, z); konumVeri[i * 4 + 2] = z; konumVeri[i * 4 + 3] = t;
    rastVeri[i * 2] = rastgele(); rastVeri[i * 2 + 1] = rastgele();
    // zemin egimi (halkayi yatirmak icin): 0,12 m'lik farklardan, en cok ~50 derece
    const e = 0.12, sinir = (v) => Math.max(-1.2, Math.min(1.2, v));
    egimVeri[i * 2] = sinir((zemin(x + e, z) - zemin(x - e, z)) / (2 * e));
    egimVeri[i * 2 + 1] = sinir((zemin(x, z + e) - zemin(x, z - e)) / (2 * e));
  }

  function guncelle(oyuncu, t, gecen) {
    const siddet = hava.yagmur();
    // Yağmur dinse bile yaşayan çarpmalar sönene kadar çizilir
    mesh.visible = siddet > 0.005 || t - sonCarpma < a.omur;
    if (!mesh.visible) return;
    const dt = Math.min(gecen, 0.1);
    u.uZaman.value = t;

    if (siddet > 0.005) {
      kamera.getWorldDirection(yon);
      const bakis = Math.atan2(yon.z, yon.x);
      birikim += enCok * siddet * dt;
      let yeni = 0;
      while (birikim >= 1) { birikim -= 1; yeniCarpma(oyuncu.x, oyuncu.z, bakis, t); yeni++; }
      if (yeni > 0) { sonCarpma = t; konumOzni.needsUpdate = true; rastOzni.needsUpdate = true; egimOzni.needsUpdate = true; }
    }

    olusturucu.getDrawingBufferSize(boyut);
    u.uPiksel.value = (2 / (kamera.projectionMatrix.elements[5] * Math.max(1, boyut.y))) * a.enAzPiksel;
    const isik = isikGucu();
    u.uRenk.value.copy(renk).lerp(BEYAZ, 0.2).multiplyScalar(1.1);
    u.uAlfa.value = a.alfa * (0.4 + 0.6 * isik);
  }
  let sonCarpma = -100;

  return { mesh, guncelle };
}
