// tesviyedoku.js — YAPI ZEMİNİ İNCE AYRINTISI (aşama 1.6.8, ikinci tur: gerçekçilik)
//
// Arazi ağı ~1,9 m aralıklıdır; yapı tabanının renk geçişi, düzensiz kenarı, çatlağı, taneciği o ağla gösterilemez.
// Bu dosya oyuncunun çevresindeki 80 m'lik pencere için 10 cm çözünürlüklü bir "hazırlanmış zemin" maskesi üretir
// (tesviye.js'ten) ve arazi malzemesinin ekran kartı programına (shader) iki iş ekler:
//   1) renk: sıkışmış toprağın kendi rengi, nemli/tozlu lekeler, ince tanecik, seyrek küçük çakıl, yalnız bazı
//      yerlerde ince kıvrımlı çatlaklar, yumuşak ayak/toynak izi lekeleri; kenar düz bir çizgi değil, yırtık ve dağınıktır;
//      kazı duvarında açık renkli alt toprak, dolgu şevinde gevşek kesekli toprak
//   2) ışık: aynı ayrıntıların yüzey eğimi (bump), yani çatlak ve çukurcuklar güneşte ince gölge verir
// Poligon eklemez; zemin yüksekliğini değiştirmez. Yalnız yakın (~16-28 m) mesafede çalışır, uzakta kendiliğinden söner.
//
// Maske kanalları (RGBA, 8 bit):  R sıkışma · G alt toprak · B kabartma (0,5 = düz) · A gevşek toprak
//
// Kullanım (ana.js): const tesviyeDokusu = tesviyeDokusuOlustur(); tesviyeDokusu.baglan(arazi);
//                    döngüde: tesviyeDokusu.guncelle(kamera.position);
// tas.araziyeBagla(arazi)'dan SONRA çağrılmalıdır: onun onBeforeCompile'ını zincirler, bozmaz.

import * as THREE from "three";
import { tesviyeler, tesviyeDetay } from "./tesviye.js";

const PENCERE = 80;      // maskenin kapladığı kare kenarı (m)
const COZUNURLUK = 800;  // 10 cm / piksel
const KARO = 16;         // pencere bu adımla kayar
const KAYMA_ESIGI = 12;  // oyuncu pencere ortasından bu kadar uzaklaşınca pencere kayar
const KABARTMA_ARALIGI = 0.1; // B kanalı: 0,5 ± bu değer (m)

const renk = (r, g, b) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
// harita.js'teki RENK_TESVIYE ile aynı aile; alt toprak (löss/kil) daha açık ve sarımsıdır.
const RENK_SIKISMIS = renk(136, 110, 78);
const RENK_ALT_TOPRAK = renk(176, 146, 104);
const RENK_NEMLI = renk(112, 89, 62);

