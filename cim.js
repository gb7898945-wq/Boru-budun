// cim.js — ÇİM (aşama 2/5, ilk parça)
//
// Fikir ve çim yaprağının eğri (daire yayı) modeli, MIT lisanslı
// "GrassSystemThreeJS" (c) 2026 mohamedachrefelouafi projesinden uyarlanmıştır:
// https://github.com/achrefelouafi/GrassSystemThreeJS
// MIT Lisansı: yukarıdaki telif notunun korunması koşuluyla serbestçe kullanılabilir.
//
// Bizim projeye göre değişenler:
//  - three.js 0.160.0 ile uyumlu (orijinal 0.185 içindi).
//  - Toprak/yosun/gui sistemi yok; zemin yüksekliği, arazinin yukseklik(x,z)
//    fonksiyonundan üretilen küçük bir yükseklik dokusundan okunur.
//  - Tüm 300x300 haritaya çim basmak yerine, çim yalnızca kameranın çevresinde
//    durur; kamera yürüdükçe yapraklar "sarılarak" (toroidal) önüne taşınır.
//    Böylece her zaman az sayıda yaprak çizilir (mobil FPS).
//  - Dış resim yok: yükseklik dokusu ve çim rengi tamamen kodla üretilir.
//
// Kullanım (ana.js):
//   import { cimOlustur } from "./cim.js";
//   const cim = cimOlustur({ gunesIsigi: gunes });
//   sahne.add(cim.mesh);
//   // her karede: cim.guncelle(kamera.position, saat.elapsedTime);

import * as THREE from "three";
import { yukseklik } from "./harita.js";

