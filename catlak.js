// catlak.js — ÇATLAK TOPRAK (aşama 1.10.1)
// Kuruyan killi zeminde (çıplak toprak, patika, çiğnenmiş yer, yapı tabanı) çokgen çatlak ağı: toprak levhalara ayrılır, çatlaklar koyu ve derin
// görünür, levha kenarları ışığı yakalar. Hiçbir sayı depolanmaz; her piksel şu iki şeyden hesaplanır:
//   killilik   = çamurla AYNI köşe niteliği (`camur`, harita.js `camurYatkinligi`): çıplak toprak/yol/çiğnenmiş yer yüksek, kuru bozkır az,
//                çayır ve çakıl yok. Kazılmış karede `camur` zaten 0 olduğu için kazılan yerde çatlak kendiliğinden kalkar.
//   kuruluk    = islak.js `islakDeger` (0 kuru, 1 ıslak): 0,30'un altında çatlaklar açılmaya başlar, 0,02'nin altında tam açıktır. Yağmur gelince
//                kil şişer ve çatlaklar kapanır; yağmur dinip toprak kurudukça (~6 dk) çamurun yerini yeniden çatlak alır.
// Görünüm (ekran kartı kodu, harici doku yok): bozulmuş (kıvrımlı) Voronoi levhaları; çatlak genişliği kuruluğa göre değişir ve yer yer farklıdır;
//   çatlağın içi koyu, kenarı hafif koyu (ortam gölgesi), levha rengi kendi içinde ±%7 oynar, kuru kil biraz açık ve sıcak; bazı levhalar (gürültü maskesi) ikinci,
//   daha ince bir çatlak ağıyla küçük parçalara bölünür (8-20 m arasında söner); çatlak içinde pürüzlülük 1'e gider; yüzeyde GERÇEK çukurluk: gerçek metrik kabartma (türev tabanlı, çatlak
//   derinliği 4 cm) normali eğer, alçak güneşte levha kenarları ve çatlaklar çıkar.
// Uzaklık: 18 m'den 45 m'ye yumuşakça söner (45 m ötesinde sıfır iş); kar örtüsü çatlağı kapatır (`karKatsayi`, kar eriyince yeniden görünür).
// Yöntem (camur.js ile aynı kalıp): malzemenin `onBeforeCompile`'ına zincirlenir. Aynı malzemeye `camurBagla` da bağlı olmalıdır (köşe niteliği `camur` ve
// `vCamur`/`vCamurXZ` değişkenlerini o tanımlar; bağlama sırası önemsiz); aynı malzemede islak.js yaması bulunmalıdır (standart malzeme, sis açık).
// Kullanım: catlakBagla(malzeme) — ana.js (camurBagla'dan sonra), dunya.js ve kazma.js (kendi malzemeleri için).
// Sınama: adrese ?catlak=0 eklenirse çatlak hiç eklenmez (A/B karşılaştırma). ?islak=0 ile kuru, ?islak=0.5 ile kapalı görünür.
// Dikkat: shader içine ASCII dışı karakter (Türkçe harf) yazılmaz, yorumlar bile ASCII olmalıdır.

export const CATLAK_AYAR = {
  kuruBasi: 0.02,     // bu ıslaklığın altında çatlak tam açık
  kuruSonu: 0.30,     // bu ıslaklığın üstünde çatlak yok (kil şişti, kapandı)
  killiAlt: 0.15,     // killilik (camur niteliği) bunun altında çatlak yok
  killiUst: 0.70,     // killilik bunun üstünde tam güçte
  solmaBasi: 18,      // bu uzaklıkta (m) çatlak sönmeye başlar
  solmaSonu: 45,      // bu uzaklıkta (m) çatlak yok
  ince: [8, 20],      // ikinci (küçük levhalara bölen) çatlak ağı: bu aralıkta (m) sönerek biter
  hucre: 1.0,         // levha yoğunluğu (hücre / m): ana levha ~1 m
  derinlik: 0.02,     // çatlağın gerçek derinliği (m, yalnız normal eğimi için)
};

const f = (sayi) => sayi.toFixed(5);

