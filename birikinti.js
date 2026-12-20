// birikinti.js — SU BİRİKİNTİLERİ (aşama 1.8.3.5; kar-7: karın altında görünmez, eriyen kar da doldurur, 1.8.4.5a)
// Yağmur yeterince uzun sürüp toprak sırılsıklam olunca zeminin ALÇAK, DÜZ yerlerinde su birikir; yağmur dinince güneşle yavaşça çekilir.
// Dört parça tek bir sayıdan beslenir: birikinti seviyesi (0 kuru, 1 en çok su).
//   Nerede? Arazinin çukurluğundan (harita.js `suCukurlugu`: çevresindeki 3,5 m halkanın ortalama yüksekliği - noktanın yüksekliği)
//     ve eğiminden; köşe niteliği `birik` (x = çukurluk m, y = eğim) olarak arazi, uzak parçalar ve kazma karelerine yazılır.
//     Killi yerde (çıplak toprak, patika, çiğnenmiş yer; `camur` niteliği) kolay, çayırda yalnız derin çukurlarda birikir.
//     Yapı tabanları (tesviye) düz olduğu için çukurluk sıfırdır: orada birikmez.
//     KAZILMIŞ ÇUKURLAR (yagmur-13): kazma karesinde (`vDerin`) su çizgisi seviyeye göre iner (seviye 0: 1 m, seviye 1: 4 cm);
//     çizginin altında kalan kısım su olur. Derin çukurlar önce, sığlar yağmur uzayınca dolar; yağmur dinince seviyeyle birlikte çekilir.
//   Ne kadar? Eşik = mix(0,17 m; 0,04 m; seviye); çukurluk (kil payıyla ağırlıklı, ince gürültüyle oynatılmış) eşiği aşan yer su olur.
//     Seviye arttıkça birikintiler büyür, birleşir; azalınca küçülüp kaybolur. Kenarında ince, koyu ıslak halka kalır.
//   Nasıl görünür? Ekran kartı kodu (`birikintiBagla`): su yüzeyi DÜZDÜR (normal yukarı), çok pürüzsüzdür (güneşin parıltısı),
//     bakış alçaldıkça gökyüzünü (sis rengi) yansıtır (Fresnel), tabanı koyu/bulanık toprak rengindedir. Yağmur yağarken suda
//     damla halkaları açılıp söner (hücre başına bir halka; yağmur şiddetiyle sıklaşır).
//   Seviye nasıl değişir? Yağmur > `yagmurEsigi` ve ıslaklık > `islakEsigi` iken `dolmaSuresi` sn'de (sağanakta) dolar;
//     yağmur dinince `cekilmeSuresi` sn'de boşalır (güneşte ~2 kat hızlı, gecede ~2 kat yavaş; bulutlu günde daha yavaş).
// Ortak değişkenler gerçek uniform'dur (fog.near/far hilesi gerekmedi): `uBirikinti`, `uBirikZaman`, `uBirikYagmur`.
// Sınama: adrese ?birikinti=0 ... 1 eklenirse seviye o değerde sabit kalır (A/B: aynı yerde ?birikinti=0 ve ?birikinti=1).
// Dikkat: shader içine ASCII dışı karakter (Türkçe harf) yazılmaz, yorumlar bile ASCII olmalıdır.
// Kullanım: birikintiBagla(malzeme) — camurBagla(malzeme)'den SONRA (onun `vCamur` değişkenini kullanır; öncekileri zincirler).
//           const birikinti = birikintiOlustur({ hava, islak, isikGucu }); her karede islak.guncelle'den SONRA birikinti.guncelle(gecen).

export const BIRIKINTI_AYAR = {
  yagmurEsigi: 0.3,    // bu şiddetin altında yağmur birikinti doldurmaz
  islakEsigi: 0.7,     // toprak bu ıslaklıktan sonra su tutmaya başlar (islak.js seviye)
  dolmaSuresi: 150,    // sağanakta (yağmur 1) boştan doluya (sn)
  cekilmeSuresi: 600,  // yağmur dinince doludan boşa (sn); güneşte ~2 kat hızlı, gecede ~2 kat yavaş
  baslangic: 0.6,      // oyun yağmurda açılırsa başlangıç seviyesi
  esikKuru: 0.17,      // seviye 0'da çukurluk eşiği (m): pratikte su yok
  esikDolu: 0.04,      // seviye 1'de çukurluk eşiği (m)
  halkaSayisi: 0.9,    // yağmur 1'de hücrelerin bu oranında halka açılır
  erimeDolmaSuresi: 400, // kar erirken (erime 1) boştan erimeTavani'na dolma süresi (sn); yağmurdan yavaş
  erimeTavani: 0.5,      // erime suyu birikintiyi en çok bu seviyeye kadar doldurur (küçük birikintiler)
};

// Tüm malzemeler aynı uniform nesnesini paylaşır.
const uniformlar = {
  uBirikinti: { value: 0 },
  uBirikZaman: { value: 0 },
  uBirikYagmur: { value: 0 },
};

