// camur.js — ÇAMUR (aşama 1.8.3.4; kar-7: kar örtüsünün altında görünmez, 1.8.4.5a)
// Islak zeminde yalnız "killi" yüzeyler çamurlaşır: çıplak toprak, patikalar, oba çevresindeki çiğnenmiş yer ve yapı tabanları.
// Çayır ve çakıl çamurlaşmaz (kök tutar / su süzülür). Islaklık (islak.js, 0-1) eşiği aşınca çamur belirir, tam ıslakta tam çamur olur.
//
// Üç parça tek bir sayıdan beslenir:
//   yatkınlık (0-1, harita.js `camurYatkinligi`): o noktanın ne kadar killi/çiğnenmiş olduğu; yağmurdan bağımsızdır, köşe niteliği
//     (`camur`) olarak arazi ve uzak parçalara yazılır.
//   çamur oranı = yatkınlık x duzgun(islakBasi, islakSonu, ıslaklık)
//   1) GÖRÜNÜM (bu dosya, `camurBagla`): arazi malzemesinin ekran kartı koduna eklenir. Çamurlu yerler koyulaşır, hafif soğuk-gri kahveye
//      kayar, yer yer kenarı koyu lekeler (kıvrımlı, düzensiz kaplama) oluşturur ve yüzey çok pürüzsüz/ıslak parlak olur (alçak güneşte parıltı).
//   2) YÜRÜME (yuzey.js): çamurda ek yavaşlama (en çok %15, ıslak toprak yavaşlamasının üstüne).
//   3) AYAK İZİ (ayakizi.js): çamurda iz daha koyu, geniş ve kalıcı; çamurdan çıkınca ayakkabıya yapışan çamur çimde bile birkaç adım iz bırakır.
// Islaklık ekran kartında islak.js'in yamasındaki `islakDeger` değişkeninden okunur (ek uniform yok); bu yüzden `camurBagla`,
// `islakKur()` çağrıldıktan sonra kullanılan malzemelere uygulanır ve aynı malzemede islak.js yaması bulunmalıdır (standart malzeme, sis açık).
//
// Kullanım: camurBagla(arazi.material) — ana.js (tas.araziyeBagla ve tesviyeDokusu.baglan'dan SONRA) ve dunya.js (kendi malzemesi için).
// Dikkat: shader içine ASCII dışı karakter (Türkçe harf) yazılmaz, yorumlar bile ASCII olmalıdır.

import { bolgeAgirliklari, yolAgirligi, camurYatkinligi } from "./harita.js";
import { yasamAgirligi } from "./yasam.js";
import { tesviyeAgirligi } from "./tesviye.js";

export const CAMUR_AYAR = {
  islakBasi: 0.4,   // bu ıslaklıkta çamur belirmeye başlar
  islakSonu: 0.95,  // bu ıslaklıkta tam çamur
};

function duzgun(alt, ust, t) {
  const k = Math.min(1, Math.max(0, (t - alt) / (ust - alt)));
  return k * k * (3 - 2 * k);
}

// Yatkınlık ve ıslaklıktan çamur oranı (0-1).
export function camurOrani(yatkinlik, nem) {
  if (nem <= CAMUR_AYAR.islakBasi || yatkinlik <= 0) return 0;
  return yatkinlik * duzgun(CAMUR_AYAR.islakBasi, CAMUR_AYAR.islakSonu, nem);
}

const gecici = {};
// (x,z) noktasındaki çamur oranı (0-1); nem: ıslaklık (islak.seviye()). Kuruda hiç iş yapmaz.
export function camurSeviyesi(x, z, nem) {
  if (nem <= CAMUR_AYAR.islakBasi) return 0;
  const a = bolgeAgirliklari(x, z, gecici);
  return camurOrani(camurYatkinligi(a, yolAgirligi(x, z), yasamAgirligi(x, z), tesviyeAgirligi(x, z)), nem);
}

const f = (sayi) => sayi.toFixed(5);