export function tesviyeDokusuOlustur() {
  const veri = new Uint8Array(COZUNURLUK * COZUNURLUK * 4);
  const doku = new THREE.DataTexture(veri, COZUNURLUK, COZUNURLUK, THREE.RGBAFormat);
  doku.magFilter = doku.minFilter = THREE.LinearFilter;
  doku.wrapS = doku.wrapT = THREE.ClampToEdgeWrapping;
  doku.generateMipmaps = false;

  const bas = new THREE.Vector2(1e6, 1e6);   // pencerenin sol-üst köşesi (dünya x, z); başta uzakta = maske boş
  const uniformlar = {
    uTesDoku: { value: doku },
    uTesBas: { value: bas },
    uTesBoyut: { value: PENCERE },
    uTesSikismis: { value: RENK_SIKISMIS },
    uTesAlt: { value: RENK_ALT_TOPRAK },
    uTesNemli: { value: RENK_NEMLI },
  };
  const gecici = { sikisma: 0, altToprak: 0, gevsek: 0, kabartma: 0 };
  let kayitSayisi = -1;

  function doldur() {
    const piksel = PENCERE / COZUNURLUK;
    for (let i = 0; i < veri.length; i += 4) { veri[i] = 0; veri[i + 1] = 0; veri[i + 2] = 128; veri[i + 3] = 0; }
    const sira = (d) => Math.max(0, Math.min(COZUNURLUK - 1, Math.floor(d / piksel)));
    for (const a of tesviyeler()) {
      const erim = a.kapsam + a.pay + a.gecisEtkin + 1;
      const yerelX = a.x - bas.x, yerelZ = a.z - bas.y;
      if (yerelX + erim < 0 || yerelZ + erim < 0 || yerelX - erim > PENCERE || yerelZ - erim > PENCERE) continue;
      for (let j = sira(yerelZ - erim); j <= sira(yerelZ + erim); j++) {
        for (let i = sira(yerelX - erim); i <= sira(yerelX + erim); i++) {
          const x = bas.x + (i + 0.5) * piksel, z = bas.y + (j + 0.5) * piksel;
          tesviyeDetay(x, z, gecici);
          const k = (j * COZUNURLUK + i) * 4;
          veri[k] = Math.round(255 * gecici.sikisma);
          veri[k + 1] = Math.round(255 * gecici.altToprak);
          veri[k + 2] = Math.round(255 * Math.max(0, Math.min(1, 0.5 + gecici.kabartma / (2 * KABARTMA_ARALIGI))));
          veri[k + 3] = Math.round(255 * gecici.gevsek);
        }
      }
    }
    doku.needsUpdate = true;
    kayitSayisi = tesviyeler().length;
  }

  function guncelle(konum) {
    const alanVar = tesviyeler().length > 0;
    if (!alanVar && kayitSayisi <= 0) return;
    const ortaX = bas.x + PENCERE / 2, ortaZ = bas.y + PENCERE / 2;
    const uzak = Math.abs(konum.x - ortaX) > KAYMA_ESIGI || Math.abs(konum.z - ortaZ) > KAYMA_ESIGI;
    if (!uzak && kayitSayisi === tesviyeler().length) return;
    bas.set(Math.round(konum.x / KARO) * KARO - PENCERE / 2, Math.round(konum.z / KARO) * KARO - PENCERE / 2);
    doldur();
  }

  // Arazi malzemesine ekran kartı kodunu ekler (tas.js'in kodunu bozmadan zincirler).
  function baglan(arazi) {
    const malzeme = arazi.material;
    const onceki = malzeme.onBeforeCompile;
    const oncekiAnahtar = malzeme.customProgramCacheKey;
    malzeme.onBeforeCompile = (golgelendirici, olusturucu) => {
      if (onceki) onceki.call(malzeme, golgelendirici, olusturucu);
      Object.assign(golgelendirici.uniforms, uniformlar);
      golgelendirici.vertexShader = "varying vec2 vTesXZ;\n" + golgelendirici.vertexShader.replace(
        "#include <begin_vertex>", "#include <begin_vertex>\nvTesXZ = position.xz;");
      golgelendirici.fragmentShader =
        "varying vec2 vTesXZ;\nuniform sampler2D uTesDoku;\nuniform vec2 uTesBas;\nuniform float uTesBoyut;\n" +
        "uniform vec3 uTesSikismis;\nuniform vec3 uTesAlt;\nuniform vec3 uTesNemli;\n" +
        golgelendirici.fragmentShader
          .replace("#include <common>", "#include <common>\n" + GLSL_YARDIMCI)
          .replace("#include <color_fragment>", "#include <color_fragment>\n" + GLSL_RENK)
          .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + GLSL_EGIM);
    };
    malzeme.customProgramCacheKey = () => (oncekiAnahtar ? oncekiAnahtar.call(malzeme) : "") + "-tesviyedoku";
    malzeme.needsUpdate = true;
  }

  return { baglan, guncelle, uniformlar };
}