const f = (sayi) => sayi.toFixed(5);

// Malzemenin ekran kartı koduna su birikintisini ekler. Geometri `birik` (vec2) köşe niteliğini taşımalıdır.
export function birikintiBagla(malzeme) {
  const onceki = malzeme.onBeforeCompile;
  const oncekiAnahtar = malzeme.customProgramCacheKey;
  malzeme.onBeforeCompile = (golgelendirici, olusturucu) => {
    if (onceki) onceki.call(malzeme, golgelendirici, olusturucu);
    Object.assign(golgelendirici.uniforms, uniformlar);
    golgelendirici.vertexShader = "attribute vec2 birik;\nvarying vec2 vBirik;\nvarying vec2 vBirikXZ;\n" +
      golgelendirici.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvBirik = birik;\nvBirikXZ = position.xz;");
    golgelendirici.fragmentShader = "varying vec2 vBirik;\nvarying vec2 vBirikXZ;\nuniform float uBirikinti;\nuniform float uBirikZaman;\nuniform float uBirikYagmur;\n" +
      golgelendirici.fragmentShader
        .replace("#include <common>", "#include <common>\n" + GLSL_YARDIMCI)
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n" + GLSL_SU);
  };
  malzeme.defines = malzeme.defines || {};
  malzeme.defines.KAR_BIRIK = 1;   // kar-3: karortusu.js cukurlugu (vBirik.x) okuyabilsin
  malzeme.customProgramCacheKey = () => (oncekiAnahtar ? oncekiAnahtar.call(malzeme) : "") + "-birikinti4";
  malzeme.needsUpdate = true;
}