// Malzemenin ekran kartı koduna çamuru ekler (öncekileri bozmadan zincirler). Geometri `camur` köşe niteliğini taşımalıdır.
export function camurBagla(malzeme) {
  const onceki = malzeme.onBeforeCompile;
  const oncekiAnahtar = malzeme.customProgramCacheKey;
  malzeme.onBeforeCompile = (golgelendirici, olusturucu) => {
    if (onceki) onceki.call(malzeme, golgelendirici, olusturucu);
    golgelendirici.vertexShader = "attribute float camur;\nvarying float vCamur;\nvarying vec2 vCamurXZ;\n" +
      golgelendirici.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvCamur = camur;\nvCamurXZ = position.xz;");
    golgelendirici.fragmentShader = "varying float vCamur;\nvarying vec2 vCamurXZ;\n" +
      golgelendirici.fragmentShader
        .replace("#include <common>", "#include <common>\n" + GLSL_YARDIMCI)
        .replace("#include <alphamap_fragment>", "#include <alphamap_fragment>\n" + GLSL_RENK)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n" + GLSL_PURUZ);
  };
  malzeme.customProgramCacheKey = () => (oncekiAnahtar ? oncekiAnahtar.call(malzeme) : "") + "-camur3";
  malzeme.needsUpdate = true;
}

// ---- Ekran kartı kodu ----
const GLSL_YARDIMCI = /* glsl */ `
float camHash(vec2 p) {
  // Saglam karma (sin kullanmaz): koordinat ONCE sinirlanir, sonra kucuk carpanla karilir.
  // Eski karma (p * 456,21 sonra fract) telefonda 32 bit ondalikta kabalasip yatay serit/cizgi uretiyordu.
  p = mod(p, 289.0);
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float camGurultu(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(camHash(i), camHash(i + vec2(1.0, 0.0)), f.x),
             mix(camHash(i + vec2(0.0, 1.0)), camHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float camKatman(vec2 p) {
  return 0.55 * camGurultu(p) + 0.30 * camGurultu(p * 2.07 + 11.3) + 0.15 * camGurultu(p * 4.31 - 5.7);
}
`;

// alphamap_fragment'tan SONRA: islak.js'in tanimladigi islakDeger (0-1) burada kullanilir.
const GLSL_RENK = /* glsl */ `
float camurM = 0.0;
#ifdef USE_FOG
{
  float cm = vCamur * smoothstep(${f(CAMUR_AYAR.islakBasi)}, ${f(CAMUR_AYAR.islakSonu)}, islakDeger);
  if (cm > 0.003) {
    vec2 cp = vCamurXZ;
    // Kaplama: ince gurultuyle yirtik, yer yer birlesen camur yamalari; cm arttikca yamalar buyuyup birlesir.
    float yama = camKatman(cp * 0.55 + 7.0);
    float kapla = clamp(cm * (0.5 + 1.0 * smoothstep(0.3, 0.7, yama + 0.35 * cm)), 0.0, 1.0);
    // kar-7 (1.8.4.5a): kar ortusu (karortusu.js karKatsayi) camuru kapatir; kar cekilince alttan camur cikar
    #if defined(STANDARD) && !defined(KAR_YOK)
    kapla *= 1.0 - karKatsayi;
    #endif
    float kenar = kapla * (1.0 - kapla) * 4.0;
    float ince = camKatman(cp * 3.1 - 2.0);
    // Camur: ustundeki islak renkten daha koyu, hafif soguk-gri kahve; yama kenarinda koyu halka, icinde yumusak lekeler.
    vec3 camurRenk = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.12)) * vec3(0.66, 0.60, 0.54);
    camurRenk *= 0.88 + 0.24 * ince;
    camurRenk *= 1.0 - 0.2 * kenar;
    diffuseColor.rgb = mix(diffuseColor.rgb, camurRenk, kapla * 0.9);
    camurM = kapla;
  }
}
#endif
`;

// roughnessmap_fragment'tan SONRA: camur cok puruzsuz ve islak parlak.
const GLSL_PURUZ = /* glsl */ `
if (camurM > 0.0) {
  float camPuruz = 0.16 + 0.24 * camKatman(vCamurXZ * 1.7 + 3.0);
  roughnessFactor = mix(roughnessFactor, camPuruz, camurM * 0.85);
}
`;