export function catlakBagla(malzeme) {
  if (new URLSearchParams(location.search).get("catlak") === "0") return;   // A/B: eski görünüm
  const onceki = malzeme.onBeforeCompile;
  const oncekiAnahtar = malzeme.customProgramCacheKey;
  malzeme.onBeforeCompile = (golgelendirici, olusturucu) => {
    if (onceki) onceki.call(malzeme, golgelendirici, olusturucu);
    golgelendirici.fragmentShader = golgelendirici.fragmentShader
      .replace("#include <common>", "#include <common>\n" + GLSL_YARDIMCI)
      .replace("#include <alphamap_fragment>", "#include <alphamap_fragment>\n" + GLSL_RENK)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n" + GLSL_PURUZ)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + GLSL_NORMAL);
  };
  malzeme.customProgramCacheKey = () => (oncekiAnahtar ? oncekiAnahtar.call(malzeme) : "") + "-catlak2";
  malzeme.needsUpdate = true;
}

// ---- Ekran karti kodu ----
const GLSL_YARDIMCI = /* glsl */ `
float catHash(vec2 p) {
  p = mod(p, 289.0);
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float catGurultu(vec2 p) {
  vec2 i = floor(p), fr = fract(p);
  fr = fr * fr * (3.0 - 2.0 * fr);
  return mix(mix(catHash(i), catHash(i + vec2(1.0, 0.0)), fr.x),
             mix(catHash(i + vec2(0.0, 1.0)), catHash(i + vec2(1.0, 1.0)), fr.x), fr.y);
}
// x: en yakin cekirdege uzaklik, y: kenara yaklasik uzaklik (F2 - F1; kenarda 0), z: levha kimligi (0-1)
vec3 catVoronoi(vec2 p) {
  vec2 n = floor(p), fr = fract(p);
  float d1 = 8.0, d2 = 8.0, kimlik = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = vec2(catHash(n + g), catHash(n + g + 37.7));
      vec2 r = g + 0.1 + 0.8 * o - fr;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; kimlik = catHash(n + g + 11.3); }
      else if (d < d2) { d2 = d; }
    }
  }
  float a1 = sqrt(d1);
  return vec3(a1, sqrt(d2) - a1, kimlik);
}
// Metrik kabartma: dH (m cinsinden yukseklik farki / piksel) normali egir (Mikkelsen)
vec3 catEgim(vec3 yuzeyKonum, vec3 yuzeyNormal, vec2 dH, float yuzYon) {
  vec3 dpx = dFdx(yuzeyKonum), dpy = dFdy(yuzeyKonum);
  vec3 r1 = cross(dpy, yuzeyNormal);
  vec3 r2 = cross(yuzeyNormal, dpx);
  float det = dot(dpx, r1) * yuzYon;
  vec3 egim = sign(det) * (dH.x * r1 + dH.y * r2);
  return normalize(abs(det) * yuzeyNormal - egim);
}
`;

