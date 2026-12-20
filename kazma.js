// kazma.js - toprak kazma. Yalnizca kazilan arazi karesi ince izgarayla degistirilir.
import * as THREE from "three";
import { bolgeRengi, bolgeAgirliklari, suCukurlugu } from "./harita.js";
import { karKalinligi } from "./karortusu.js"; // kar-6 (1.8.4.4): kazilan yerdeki kar katmaninin kalinligi, zemindeki kar ile ayni formul
import { ISLAK_CEPHE, islakCepheDerinligi, ISLAK_KADEME_SAYISI, KAR_KADEME } from "./islak.js"; // kar-10: kademe sabitleri (kar seviyesi fogFar icinden cozulur)
import { birikintiBagla } from "./birikinti.js"; // yagmur-12 (1.8.3.5): kazma karesi de cevresiyle ayni birikinti kuralini gorsun
import { catlakBagla } from "./catlak.js"; // 1.10.1: kazma karesinin kazılmamış kısmı da çevresiyle aynı çatlağı görsün
import { camurBagla } from "./camur.js"; // yagmur-10: kazilan kare de cevresiyle ayni camuru gorsun

const BOY = 300, BOLME = 160, INCE = 20;          // harita.js ile ayni boy ve bolme
const KARE = BOY / BOLME, ADIM = KARE / INCE;     // ADIM yaklasik 9 cm
const YARICAP = 0.7, VURUS = 0.15, EN_DERIN = 4.8;   // en derin 4.8 m (eskiden 1.2 m)

// Kazma katmanlari (asama 1.5.2): katman kalinliklari bolgeye gore degisir.
// Profil: [humus sonu, los sonu, kil sonu, ayrismis taban sonu (tasin basladigi yer), kil kirmizi orani] (m)
// Her bolgenin kendi profili vardir; bolgeler arasi harita.js'deki agirliklarla karisir.
const PROFILLER = {
  cayir:  [0.65, 1.50, 2.50, 3.40, 0.10],   // kalin humus, gri-yesil kil, derin tas
  kuru:   [0.30, 1.10, 2.40, 3.10, 0.60],   // ince humus, kirmizimsi kil
  ciplak: [0.12, 0.50, 1.60, 2.20, 0.90],   // neredeyse humus yok, pas rengi kil, tas yakin
  cakil:  [0.15, 0.40, 0.90, 1.30, 0.30],   // tas cok yakin
};
const profilGecici = {};
const profilOnbellek = new Map();             // ince kose -> profil (ayni noktada tekrar hesaplanmaz)

function profil(i, j) {
  const anahtar = j * 4000 + i;
  let p = profilOnbellek.get(anahtar);
  if (p) return p;
  const x = -BOY / 2 + i * ADIM, z = -BOY / 2 + j * ADIM;
  const a = bolgeAgirliklari(x, z, profilGecici);
  p = PROFILLER.cayir.slice();
  for (const ad of ["kuru", "ciplak", "cakil"]) {
    for (let k = 0; k < 5; k++) p[k] += (PROFILLER[ad][k] - p[k]) * a[ad];
  }
  // Ayni bolgede bile yer yer ince/kalin katman, yer yer daha kirmizi kil (yavas degisen dalga)
  const g = Math.sin(x * 0.045 + z * 0.031 + 2.1) * Math.cos(z * 0.052 - x * 0.027 + 0.6);
  const h = Math.sin(x * 0.08 - z * 0.06 + 4.0) * Math.cos(x * 0.037 + z * 0.09 - 1.3);
  p[0] = Math.max(0.08, p[0] + g * 0.15);
  p[1] = Math.max(p[0] + 0.2, p[1] + g * 0.35);
  p[2] = Math.max(p[1] + 0.25, p[2] + g * 0.35);
  p[3] = Math.max(p[2] + 0.3, p[3] + g * 0.35);
  p[4] = Math.min(1, Math.max(0, p[4] + h * 0.3));
  profilOnbellek.set(anahtar, p);
  return p;
}