// ---- Ekran kartı kodu ----
const GLSL_YARDIMCI = /* glsl */ `
float tesHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float tesGurultu(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(tesHash(i), tesHash(i + vec2(1.0, 0.0)), f.x),
             mix(tesHash(i + vec2(0.0, 1.0)), tesHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float tesKatman(vec2 p) {
  return 0.55 * tesGurultu(p) + 0.30 * tesGurultu(p * 2.07 + 11.3) + 0.15 * tesGurultu(p * 4.31 - 5.7);
}
// Hücresel desen: iki en yakın nokta uzaklığının farkı hücre kenarında sıfıra iner (çatlak çizgisi).
float tesCatlakCizgisi(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(tesHash(i + g), tesHash(i + g + 17.3));
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
  }
  return sqrt(d2) - sqrt(d1);
}
// Çatlak koordinatı: düz çokgen yerine kıvrımlı, düzensiz hatlar için gürültüyle eğriltilir.
vec2 tesCatlakKoordinati(vec2 p) {
  return p * 2.2 + 0.55 * vec2(tesKatman(p * 2.6 + 5.0), tesKatman(p * 2.6 - 13.0));
}
// Yüzey yüksekliği (m): yumuşak dalga + yalnız kuru yerlerde ince çatlak oluğu + gevşek yerde kesek.
float tesYukseklik(vec2 p, float gevsek, float kuru) {
  float catlak = (1.0 - smoothstep(0.0, 0.05, tesCatlakCizgisi(tesCatlakKoordinati(p)))) * kuru;
  float dalga = (tesKatman(p * 3.0) - 0.5) * 0.014 + (tesGurultu(p * 9.0) - 0.5) * 0.004;
  float kesek = (tesGurultu(p * 14.0) - 0.5) * gevsek * 0.02;
  return dalga + kesek - 0.005 * catlak;
}
`;