// ---- Ekran karti kodu ----
const GLSL_YARDIMCI = /* glsl */ `
#define HALKA_SAYISI ${f(BIRIKINTI_AYAR.halkaSayisi)}
float birHash(vec2 p) {
  // Saglam karma (sin kullanmaz): koordinat ONCE sinirlanir, sonra kucuk carpanla karilir.
  // Eski karma (p * 456,21 sonra fract) telefonda 32 bit ondalikta kabalasip yatay serit/cizgi uretiyordu.
  p = mod(p, 289.0);
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
// Yagmur halkalari: 0,45 m'lik hucrelerde hucre basina bir halka. Halka kendi hucresinin disina tasabildigi icin
// 3x3 komsu hucre taranir (eskiden yalniz kendi hucresi: halkalar hucre sinirinda DUZ KESILIYORDU).
vec2 birHalkaEgim(vec2 xz) {
  vec2 hp = xz / 0.45;
  vec2 hi = floor(hp);
  vec2 toplam = vec2(0.0);
  for (int dz = -1; dz <= 1; dz++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 c = hi + vec2(float(dx), float(dz));
      float rh = birHash(c + 1.7);
      if (rh > uBirikYagmur * HALKA_SAYISI) continue;
      vec2 merkez = c + 0.5 + (vec2(birHash(c + 3.1), birHash(c + 7.7)) - 0.5) * 0.4;
      float faz = fract(uBirikZaman * (0.7 + 0.9 * birHash(c + 11.3)) + rh * 13.0);
      vec2 fark = hp - merkez;
      float uz = length(fark);
      float p = (uz - faz * 0.28) / 0.03;
      float egim = -2.0 * p * exp(-p * p) * (1.0 - faz) * 0.5;
      toplam += fark / max(uz, 0.001) * egim;
    }
  }
  return toplam;
}
float birGurultu(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(birHash(i), birHash(i + vec2(1.0, 0.0)), f.x),
             mix(birHash(i + vec2(0.0, 1.0)), birHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

// emissivemap_fragment'tan SONRA: normal, diffuseColor, roughnessFactor ve totalEmissiveRadiance isik hesabindan (lights_physical_fragment) ONCE yazilir.
const GLSL_SU = /* glsl */ `
#ifdef USE_FOG
if (uBirikinti > 0.003) {
  float birSu = 0.0;
  float birKenar = 0.0;
  float birDerinKoyu = 0.0;
  // kar-7 (1.8.4.5a): kar ortusu (karortusu.js karKatsayi) suyu ve islak halkayi kapatir; kar cekilince su yeniden gorunur
  float birKarOrt = 0.0;
  #if defined(STANDARD) && !defined(KAR_YOK)
  birKarOrt = 1.0 - smoothstep(0.0, 0.6, karKatsayi);
  #else
  birKarOrt = 1.0;
  #endif
  // (a) Arazi birikintisi: alcak ve duz yer (kazilmamis kose)
  if (vBirik.x > 0.0) {
    // Kil payi: camur yatkinligi (vCamur, camur.js) yuksek yerde kolay birikir, cayirda yalniz derin cukurda.
    float birYat = 0.45 + 0.55 * vCamur;
    float birDuz = 1.0 - smoothstep(0.05, 0.13, vBirik.y);
    float birGur = 0.6 * birGurultu(vBirikXZ * 0.9) + 0.4 * birGurultu(vBirikXZ * 3.1 + 5.0);
    float birEsik = mix(${f(BIRIKINTI_AYAR.esikKuru)}, ${f(BIRIKINTI_AYAR.esikDolu)}, uBirikinti);
    float birD = vBirik.x * birYat + (birGur - 0.5) * 0.06;
    birSu = smoothstep(birEsik, birEsik + 0.018, birD) * birDuz;
    birKenar = smoothstep(birEsik - 0.035, birEsik, birD) * birDuz;
  }
  // (b) Kazilmis cukur (yalniz kazma karesi malzemesinde; vDerin kazma.js'ten): cukur, su cizgisinin altinda kalan kisimda dolar.
  //     Su cizgisi (yuzeyden asagi, m) seviye 0'da 1,0 m, seviye 1'de 0,04 m: derin cukurlar once, siglar yagmur uzayinca dolar.
  #ifdef ISLAK_YEREL
  if (vDerin > 0.0) {
    float birCizgi = mix(1.0, 0.04, uBirikinti);
    float birKd = vDerin + (birGurultu(vBirikXZ * 8.0) - 0.5) * 0.02;
    float birCuk = smoothstep(birCizgi, birCizgi + 0.03, birKd);
    birSu = max(birSu, birCuk);
    birDerinKoyu = birCuk * clamp((vDerin - birCizgi) / 0.7, 0.0, 1.0);
  }
  #endif
  birSu *= birKarOrt;
  birKenar *= birKarOrt;
  birDerinKoyu *= birKarOrt;
  // Islak halka: suyun hemen disinda toprak daha koyu
  diffuseColor.rgb *= 1.0 - 0.32 * birKenar * (1.0 - birSu);
  if (birSu > 0.002) {
    vec3 birYukari = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    // Yagmur halkalari (3x3 komsu hucre, hucre sinirinda kesilmez)
    vec2 birG = birHalkaEgim(vBirikXZ);
    vec3 birDunya = normalize(vec3(-birG.x, 1.0, -birG.y));
    vec3 birN = normalize((viewMatrix * vec4(birDunya, 0.0)).xyz);
    normal = normalize(mix(normal, birN, birSu));
    float birCos = clamp(dot(birN, normalize(vViewPosition)), 0.0, 1.0);
    float birFres = 0.07 + 0.93 * pow(1.0 - birCos, 4.0);
    // Taban: koyu, bulanik toprak; ustune gokyuzu yansimasi (sis rengi gokyuzu ufkunun ekranda gorunen rengidir)
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.50, 0.46) * (1.0 - 0.45 * birDerinKoyu), birSu * 0.9);
    roughnessFactor = mix(roughnessFactor, 0.04, birSu);
    totalEmissiveRadiance += fogColor * 0.45 * birFres * birSu;
  }
}
#endif
`;

// hava: hava.js (yagmur() 0-1), islak: islak.js (seviye() 0-1), isikGucu: gokyuzu.isikGucu (gece 0, bulutlu günde düşük),
// erime (isteğe bağlı, kar-7): karOrtusu.erimeHizi (0-1; kar eriyorken > 0)
export function birikintiOlustur({ hava, islak, isikGucu, erime: erimeHizi }) {
  const a = BIRIKINTI_AYAR;
  const adres = parseFloat(new URLSearchParams(location.search).get("birikinti"));
  const sabit = Number.isFinite(adres) ? Math.min(1, Math.max(0, adres)) : null;
  let seviye = sabit !== null ? sabit : hava.yagmur() > 0.5 ? a.baslangic : 0;
  uniformlar.uBirikinti.value = seviye;

  function guncelle(gecen) {
    const dt = Math.min(gecen, 0.1);
    uniformlar.uBirikZaman.value += dt;
    uniformlar.uBirikYagmur.value = hava.yagmur();
    if (sabit !== null) return;
    const yagmur = hava.yagmur();
    if (yagmur > a.yagmurEsigi) {
      if (islak.seviye() > a.islakEsigi) seviye = Math.min(1, seviye + (yagmur / a.dolmaSuresi) * dt);
    } else if (erimeHizi && erimeHizi() > 0.3 && islak.seviye() > a.islakEsigi) {
      // kar-7: eriyen kar suyu alcak yerlerde birikir (yalniz erimeTavani'na kadar); tavanin ustundeyse yerinde kalir
      if (seviye < a.erimeTavani) seviye = Math.min(a.erimeTavani, seviye + (erimeHizi() / a.erimeDolmaSuresi) * dt);
    } else {
      seviye = Math.max(0, seviye - (dt / a.cekilmeSuresi) * (0.5 + 1.5 * isikGucu()));
    }
    uniformlar.uBirikinti.value = seviye;
  }

  return { guncelle, seviye: () => seviye };
}