// Katmana gore kazi zorlugu: derinlik arttikca her vurusta eklenen derinlik azalir.
// (1.8.3.3b.3) Islanma cephesinin ustundeki toprak agirlasir ve kurege yapisir: tam islakken vurus basina %20 daha az (cephe altinda degisim yok).
// (1.8.4.4) Kar katmani (karKal m) yumusaktir: icinden vurus basina 1.8 kat hizli gecilir; altindan toprak cikar.
function sertlikCarpani(derinlik, p, nem = 0, karKal = 0) {
  if (karKal > 0 && derinlik < karKal) return 1.8;
  if (derinlik < p[1]) return derinlik < islakCepheDerinligi(nem) ? 1 - 0.2 * nem : 1;   // humus ve los: normal hiz (islak yuzeyde biraz yavas)
  if (derinlik < p[3]) return 0.55;   // kil ve ayrismis taban: belirgin yavas
  return 0.25;                        // tas: cok yavas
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

// yer: dunya konumu, uzaklik: kameraya mesafe, derinlik: kazilan derinlik (m)
// sinir: bu noktadaki katman sinirlari (humus, los, kil, ayrismis taban), kirmizi: kilin pas rengi orani (0 gri-yesil, 1 pas)
// Katmanlar: humus -> los -> kil -> ayrismis taban -> tas. Kalinliklari ve kilin rengi bolgeye gore degisir (JS'deki profil).
// Gecisler genis ve lekelidir: katmanlar birbirine karisarak gecer, keskin cizgi olusmaz.
vec3 kToprakRengi(vec3 yer, float uzaklik, float derinlik, vec4 sinir, float kirmizi) {
  float yakin = 1.0 - smoothstep(3.0, 10.0, uzaklik);
  float orta = 1.0 - smoothstep(12.0, 35.0, uzaklik);
  float buyuk = kGurultu(yer * 5.0);
  float kesekDeseni = kGurultu(yer * 14.0);
  float tane = kGurultu(yer * 48.0);
  float kesek = smoothstep(0.30, 0.72, buyuk * 0.6 + mix(0.5, kesekDeseni, orta) * 0.4);

  float dalga = (kGurultu(vec3(yer.x * 1.7, 3.1, yer.z * 1.7)) - 0.5) * 0.5;
  float ince = kGurultu(yer * 6.0);
  float dd = derinlik + dalga + (ince - 0.5) * 0.35;
  float s1 = smoothstep(sinir.x - 0.25, sinir.x + 0.25, dd);
  float s2 = smoothstep(sinir.y - 0.35, sinir.y + 0.35, dd);
  float s3 = smoothstep(sinir.z - 0.40, sinir.z + 0.40, dd);
  float s4 = smoothstep(sinir.w - 0.40, sinir.w + 0.40, dd);
  float leke = smoothstep(0.55, 0.70, kGurultu(yer * 2.5 + vec3(7.0)));

  // Kilin rengi: gri-yesil ile pas rengi arasinda, yer yer degisir
  float pas = clamp(kirmizi + (kGurultu(vec3(yer.x * 0.5, 7.7, yer.z * 0.5)) - 0.5) * 0.5, 0.0, 1.0);
  vec3 kilKoyu = mix(kSRGB(vec3(0.36, 0.40, 0.37)), kSRGB(vec3(0.46, 0.28, 0.18)), pas);
  vec3 kilAcik = mix(kSRGB(vec3(0.55, 0.59, 0.54)), kSRGB(vec3(0.68, 0.46, 0.28)), pas);

  vec3 koyu = kSRGB(vec3(0.17, 0.12, 0.08));  vec3 acik = kSRGB(vec3(0.32, 0.23, 0.15));        // humus
  koyu = mix(koyu, kSRGB(vec3(0.52, 0.41, 0.25)), s1);  acik = mix(acik, kSRGB(vec3(0.72, 0.60, 0.40)), s1);   // los
  koyu = mix(koyu, kilKoyu, s2);                        acik = mix(acik, kilAcik, s2);                          // kil
  koyu = mix(koyu, kSRGB(vec3(0.38, 0.34, 0.30)), s3);  acik = mix(acik, kSRGB(vec3(0.58, 0.52, 0.45)), s3);   // ayrismis taban
  koyu = mix(koyu, kSRGB(vec3(0.25, 0.24, 0.23)), s4);  acik = mix(acik, kSRGB(vec3(0.50, 0.48, 0.45)), s4);   // tas

  // Kilde acik renkli lekeler
  acik = mix(acik, kSRGB(vec3(0.62, 0.62, 0.55)), leke * s2 * (1.0 - s3) * 0.35);

  vec3 renk = mix(koyu, acik, kesek);
  renk *= 0.80 + 0.40 * mix(0.5, tane, yakin);
  renk *= 0.75 + 0.25 * mix(0.5, kesekDeseni, orta);
  // Tasa yaklasirken ve tasta: acik renkli kirec parcalari ve cakil
  float tasli = s3 * 0.5 + s4 * 0.5;
  renk += kSRGB(vec3(0.75, 0.72, 0.62)) * pow(tane, 8.0) * tasli * 0.35;
  float cakil = smoothstep(0.78, 0.82, kGurultu(yer * 9.0));
  renk = mix(renk, kSRGB(vec3(0.62, 0.60, 0.55)), cakil * tasli * 0.8);
  return renk;
}
`;

// islak: () => 0-1 (islak.js `seviye`); verilmezse hep kuru.
export function kazmaOlustur({ arazi, kamera, yukseklik, degisince = () => {}, kazildiginda = () => {}, islak = () => 0, kar = () => 0, karKazildi = () => {} }) {
  const derinlikler = new Map();   // ince kose -> kazilan derinlik (m)
  const kareler = new Map();       // arazi karesi -> ince ag
  const daireler = [];             // cim maskesi icin
  const karKalinlik = new Map();   // ince kose -> ilk kazida zemindeki kar kalinligi (m); kar katmani cukur duvarinda gorunur (1.8.4.4)
  const karSevKayit = new Map();   // ince kose -> son vurustaki kar ortusu seviyesi (0-1); sonradan yagan kar bunun ustunde sayilir
  const karIlkKayit = new Map();   // ince kose -> ILK kazidaki kar ortusu seviyesi (kar-10): duvardaki kar katmani seviye bunun altina inince erir
  const cukurGecici = {}, karGecici = {};
  const grup = new THREE.Group();
  const malzeme = new THREE.MeshStandardMaterial({ map: arazi.material.map, vertexColors: true, roughness: 0.95, metalness: 0.02 });   // metalness arazi ile ayni (yagmur-11)
  // Kazilan yerde cim zemin dokusu yerine kodla uretilen toprak gosterilir.
  // (1.8.3.3b.3) Islak gorunumu (islak.js) kazilmis toprakta derinlige gore kisitlamak icin: ISLAK_YEREL tanimlanir, shader `islakYerel` yazar.
  malzeme.defines.ISLAK_YEREL = 1;
  malzeme.onBeforeCompile = (golgeleyici) => {
    // aDerin: kazilan derinlik (m). Ucgen icinde dogrusal degistigi icin dik duvarda da
    // toprak orani her pikselde dogru hesaplanir (cim dokusu duvara uzamaz).
    golgeleyici.vertexShader = "attribute float aDerin; attribute vec4 aSinir; attribute float aKirmizi; attribute float aKar; attribute float aKarSev; attribute float aKarIlk; varying float vKarIlk; varying float vKarKal; varying float vKarSev; varying float vDerin; varying vec3 vYer; varying vec4 vSinir; varying float vKirmizi;\n" +
      golgeleyici.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvDerin = aDerin; vYer = position; vSinir = aSinir; vKirmizi = aKirmizi; vKarKal = aKar; vKarSev = aKarSev; vKarIlk = aKarIlk;");
    golgeleyici.fragmentShader = "varying float vKarIlk; varying float vKarKal; varying float vKarSev; varying float vDerin; varying vec3 vYer; varying vec4 vSinir; varying float vKirmizi;\n" + TOPRAK_GOLGELENDIRICI +
      golgeleyici.fragmentShader.replace("#include <color_fragment>",
        "#include <color_fragment>\n" +
        "float islakYerel = 1.0;\n" +
        "float islakKazilmis = clamp(vDerin / 0.05, 0.0, 1.0);\n" +
        "float kazmaKarK = 0.0;\n" +
        "float karSevSimdi = 1.0;\n" +   // kar-10: guncel kar ortusu seviyesi (fogFar kademesinden; karortusu.js ile ayni cozum)
        "#ifdef USE_FOG\n" +
        "karSevSimdi = floor(floor((fogFar + 1.0) * 0.25) / " + (ISLAK_KADEME_SAYISI + 1).toFixed(1) + ") / " + KAR_KADEME.toFixed(1) + ";\n" +
        "#endif\n" +   // kar-6: kazilmis yerde kar katmani (karortusu.js alphamap yamasi, ISLAK_YEREL kolunda, bunlari okur)
        "vec3 kazmaKarRenk = vec3(0.72, 0.76, 0.82);\n" +   // yagmur-11: 0 = kazilmamis kisim (cevre arazisiyle ayni islak formul), 1 = kazilmis toprak (islak.js alttan sinirli formul)
        "if (vDerin > 0.0) {\n" +
        "  #ifdef USE_FOG\n" +
        "  float nemK = mod(floor((fogFar + 1.0) * 0.25), 32.0) / 31.0;\n" +
        "  float onDerin = " + ISLAK_CEPHE.taban.toFixed(3) + " + " + ISLAK_CEPHE.kalinlik.toFixed(3) + " * nemK;\n" +
        "  islakYerel = 1.0 - smoothstep(onDerin - " + ISLAK_CEPHE.onYumusak.toFixed(3) + ", onDerin + " + ISLAK_CEPHE.arkaYumusak.toFixed(3) + ", vDerin + (kGurultu(vYer * 7.0) - 0.5) * " + ISLAK_CEPHE.gurultu.toFixed(3) + ");\n" +
        "  #endif\n" +
        "  float oran = clamp(vDerin / 0.05 * (0.6 + 0.8 * kGurultu(vYer * 40.0)), 0.0, 1.0);\n" +
        "  vec3 toprak = kToprakRengi(vYer, length(vViewPosition), vDerin, vSinir, vKirmizi) * (1.0 - 0.25 * min(1.0, vDerin / 4.0));\n" +
        "  diffuseColor.rgb = mix(diffuseColor.rgb, toprak, oran);\n" +
        "  float karKalE = vKarKal * smoothstep(0.0, 1.0, karSevSimdi / max(vKarIlk, 0.05));\n" +   // kar-10: kar erirken duvar katmani incelir (ilk kazidaki seviyeye oranla)
        "  if (karKalE > 0.004) {\n" +   // kar-6: cukur duvarinda ustte kar katmani (kalinlik = kazi aninda zemindeki kar), altinda toprak
        "    float kdd = vDerin + (kGurultu(vYer * 6.0) - 0.5) * 0.045 + (kGurultu(vYer * 25.0) - 0.5) * 0.015;\n" +
        "    kazmaKarK = 1.0 - smoothstep(karKalE - 0.010, karKalE + 0.010, kdd);\n" +
        "    float sik = clamp(kdd / max(karKalE, 0.01), 0.0, 1.0);\n" +   // alt kisim sikismis, hafif mavi-buz; en altta toprakla karisik
        "    kazmaKarRenk = mix(vec3(0.72, 0.76, 0.82), vec3(0.58, 0.66, 0.77), sik * 0.7) * (0.93 + 0.07 * kGurultu(vYer * 14.0));\n" +
        "    kazmaKarRenk = mix(kazmaKarRenk, toprak * 1.6, smoothstep(0.6, 1.0, sik) * 0.45);\n" +
        "  }\n" +
        "}");
  };
  malzeme.customProgramCacheKey = () => "kazma-toprak-15";
  birikintiBagla(malzeme);   // zincirlenir (sirasi onemsiz); kazma karesine `birik` kose niteligi kareKur'da yazilir
  camurBagla(malzeme);   // onBeforeCompile ve onbellek anahtari yazildiktan SONRA (onlari zincirler); kazma karesine `camur` kose niteligi kareKur'da yazilir
  catlakBagla(malzeme);   // 1.10.1: kazma karesinin kazilmamis kismi cevresiyle ayni catlagi gorur; kazilmis yerde `camur` 0 oldugu icin catlak yok
  const kose = arazi.geometry.attributes.position, yon = arazi.geometry.attributes.normal;
  const dizin = arazi.geometry.index;
  const birikKaba = arazi.geometry.attributes.birik;   // harita.js: kaba kose basina (cukurluk, egim)
  const oku = (i, j) => derinlikler.get(j * 4000 + i) || 0;

  // Kazilan derinlige keseklerin girinti cikintisini ekler (kazilmamis yerde sifir).
  const cukur = (i, j) => {
    const derin = oku(i, j);
    if (!derin) return 0;
    const kesek = (karma(Math.floor(i / 3), Math.floor(j / 3)) - 0.5) * 0.09 + (karma(i, j) - 0.5) * 0.05;
    return derin + kesek * Math.min(1, derin / 0.1);
  };

  // Kaba arazi ucgeninin uzerinde deger bulur (cizilen yuzeyle birebir ayni).
  function ara(dizi, bilesen, ix, iz, u, v, adim = 3) {
    const n = BOLME + 1, deger = (x, z) => dizi.array[(z * n + x) * adim + bilesen];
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
    const konumlar = [], normaller = [], uvler = [], derinler = [], sinirlar = [], kirmizilar = [], karKalinliklar = [], karSeviyeleri = [], karIlkler = [], renkler = [], camurlar = [], birikler = [], indisler = [];
    const camurSonuc = { yatkinlik: 0 };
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
        const p = profil(i, j);
        sinirlar.push(p[0], p[1], p[2], p[3]);
        kirmizilar.push(p[4]);
        karKalinliklar.push(karKalinlik.get(j * 4000 + i) || 0);
        karSeviyeleri.push(karSevKayit.get(j * 4000 + i) || 0);
        karIlkler.push(karIlkKayit.get(j * 4000 + i) || 0);
        bolgeRengi(x, z, renk, camurSonuc);   // kazilmamis kisim cevresiyle ayni bolge rengi ve camur yatkinligi
        camurlar.push(camurSonuc.yatkinlik * (1 - Math.min(1, oku(i, j) / 0.05)));   // kazilmis toprakta camur yok (cukur kendi toprak kuralini izler)
        renkler.push(renk.r, renk.g, renk.b);
        // su birikintisi (1.8.3.5): kaba arazinin `birik` niteligi ayni ucgen kuraliyla ince koseye tasinir; kazilmis cukurun suyu birikinti.js'te vDerin'den hesaplanir (yagmur-13)
        const kazilmamis = 1 - Math.min(1, oku(i, j) / 0.05);
        birikler.push(ara(birikKaba, 0, ix, iz, u, v, 2) * kazilmamis, ara(birikKaba, 1, ix, iz, u, v, 2));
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
    ag.geometry.setAttribute("aSinir", new THREE.Float32BufferAttribute(sinirlar, 4));
    ag.geometry.setAttribute("aKirmizi", new THREE.Float32BufferAttribute(kirmizilar, 1));
    ag.geometry.setAttribute("aKar", new THREE.Float32BufferAttribute(karKalinliklar, 1));
    ag.geometry.setAttribute("aKarSev", new THREE.Float32BufferAttribute(karSeviyeleri, 1));
    ag.geometry.setAttribute("aKarIlk", new THREE.Float32BufferAttribute(karIlkler, 1));
    ag.geometry.setAttribute("color", new THREE.Float32BufferAttribute(renkler, 3));
    ag.geometry.setAttribute("camur", new THREE.Float32BufferAttribute(camurlar, 1));
    ag.geometry.setAttribute("birik", new THREE.Float32BufferAttribute(birikler, 2));
    ag.geometry.setIndex(indisler);
  }

  function kaz(x, z, dx = 0, dz = -1) {
    if (Math.hypot(x, z) > 140) return;
    const degisen = new Set();
    let karHacim = 0;   // kar-11 (1.8.4.5e): bu vurusta ilk kez kazilan koselerdeki kar hacmi (m3)
    const nem = islak();
    const karSeviye = kar();
    const bas = (deger) => Math.ceil((deger - YARICAP + BOY / 2) / ADIM);
    const son = (deger) => Math.floor((deger + YARICAP + BOY / 2) / ADIM);
    for (let j = bas(z); j <= son(z); j++) {
      for (let i = bas(x); i <= son(x); i++) {
        const uzaklik = Math.hypot(-BOY / 2 + i * ADIM - x, -BOY / 2 + j * ADIM - z) / YARICAP;
        if (uzaklik >= 1) continue;
        const mevcut = oku(i, j), anahtar = j * 4000 + i;
        if (mevcut === 0 && karSeviye > 0.002) {   // ilk kazi: zemindeki kar kalinligini kaydet (karortusu.js ile ayni formul)
          const vx = -BOY / 2 + i * ADIM, vz = -BOY / 2 + j * ADIM;
          karKalinligi(vx, vz, karSeviye, suCukurlugu(vx, vz, cukurGecici).cukur, karGecici);
          karKalinlik.set(anahtar, karGecici.kapsama > 0.3 ? karGecici.kalinlik : 0);
          karIlkKayit.set(anahtar, karSeviye);   // kar-10: duvar katmani erimesi bu seviyeye oranlanir
          karHacim += karKalinlik.get(anahtar) * ADIM * ADIM;   // kar-11: kose basina kar hacmi; karyigin.js cukurun yaninda yigin yapar
        }
        karSevKayit.set(anahtar, karSeviye);   // bu vurustan sonra yagan kar yeni sayilir (onceden yagan kar kazilip gider)
        const artis = VURUS * sertlikCarpani(mevcut, profil(i, j), nem, karKalinlik.get(anahtar) || 0) * (1 - uzaklik * uzaklik);
        derinlikler.set(j * 4000 + i, Math.min(EN_DERIN, mevcut + artis));
        // Normal komsu koseden hesaplandigi icin komsu kareler de yenilenir.
        for (const di of [-1, 1]) for (const dj of [-1, 1]) {
          degisen.add(Math.floor((j + dj) / INCE) * BOLME + Math.floor((i + di) / INCE));
        }
      }
    }
    for (const anahtar of degisen) kareKur(anahtar % BOLME, Math.floor(anahtar / BOLME));
    karKazildi(x, z, karHacim, dx, dz, YARICAP);   // kar-11: cim.engelAyarla (degisince) yigin dairelerini gorsun diye ondan ONCE
    daireler.push({ x, z, yaricap: YARICAP * 0.95 });
    degisince();
    kazildiginda(x, z);
  }

  // Oyuncunun 1.4 m onunu kazar.
  const bakis = new THREE.Vector3();
  function onunuKaz() {
    kamera.getWorldDirection(bakis);
    bakis.y = 0;
    bakis.normalize();
    kaz(kamera.position.x + bakis.x * 1.4, kamera.position.z + bakis.z * 1.4, bakis.x, bakis.z);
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