const GLSL_RENK = /* glsl */ `
float tesGX = 0.0, tesGZ = 0.0, tesGuc = 0.0;
{
  vec2 tesUV = (vTesXZ - uTesBas) / uTesBoyut;
  float tesIcinde = step(0.0, tesUV.x) * step(tesUV.x, 1.0) * step(0.0, tesUV.y) * step(tesUV.y, 1.0);
  float tesMesafe = length(vViewPosition);
  float tesYakin = (1.0 - smoothstep(16.0, 28.0, tesMesafe)) * tesIcinde;
  float tesInce = 1.0 - smoothstep(4.0, 12.0, tesMesafe); // en ince ayrıntı uzakta titremesin
  if (tesYakin > 0.01) {
    vec4 tm = texture2D(uTesDoku, tesUV);
    if (tm.r + tm.g + tm.a > 0.01) {
      vec2 p = vTesXZ;
      // Yırtık kenar: maske değerine iki ölçekte gürültü eklenip eşikten geçirilir.
      float yirtik = tesKatman(p * 1.7 + 3.0) * 0.7 + tesGurultu(p * 9.0) * 0.3;
      float sik = smoothstep(0.32, 0.62, tm.r + (yirtik - 0.5) * 0.55);
      float alt = smoothstep(0.08, 0.5, tm.g + (yirtik - 0.5) * 0.4);
      float gev = smoothstep(0.1, 0.5, tm.a + (yirtik - 0.5) * 0.3);
      // Çatlak yalnız bazı yerlerde (toplam alanın ~%10'u) ve tabanın iç kısmında kurur.
      float kuru = smoothstep(0.64, 0.82, tesKatman(p * 0.33 + 40.0)) * smoothstep(0.7, 1.0, tm.r);

      // Zemin: nemli koyu lekeler ile tozlu açık lekeler arasında gezinen sıkışmış toprak.
      float leke = tesKatman(p * 0.7 + 21.0);
      vec3 toprak = mix(uTesNemli, uTesSikismis, smoothstep(0.3, 0.7, leke));
      toprak *= 0.93 + 0.14 * tesKatman(p * 5.0);
      toprak *= 1.0 + 0.16 * smoothstep(0.6, 0.85, tesKatman(p * 1.3 - 9.0));   // tozlu açık yamalar
      // Ayak/toynak izi lekeleri: büyük, yumuşak, çok hafif koyu.
      toprak *= 1.0 - 0.09 * smoothstep(0.55, 0.8, tesKatman(p * 3.4 + 7.0)) * sik;

      // İnce tanecik (kum): kenarsız, yumuşak; yakında görünür.
      toprak *= 1.0 + tesInce * 0.11 * (tesGurultu(p * 85.0) - 0.5);
      toprak *= 1.0 + tesInce * 0.06 * (tesGurultu(p * 190.0 + 3.0) - 0.5);

      // Seyrek küçük çakıl: her 14 cm'lik hücrede nadiren, rastgele konum ve boyda yuvarlak.
      vec2 g = p / 0.14;
      vec2 ci = floor(g), cf = fract(g);
      float olur = step(0.955, tesHash(ci + 1.3));
      vec2 merkez = vec2(tesHash(ci + 4.1), tesHash(ci + 7.7)) * 0.5 + 0.25;
      float yaricap = 0.07 + 0.13 * tesHash(ci + 2.2);
      vec2 fark = cf - merkez;
      float cakil = olur * (1.0 - smoothstep(yaricap * 0.75, yaricap, length(fark * vec2(1.0, 1.25)))) * sik * (1.0 - smoothstep(8.0, 20.0, tesMesafe));
      vec3 cakilRenk = mix(vec3(0.26, 0.23, 0.19), vec3(0.42, 0.37, 0.31), tesHash(ci + 8.8));
      cakilRenk *= 0.85 + 0.35 * clamp(0.5 + (fark.x + fark.y) / (2.0 * yaricap) * 0.6, 0.0, 1.0);
      toprak = mix(toprak, cakilRenk, cakil);

      // İnce kıvrımlı çatlaklar (yalnız kuru yerlerde, hafif koyu).
      float catlak = 1.0 - smoothstep(0.0, 0.035, tesCatlakCizgisi(tesCatlakKoordinati(p)));
      toprak *= 1.0 - 0.30 * catlak * kuru;

      // Kazı duvarında açık alt toprak: yatay damarlı; dolgu şevinde gevşek kesekli, biraz koyu toprak.
      vec3 altRenk = uTesAlt * (0.88 + 0.24 * tesGurultu(vec2(p.x * 0.9 + p.y * 0.25, p.y * 7.0)));
      toprak = mix(toprak, altRenk, alt * 0.85);
      float kesek = smoothstep(0.45, 0.8, tesGurultu(p * 11.0 + 2.0));
      toprak = mix(toprak, toprak * (0.8 + 0.45 * kesek), gev * 0.8);

      // Kenarda ince toz hâlesi: sıkışmış zeminin hemen dışında, çimin altında açık toz.
      float toz = smoothstep(0.02, 0.2, tm.r) * (1.0 - smoothstep(0.2, 0.5, tm.r));
      toprak = mix(toprak, toprak * 1.12, toz * 0.5);

      float orta = max(sik, max(alt, gev));
      diffuseColor.rgb = mix(diffuseColor.rgb, toprak, orta * tesYakin);

      // Eğim için yükseklik türevleri (sonlu fark).
      float e = 0.03;
      float y0 = tesYukseklik(p, gev, kuru) + (tm.b - 0.5) * 0.2;
      float yx = tesYukseklik(p + vec2(e, 0.0), gev, kuru) + (texture2D(uTesDoku, tesUV + vec2(e / uTesBoyut, 0.0)).b - 0.5) * 0.2;
      float yz = tesYukseklik(p + vec2(0.0, e), gev, kuru) + (texture2D(uTesDoku, tesUV + vec2(0.0, e / uTesBoyut)).b - 0.5) * 0.2;
      tesGX = (yx - y0) / e;
      tesGZ = (yz - y0) / e;
      tesGuc = orta * tesYakin;
    }
  }
}
`;

const GLSL_EGIM = /* glsl */ `
if (tesGuc > 0.0) {
  vec3 tesSapma = (viewMatrix * vec4(-tesGX, 0.0, -tesGZ, 0.0)).xyz * 4.0 * tesGuc;
  normal = normalize(normal + tesSapma);
}
`;