// alphamap_fragment'tan SONRA (islak.js'in islakDeger degiskeni ve camur.js'in vCamur / vCamurXZ degiskenleri burada kullanilir).
const GLSL_RENK = /* glsl */ `
float catM = 0.0;
float catH = 0.0;
#if defined(USE_FOG) && defined(STANDARD)
{
  float catKuru = 1.0 - smoothstep(${f(CATLAK_AYAR.kuruBasi)}, ${f(CATLAK_AYAR.kuruSonu)}, islakDeger);
  float catS = smoothstep(${f(CATLAK_AYAR.killiAlt)}, ${f(CATLAK_AYAR.killiUst)}, vCamur) * catKuru;
  float catUzak = length(vViewPosition);
  catS *= 1.0 - smoothstep(${f(CATLAK_AYAR.solmaBasi)}, ${f(CATLAK_AYAR.solmaSonu)}, catUzak);
  #ifndef KAR_YOK
  catS *= 1.0 - karKatsayi;
  #endif
  if (catS > 0.01) {
    vec2 cxz = vCamurXZ;
    // levha cizgileri duz olmasin: kucuk bozulma
    vec2 cw = vec2(catGurultu(cxz * 0.7 + 3.1), catGurultu(cxz * 0.7 - 8.4)) - 0.5;
    vec2 ct = vec2(catGurultu(cxz * 6.0 + 1.7), catGurultu(cxz * 6.0 - 4.2)) - 0.5; // pürüzlü kenar
    vec2 cp = cxz * ${f(CATLAK_AYAR.hucre)} + cw * 0.9 + ct * 0.14;
    // 1) ana catlaklar: buyuk levhalar (~1 m), genislik kuruluga gore buyur, yer yer daha dar/genis
    vec3 cv = catVoronoi(cp);
    float catAcik = mix(0.006, 0.024, catS) * (0.5 + 1.0 * catGurultu(cp * 0.8 + 5.0));
    float catlak = 1.0 - smoothstep(catAcik * 0.2, catAcik * 1.3, cv.y);
    float catKopuk = smoothstep(0.28, 0.55, catGurultu(cp * 2.3 - 6.0)); // yer yer kesilir
    float catYer = smoothstep(0.30, 0.62, catGurultu(cxz * 0.16 + 21.0)); // yalnız bazı alanlarda belirgin
    catlak *= catKopuk;
    float rim = smoothstep(catAcik, catAcik * 4.5, cv.y);
    float catSg = smoothstep(0.03, 0.35, catS);
    // 2) ikinci catlaklar: yalniz bazi levhalar (gurultu maskesi) daha kucuk parcalara boluenur; uzakta sonuyor
    float catIkinci = (1.0 - smoothstep(${f(CATLAK_AYAR.ince[0])}, ${f(CATLAK_AYAR.ince[1])}, catUzak)) * smoothstep(0.3, 0.6, catS);
    float catlak2 = 0.0, rim2 = 1.0;
    if (catIkinci > 0.01) {
      float mask = smoothstep(0.42, 0.68, catGurultu(cp * 0.45 + 9.0));
      if (mask > 0.01) {
        vec3 cv2 = catVoronoi(cp * 2.6 + 19.0);
        float acik2 = mix(0.004, 0.013, catS) * (0.6 + 0.8 * catGurultu(cp * 2.0 + 1.0));
        catlak2 = (1.0 - smoothstep(acik2 * 0.6, acik2, cv2.y)) * catIkinci * mask;
        rim2 = mix(1.0, smoothstep(acik2, acik2 * 4.0, cv2.y), catIkinci * mask);
      }
    }
    // renk: levha tonu (ince), levha icinde lekeli kuru kil, kenar koyu, catlak ici cok koyu
    vec3 catRenk = diffuseColor.rgb * (0.975 + 0.05 * cv.z) * (0.94 + 0.12 * catGurultu(cxz * 7.0 + 2.0));
    catRenk = mix(catRenk, catRenk * vec3(1.10, 1.05, 0.95), 0.5 * catS);
    catRenk *= mix(0.93, 1.0, rim) * mix(0.96, 1.0, rim2);
    catRenk = mix(catRenk, catRenk * 0.45, max(catlak, catlak2 * 0.7));
    diffuseColor.rgb = mix(diffuseColor.rgb, catRenk, catSg * catYer);
    catM = max(catlak, catlak2) * catSg * catYer;
    // gercek cukurluk (m): catlak icinde -derinlik, levha ortasinda 0 (ikinci catlaklar daha sig)
    float catDerin = (smoothstep(0.0, catAcik * 3.5, cv.y) - 1.0);
    catH = min(catDerin, (rim2 - 1.0) * 0.6) * ${f(CATLAK_AYAR.derinlik)} * catSg * catYer * mix(0.3, 1.0, catKopuk);
  }
}
#endif
`;

// roughnessmap_fragment'tan SONRA: catlak ici mat.
const GLSL_PURUZ = /* glsl */ `
roughnessFactor = mix(roughnessFactor, 1.0, catM * 0.7);
`;

// normal_fragment_maps'ten SONRA: turevler her piksel icin (dallanmadan) alinir.
const GLSL_NORMAL = /* glsl */ `
{
  vec2 catD = vec2(dFdx(catH), dFdy(catH));
  if (dot(catD, catD) > 1e-14) normal = catEgim(-vViewPosition, normal, catD, faceDirection);
}
`;