// Basit, tekrarlanabilir rastgele sayı üreticisi (her açılışta aynı çim dağılımı).
function tohumluUretec(tohum) {
  let durum = tohum >>> 0;
  return function () {
    durum = (durum + 0x6d2b79f5) >>> 0;
    let t = durum;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Arazi ağının köşe noktalarıyla aynı aralıkta yükseklik dokusu üretir.
// Yarım-kayan (half float) kullanılır: WebGL2'de doğrusal filtreleme garantili.
function yukseklikDokusuUret(haritaBoyutu, segment) {
  const kenar = segment + 1;
  const veri = new Uint16Array(kenar * kenar);
  const adim = haritaBoyutu / segment;
  const yari = haritaBoyutu / 2;
  for (let j = 0; j < kenar; j++) {
    const z = -yari + j * adim;
    for (let i = 0; i < kenar; i++) {
      const x = -yari + i * adim;
      veri[j * kenar + i] = THREE.DataUtils.toHalfFloat(yukseklik(x, z));
    }
  }
  const doku = new THREE.DataTexture(veri, kenar, kenar, THREE.RedFormat, THREE.HalfFloatType);
  doku.minFilter = THREE.LinearFilter;
  doku.magFilter = THREE.LinearFilter;
  doku.wrapS = doku.wrapT = THREE.ClampToEdgeWrapping;
  doku.generateMipmaps = false;
  doku.unpackAlignment = 2; // satır uzunluğu (161 * 2 bayt) 4'ün katı değil
  doku.needsUpdate = true;
  return doku;
}

/**
 * @param {object} secenekler
 * @param {THREE.DirectionalLight} secenekler.gunesIsigi  güneş (yaprak ışık geçirgenliği için)
 * @param {number} [secenekler.haritaBoyutu=300]  araziOlustur'daki genislik/derinlik ile aynı olmalı
 * @param {number} [secenekler.haritaSegment=160] araziOlustur'daki segment ile aynı olmalı
 * @param {number} [secenekler.yaprakSayisi]      dokunmatik cihazda 72 bin, masaüstünde 200 bin
 * @param {number} [secenekler.alan]              kameranın çevresindeki kare alanın kenarı (dokunmatik 24, masaüstü 28)
 * @param {number} [secenekler.kesit=2]           yaprak dilimi sayısı (kısa yaprakta 2 yeter)
 */
export function cimOlustur({
  gunesIsigi,
  haritaBoyutu = 300,
  haritaSegment = 160,
  yaprakSayisi,
  alan,
  kesit = 2,
} = {}) {
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  // Yapraklar kısaldı: aynı sayı daha küçük alana yayılır, çim daha sık görünür.
  if (alan === undefined) alan = dokunmatik ? 24 : 28;
  const yakinYaprak = yaprakSayisi ?? (dokunmatik ? 72000 : 200000);
  // Uzak halka: seyrek ama genis yapraklar, cimin yakinda bitmis gorunmesini onler.
  const uzakYaprak = Math.round(yakinYaprak * (dokunmatik ? 0.5 : 0.4));
  const uzakAlan = dokunmatik ? 64 : 76;
  const toplamYaprak = yakinYaprak + uzakYaprak;

  // ---- Temel yaprak geometrisi: dikey şerit, x∈[-0.5,0.5], y∈[0,1] ----
  const konumlar = [];
  const normaller = [];
  const indisler = [];
  for (let j = 0; j <= kesit; j++) {
    const t = j / kesit;
    konumlar.push(-0.5, t, 0, 0.5, t, 0);
    normaller.push(0, 0, 1, 0, 0, 1); // gölgelendiricide yeniden hesaplanır
    if (j < kesit) {
      const a = j * 2;
      indisler.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }

  const geometri = new THREE.InstancedBufferGeometry();
  geometri.setAttribute("position", new THREE.Float32BufferAttribute(konumlar, 3));
  geometri.setAttribute("normal", new THREE.Float32BufferAttribute(normaller, 3));
  geometri.setIndex(indisler);

  // ---- Yaprak başına özellikler ----
  const rastgele = tohumluUretec(20261217);
  const iKonum = new Float32Array(toplamYaprak * 2);
  const iYon = new Float32Array(toplamYaprak);
  const iBoy = new Float32Array(toplamYaprak);
  const iEn = new Float32Array(toplamYaprak);
  const iFaz = new Float32Array(toplamYaprak);
  const iEgrilik = new Float32Array(toplamYaprak);
  const iRenk = new Float32Array(toplamYaprak);
  let obekX = 0, obekZ = 0;
  for (let i = 0; i < toplamYaprak; i++) {
    // Yapraklarin cogu 9'lu obekler halinde, kalani serpistirilmis.
    if (i % 14 === 0) {
      obekX = rastgele() * alan;
      obekZ = rastgele() * alan;
    }
    const obekte = i % 14 < 9;
    iKonum[i * 2] = obekte ? obekX + (rastgele() - 0.5) * 0.22 : rastgele() * alan;
    iKonum[i * 2 + 1] = obekte ? obekZ + (rastgele() - 0.5) * 0.22 : rastgele() * alan;
    iYon[i] = rastgele() * Math.PI * 2;
    iBoy[i] = 0.6 + rastgele() * 0.8;
    iEn[i] = 0.8 + rastgele() * 0.5;
    iFaz[i] = rastgele() * Math.PI * 2;
    iEgrilik[i] = 0.6 + rastgele() * 0.8;
    iRenk[i] = rastgele();
  }
  geometri.setAttribute("iKonum", new THREE.InstancedBufferAttribute(iKonum, 2));
  geometri.setAttribute("iYon", new THREE.InstancedBufferAttribute(iYon, 1));
  geometri.setAttribute("iBoy", new THREE.InstancedBufferAttribute(iBoy, 1));
  geometri.setAttribute("iEn", new THREE.InstancedBufferAttribute(iEn, 1));
  geometri.setAttribute("iFaz", new THREE.InstancedBufferAttribute(iFaz, 1));
  geometri.setAttribute("iEgrilik", new THREE.InstancedBufferAttribute(iEgrilik, 1));
  geometri.setAttribute("iRenk", new THREE.InstancedBufferAttribute(iRenk, 1));
  geometri.instanceCount = toplamYaprak;
  geometri.boundingSphere = new THREE.Sphere(new THREE.Vector3(), alan * 4);

  // Ezik haritasi: tum arazi, hucre basina 0.5 m. Ezilen yer mevsim degisene kadar kalir.
  const ezikKenar = haritaBoyutu * 2;
  const ezikVeri = new Uint8Array(ezikKenar * ezikKenar);
  const ezikDokusu = new THREE.DataTexture(ezikVeri, ezikKenar, ezikKenar, THREE.RedFormat, THREE.UnsignedByteType);
  ezikDokusu.minFilter = ezikDokusu.magFilter = THREE.LinearFilter;
  ezikDokusu.unpackAlignment = 1;
  ezikDokusu.needsUpdate = true;

  // ---- Ayarlar (gölgelendiriciye giden değerler) ----
  const uniformlar = {
    uZaman: { value: 0 },
    uEzikHaritasi: { value: ezikDokusu },
    uKameraXZ: { value: new THREE.Vector2() },
    uKameraKonum: { value: new THREE.Vector3() },
    uGunesYonu: { value: new THREE.Vector3(0, 1, 0) },
    uYukseklikHaritasi: { value: yukseklikDokusuUret(haritaBoyutu, haritaSegment) },
    uHaritaBoyutu: { value: haritaBoyutu },
    uHaritaSegment: { value: haritaSegment },
    uAlan: { value: alan },
    uUzakAlan: { value: uzakAlan },
    uYakinSayi: { value: yakinYaprak },
    uSolmaBaslangic: { value: alan * 0.34 }, // bu mesafeden sonra yapraklar küçülmeye başlar
    uSolmaBitis: { value: alan * 0.49 }, // bu mesafede tamamen kaybolur
    // Örtü maskesi: çim her yerde var; yamalar yalnızca boy/sıklık farkı yaratır (çıplak zemin yok)
    uMaskeOlcek: { value: 0.11 },
    uMaskeEsik: { value: 0.36 },
    // Yaprak görünümü (bozkır: kuru, sarımsı-yeşil)
    uBoy: { value: 0.17 }, // metre; yapraklar 0.6x-1.4x ile çarpılır (yaklaşık 10-24 cm, bozkır çimi)
    uEn: { value: 0.016 },
    uEgrilik: { value: 1.0 },
    uRenkTaban: { value: new THREE.Color(0x4c5a27) },
    uRenkUc: { value: new THREE.Color(0xb9b56c) },
    uRenkVaryasyon: { value: 0.25 },
    uGecirgenlik: { value: 0.5 },
    // Rüzgâr
    uRuzgarYonu: { value: new THREE.Vector2(1, 0.35).normalize() },
    uRuzgarGuc: { value: 0.22 },
    uRuzgarHiz: { value: 1.3 },
    uRuzgarOlcek: { value: 0.18 },
    uHamleGuc: { value: 0.75 }, // bozkirda dalga dalga gecen ruzgar hamlesinin yatirma gucu
    uHamleHiz: { value: 3.2 }, // hamlenin ilerleme hizi (m/sn)
  };

  // Tas maskesi: her piksel tasin kenarina uzakligi tutar (0.5 = tam kenar, buyuk = icerde).
  const engelBoyutu = 2048;
  const engelVeri = new Uint8Array(engelBoyutu * engelBoyutu);
  const engelDokusu = new THREE.DataTexture(engelVeri, engelBoyutu, engelBoyutu, THREE.RedFormat);
  engelDokusu.magFilter = engelDokusu.minFilter = THREE.LinearFilter;
  engelDokusu.needsUpdate = true;
  uniformlar.uEngelHaritasi = { value: engelDokusu };

  function engelAyarla(daireler) {
    const pay = 0.25; // kenarin iki yaninda kodlanan mesafe (m)
    const piksel = haritaBoyutu / engelBoyutu;
    const sira = (deger) => Math.max(0, Math.min(engelBoyutu - 1, Math.floor((deger + haritaBoyutu / 2) / piksel)));
    engelVeri.fill(0);
    for (const { x, z, yaricap } of daireler) {
      const erim = yaricap + pay;
      for (let j = sira(z - erim); j <= sira(z + erim); j++) {
        for (let i = sira(x - erim); i <= sira(x + erim); i++) {
          const px = (i + 0.5) * piksel - haritaBoyutu / 2;
          const pz = (j + 0.5) * piksel - haritaBoyutu / 2;
          const uzaklik = Math.hypot(px - x, pz - z) - yaricap;
          const deger = Math.round(255 * Math.max(0, Math.min(1, 0.5 - uzaklik / (2 * pay))));
          const sirasi = j * engelBoyutu + i;
          if (deger > engelVeri[sirasi]) engelVeri[sirasi] = deger;
        }
      }
    }
    engelDokusu.needsUpdate = true;
  }

  const malzeme = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.55,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  malzeme.onBeforeCompile = (golgelendirici) => {
    Object.assign(golgelendirici.uniforms, uniformlar);

    // NOT: Gölgelendirici içi yorumlar ve adlar bilerek ASCII (Turkce karakter yok).
    golgelendirici.vertexShader = golgelendirici.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        attribute vec2  iKonum;
        attribute float iYon;
        attribute float iBoy;
        attribute float iEn;
        attribute float iFaz;
        attribute float iEgrilik;
        attribute float iRenk;

        uniform float uZaman;
        uniform sampler2D uEzikHaritasi;
        uniform sampler2D uEngelHaritasi;
        uniform vec2  uKameraXZ;
        uniform sampler2D uYukseklikHaritasi;
        uniform float uHaritaBoyutu;
        uniform float uHaritaSegment;
        uniform float uAlan;
        uniform float uUzakAlan;
        uniform int uYakinSayi;
        uniform float uSolmaBaslangic;
        uniform float uSolmaBitis;
        uniform float uMaskeOlcek;
        uniform float uMaskeEsik;
        uniform float uBoy;
        uniform float uEn;
        uniform float uEgrilik;
        uniform vec2  uRuzgarYonu;
        uniform float uRuzgarGuc;
        uniform float uRuzgarHiz;
        uniform float uRuzgarOlcek;
        uniform float uHamleGuc;
        uniform float uHamleHiz;

        varying float vT;
        varying float vHamle;
        varying float vRenk;
        varying vec3  vCimDunya;

        vec3 gKonum;
        vec3 gNormal;

        float rastgele2(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float gurultu(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = rastgele2(i);
          float b = rastgele2(i + vec2(1.0, 0.0));
          float c = rastgele2(i + vec2(0.0, 1.0));
          float d = rastgele2(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }
        float katmanliGurultu(vec2 p) {
          return (gurultu(p) * 0.5 + gurultu(p * 2.0) * 0.25 + gurultu(p * 4.0) * 0.125) / 0.875;
        }

        // Arazinin (haritadaki) zemin yuksekligi: yukseklik dokusundan okunur.
        float zeminYuksekligi(vec2 xz) {
          vec2 uv = ((xz + uHaritaBoyutu * 0.5) / uHaritaBoyutu * uHaritaSegment + 0.5)
                    / (uHaritaSegment + 1.0);
          return texture2D(uYukseklikHaritasi, clamp(uv, 0.0, 1.0)).r;
        }

        void yaprakHesapla() {
          float t = position.y;   // 0 taban .. 1 uc
          float yan = position.x; // -0.5 .. 0.5

          // Yaprak, kameranin cevresindeki kare alanda "sarilir" (toroidal).
          bool uzak = gl_InstanceID >= uYakinSayi;
          float kare = uzak ? uUzakAlan : uAlan;
          vec2 goreli = mod(iKonum * (kare / uAlan) - uKameraXZ + kare * 0.5, kare) - kare * 0.5;
          vec2 dunyaXZ = uKameraXZ + goreli;

          // Yakinlik: uzaklastikca kuculup kaybolur; harita disinda cim yok.
          float uzaklik = length(goreli);
          // Her yapragin kaybolma mesafesi farkli: toplu buyume/kuculme dalgasi olusmaz.
          float esik = kare * mix(0.26, 0.49, fract(iFaz * 0.159155));
          float yakinlik = 1.0 - smoothstep(esik - 1.5, esik, uzaklik);
          float haritaIci = 1.0 - smoothstep(uHaritaBoyutu * 0.5 - 4.0, uHaritaBoyutu * 0.5 - 1.0,
                                             max(abs(dunyaXZ.x), abs(dunyaXZ.y)));

          // Orttu maskesi: yamalar halinde buyuyen cim.
          float n = katmanliGurultu(dunyaXZ * uMaskeOlcek + vec2(3.7, 9.1));
          float maske = mix(0.7, 1.0, smoothstep(uMaskeEsik - 0.1, uMaskeEsik + 0.1, n)); // asla 0 olmaz
          // Tasin altinda cim bitmez.
          vec2 engelUv = (dunyaXZ + uHaritaBoyutu * 0.5) / uHaritaBoyutu;
          float engel = texture2D(uEngelHaritasi, engelUv).r;
          float olcek = maske * yakinlik * haritaIci * (1.0 - smoothstep(0.46, 0.54, engel));

          float boy = uBoy * iBoy * olcek;
          float en = uEn * iEn * (1.0 - t) * (0.7 + 0.3 * (1.0 - t)) * olcek;
          // Uzak yapraklar yakinda normal ende, uzaklastikca genisler (boy degismez).
          if (uzak) en *= mix(1.0, 4.0, smoothstep(6.0, 18.0, uzaklik));

          // Dinlenme egriligi: daire yayi (tam ve kararli normal).
          float A = uEgrilik * iEgrilik;
          float yA, zA, Tc, Ts;
          if (abs(A) > 0.001) {
            yA = boy * sin(A * t) / A;
            zA = boy * (1.0 - cos(A * t)) / A;
            Tc = cos(A * t);
            Ts = sin(A * t);
          } else {
            yA = boy * t;
            zA = 0.0;
            Tc = 1.0;
            Ts = 0.0;
          }
          vec3 pYerel = vec3(yan * en, yA, zA);
          vec3 nYerel = vec3(0.0, -Ts, Tc);

          float cy = cos(iYon);
          float sy = sin(iYon);
          vec3 pD = vec3(pYerel.x * cy + pYerel.z * sy, pYerel.y, -pYerel.x * sy + pYerel.z * cy);
          vec3 nD = vec3(nYerel.x * cy + nYerel.z * sy, nYerel.y, -nYerel.x * sy + nYerel.z * cy);

          // Ruzgar: ortak dalga + yaprak basina titreme; uca dogru guclenir.
          float faz = dot(dunyaXZ, uRuzgarYonu) * uRuzgarOlcek + uZaman * uRuzgarHiz + iFaz * 0.3;
          float esinti = sin(faz) * 0.6 + sin(faz * 0.5 + 1.7) * 0.4;
          float titreme = sin(uZaman * 7.0 + iFaz * 3.0) * 0.12;
          // Hamle: ruzgar yonunde ilerleyen, ruzgara dik uzanan genis dalgalar.
          vec2 ruzgarDik = vec2(-uRuzgarYonu.y, uRuzgarYonu.x);
          vec2 hamleP = vec2((dot(dunyaXZ, uRuzgarYonu) - uZaman * uHamleHiz) * 0.11, dot(dunyaXZ, ruzgarDik) * 0.045);
          float hamle = smoothstep(0.38, 0.72, katmanliGurultu(hamleP));
          float yatma = (esinti + titreme) * uRuzgarGuc * (1.0 + hamle) + hamle * uHamleGuc;
          vec2 ruzgarKaymasi = uRuzgarYonu * yatma * (t * t) * boy;
          pD.y *= 1.0 - 0.38 * min(yatma * yatma, 1.0) * t; // yatan yaprak uzamasin
          vHamle = hamle;

          float zemin = zeminYuksekligi(dunyaXZ) - 0.03; // hafif gom: arazi ucgenlerinden tasma olmasin
          gKonum = vec3(dunyaXZ.x + pD.x + ruzgarKaymasi.x,
                        zemin + pD.y,
                        dunyaXZ.y + pD.z + ruzgarKaymasi.y);
          // Ezilme: ayak izine yakin yaprak yere yatar ve disa dogru devrilir.
          vec2 ezikUv = (dunyaXZ + uHaritaBoyutu * 0.5) / uHaritaBoyutu;
          float ezme = texture2D(uEzikHaritasi, ezikUv).r;
          // Devrilme yonu yaprak basina sabit.
          vec2 itme = vec2(cos(iFaz), sin(iFaz));
          gKonum.y = mix(gKonum.y, zemin + 0.04 * t, ezme * 0.9);
          gKonum.xz += itme * ezme * boy * t * 0.8;
          // Tasa degen yapraklar tastan disa dogru egilir.
          if (engel > 0.05) {
            float adim = 0.15 / uHaritaBoyutu;
            vec2 egimYonu = vec2(
              texture2D(uEngelHaritasi, engelUv + vec2(adim, 0.0)).r - texture2D(uEngelHaritasi, engelUv - vec2(adim, 0.0)).r,
              texture2D(uEngelHaritasi, engelUv + vec2(0.0, adim)).r - texture2D(uEngelHaritasi, engelUv - vec2(0.0, adim)).r);
            gKonum.xz -= egimYonu / max(length(egimYonu), 0.001) * min(engel * 2.0, 1.0) * boy * t * t * 0.9;
          }
          gNormal = normalize(nD);
          vT = t;
          vRenk = iRenk;
          vCimDunya = gKonum;
        }
        `
      )
      .replace(
        "#include <beginnormal_vertex>",
        `yaprakHesapla();\n  vec3 objectNormal = gNormal;`
      )
      .replace("#include <begin_vertex>", `vec3 transformed = gKonum;`);

    golgelendirici.fragmentShader = golgelendirici.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform vec3  uRenkTaban;
        uniform vec3  uRenkUc;
        uniform float uRenkVaryasyon;
        uniform float uGecirgenlik;
        uniform vec3  uGunesYonu;
        uniform vec3  uKameraKonum;
        varying float vT;
        varying float vRenk;
        varying float vHamle;
        varying vec3  vCimDunya;
        `
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        vec3 cimRengi = mix(uRenkTaban, uRenkUc, vT);
        cimRengi *= mix(1.0 - uRenkVaryasyon, 1.0 + uRenkVaryasyon, vRenk);
        cimRengi *= mix(0.85, 1.0, smoothstep(0.0, 0.35, vT)); // tabanda hafif golge
        cimRengi *= 1.0 + 0.22 * vHamle * vT; // yatan otlar isigi yakalar
        diffuseColor.rgb = cimRengi;
        `
      )
      .replace(
        "#include <normal_fragment_begin>",
        /* glsl */ `#include <normal_fragment_begin>
        // Arka yuz siyah kalmasin: normali geri cevir ve yukariya dogru yumusat.
        vec3 yukariGorus = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        normal = normalize(mix(normal * faceDirection, yukariGorus, 0.75));
        `
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        vec3 bakis = normalize(uKameraKonum - vCimDunya);
        float arkaIsik = pow(clamp(dot(-bakis, normalize(uGunesYonu)), 0.0, 1.0), 2.0);
        totalEmissiveRadiance += uRenkUc * arkaIsik * uGecirgenlik * vT;
        `
      );
  };
  malzeme.customProgramCacheKey = () => "bozkir-cim-v6";

  const mesh = new THREE.Mesh(geometri, malzeme);
  mesh.frustumCulled = false; // yapraklar gölgelendiricide yerleştiriliyor
  mesh.castShadow = false; // ince yapraklar: performans için gölge geçişinde yok
  mesh.receiveShadow = true;
  mesh.userData.tip = "cim";

  const sonIz = new THREE.Vector2(1e9, 1e9);

  // Ayagin altindaki hucreleri ezik olarak isaretler.
  function izBirak(x, z) {
    const merkezI = Math.floor((x + haritaBoyutu / 2) * 2);
    const merkezJ = Math.floor((z + haritaBoyutu / 2) * 2);
    for (let j = merkezJ - 2; j <= merkezJ + 2; j++) {
      for (let i = merkezI - 2; i <= merkezI + 2; i++) {
        if (i < 0 || j < 0 || i >= ezikKenar || j >= ezikKenar) continue;
        const uzaklik = Math.hypot((i + 0.5) / 2 - haritaBoyutu / 2 - x, (j + 0.5) / 2 - haritaBoyutu / 2 - z);
        const guc = Math.round(255 * (1 - THREE.MathUtils.smoothstep(uzaklik, 0.35, 0.9)));
        const sira = j * ezikKenar + i;
        if (guc > ezikVeri[sira]) {
          ezikVeri[sira] = guc;
          ezikDokusu.needsUpdate = true;
        }
      }
    }
  }

  return {
    mesh,
    // Taslar degisince yeniden cagrilir.
    engelAyarla,
    // Mevsim dongusu icin: butun ezik cimi dogrultur.
    mevsimYenile() {
      ezikVeri.fill(0);
      ezikDokusu.needsUpdate = true;
      sonIz.set(1e9, 1e9);
    },
    guncelle(kameraKonumu, zaman) {
      if (Math.hypot(kameraKonumu.x - sonIz.x, kameraKonumu.z - sonIz.y) > 0.3) {
        sonIz.set(kameraKonumu.x, kameraKonumu.z);
        izBirak(sonIz.x, sonIz.y);
      }
      uniformlar.uZaman.value = zaman;
      uniformlar.uKameraXZ.value.set(kameraKonumu.x, kameraKonumu.z);
      uniformlar.uKameraKonum.value.copy(kameraKonumu);
      if (gunesIsigi) uniformlar.uGunesYonu.value.copy(gunesIsigi.position).normalize();
    },
    // Telefonda FPS düşükse: 0..1 arası oran verip yaprak sayısını azalt.
    yogunlukAyarla(oran) {
      geometri.instanceCount = Math.floor(toplamYaprak * THREE.MathUtils.clamp(oran, 0, 1));
    },
  };
}
