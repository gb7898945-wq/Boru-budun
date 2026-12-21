// yuzey.js — YÜZEYE GÖRE YÜRÜME (aşama 1.5.1)
// Bastığın zemin türüne göre yürüme hızı değişir ve ayak sesi farklı çıkar.
// Zemin türü haritanın çizdiği bölgelerle aynıdır (harita.js): çayır, kuru bozkır, çıplak toprak, çakıl, patika.
// Ses dosyası yok: her yüzeyin adım sesi, gürültüden kodla üretilir.
// (1.8.3.3b.1) Islak zeminde yürüme yavaşlar: ıslaklık (islak.js, 0-1) arttıkça hız çarpanı ISLAK_HIZ'a doğru iner; en çok killi/çıplak toprak
// ve patika yavaşlar (çamurlaşır), çakıl en az. Ses bu turda değişmedi (sesler sonra dosyayla değişecek).
// (1.8.4.3) Karda (karortusu.js `karKalinligi`: gölgelendiriciyle aynı kar kalınlığı) yürüme yavaşlar: en çok %28, kalınlıkla orantılı; ses geçici "kar" (gıcırtılı çıtırtı).
// (1.8.3.4) Çamurda (camur.js: ıslak + killi/çiğnenmiş zemin) ek yavaşlama: çamur oranı x CAMUR_HIZ (en çok %15), yukarıdakinin üstüne biner.
//
// Kullanım (ana.js içinde):
//   const yuzey = yuzeyOlustur({ islak: islak.seviye });
//   kontrolOlustur(kamera, alan, yukseklik, { hizCarpani: yuzey.hizCarpani, adimOlunca: yuzey.adim });

import { bolgeAgirliklari, yolAgirligi, camurYatkinligi } from "./harita.js";
import { tesviyeAgirligi } from "./tesviye.js";
import { yasamAgirligi } from "./yasam.js";
import { camurOrani, CAMUR_AYAR } from "./camur.js";
import { karKalinligi } from "./karortusu.js";

// Hız çarpanları (1 = normal). Rahatça ayarlanabilir.
const HIZ = { cayir: 0.96, kuru: 1.0, ciplak: 1.04, cakil: 0.88, kum: 0.91, yol: 1.1 };   // kum (1.10.2.2): dere yatağı tabanı, ayak batar
// Tam ıslakken bu yüzeyin hız çarpanının ne ile çarpılacağı (1 = değişmez). Rahatça ayarlanabilir.
const ISLAK_HIZ = { cayir: 0.94, kuru: 0.93, ciplak: 0.8, cakil: 0.97, kum: 0.97, yol: 0.82 };   // ıslak kum sıkışır, daha az yavaşlatır
const CAMUR_HIZ = 0.15; // tam çamurda hızın ek olarak ne kadar düşeceği (oran)
const KAR_HIZ = 0.28; // (1.8.4.3) tam karda (14 cm) hızın ek olarak ne kadar düşeceği (oran); kalınlıkla orantılı, ince karda neredeyse hiç

const rnd = () => Math.random() * 2 - 1;

// Adım sesi tarifleri: sure (sn), suzgec [tip, frekans, q], kazanc, uret(veri, ornekHizi)
const SES_TARIFLERI = {
  // çayır: yumuşak, uzun hışırtı
  cayir: {
    sure: 0.17, suzgec: ["lowpass", 1500, 0.6], kazanc: 0.5,
    uret(v) { for (let i = 0; i < v.length; i++) v[i] = rnd() * Math.sin(Math.PI * Math.pow(i / v.length, 0.6)); },
  },
  // kuru bozkır otu: çıtırtılı, tiz hışırtı
  kuru: {
    sure: 0.15, suzgec: ["bandpass", 3200, 0.7], kazanc: 0.4,
    uret(v) { for (let i = 0; i < v.length; i++) v[i] = rnd() * Math.pow(1 - i / v.length, 2) * (Math.random() < 0.18 ? 1.6 : 0.5); },
  },
  // çıplak toprak: boğuk, kısa tok ses
  ciplak: {
    sure: 0.11, suzgec: ["lowpass", 800, 0.7], kazanc: 0.45,
    uret(v, sr) { for (let i = 0; i < v.length; i++) { const s = i / sr; v[i] = (rnd() * 0.6 + Math.sin(6.283 * 70 * s) * 1.2) * Math.exp(-s * 38); } },
  },
  // çakıl: birçok küçük taşın çıtırtısı
  cakil: {
    sure: 0.2, suzgec: ["bandpass", 3800, 0.6], kazanc: 0.4,
    uret(v, sr) {
      v.fill(0);
      for (let k = 0; k < 16; k++) {
        const bas = Math.floor(Math.random() * sr * 0.15), genlik = 0.4 + Math.random() * 0.8;
        for (let j = 0; j < sr * 0.006 && bas + j < v.length; j++) v[bas + j] += rnd() * genlik * Math.exp(-j / (sr * 0.0015));
      }
    },
  },
  // kar: sıkışan kar, gıcırtılı kısa çıtırtı (ses dosyası gelene kadar geçici)
  kar: {
    sure: 0.16, suzgec: ["bandpass", 2400, 0.8], kazanc: 0.45,
    uret(v, sr) { for (let i = 0; i < v.length; i++) { const s = i / sr; v[i] = (rnd() * 0.7 + Math.sin(6.283 * (900 + 2200 * s) * s) * 0.5) * Math.exp(-s * 22) * (Math.random() < 0.5 ? 1 : 0.6); } },
  },
  // patika: sıkışmış toprak, kısa ve sert vuruş
  yol: {
    sure: 0.09, suzgec: ["bandpass", 1200, 0.9], kazanc: 0.4,
    uret(v, sr) { for (let i = 0; i < v.length; i++) { const s = i / sr; v[i] = (rnd() * 0.8 + Math.sin(6.283 * 110 * s) * 0.9) * Math.exp(-s * 55); } },
  },
};

// islak: () => 0-1 (islak.js `seviye`); verilmezse hep kuru.
// su (1.10.3, isteğe bağlı): (x,z) için yatak akıntısındaki pay (0-1); akinti.js suKatsayisi. Tam akıntıda yürüme hızı SU_HIZ kadar düşer.
const SU_HIZ = 0.32;
export function yuzeyOlustur({ islak = () => 0, kar = () => 0, su = null } = {}) {
  const gecici = {}, karDurumu = {};
  let baglam = null;
  const tamponlar = {}; // yüzey adı -> 3 çeşit ses

  // (x,z) noktasındaki baskın yüzey: harita zemini çizerken kullandığı ağırlıklarla aynı.
  function tur(x, z) {
    const seviye = kar();
    if (seviye > 0.002 && karKalinligi(x, z, seviye, 0, karDurumu).kapsama > 0.6) return "kar";
    if (Math.max(yolAgirligi(x, z), tesviyeAgirligi(x, z)) > 0.5) return "yol";
    const a = bolgeAgirliklari(x, z, gecici);
    let secilen = "cayir", en = 0.5;
    for (const ad of ["kuru", "ciplak", "cakil", "kum"]) if (a[ad] > en) { secilen = ad; en = a[ad]; }
    return secilen === "kum" ? "ciplak" : secilen;   // kum için ayrı ses yok (sesler dosya gelince topluca yapılacak): yumuşak toprak sesi
  }

  // Yumuşak geçişli hız çarpanı (zemin rengi karışımıyla aynı sırada karışır).
  function hizCarpani(x, z) {
    const taban = hizCarpaniTemel(x, z);
    return su ? taban * (1 - SU_HIZ * su(x, z)) : taban;
  }

  function hizCarpaniTemel(x, z) {
    const a = bolgeAgirliklari(x, z, gecici);
    const yolHam = yolAgirligi(x, z), tesviye = tesviyeAgirligi(x, z);
    const yol = Math.max(yolHam, tesviye);
    // Kuru hız ve tam ıslak çarpan aynı ağırlıklarla karışır; ıslaklık ikisi arasında yumuşakça geçer
    const karisim = (t) => {
      let c = t.cayir;
      c += (t.kuru - c) * a.kuru;
      c += (t.ciplak - c) * a.ciplak;
      c += (t.cakil - c) * a.cakil;
      c += (t.kum - c) * a.kum;
      c += (t.yol - c) * yol;
      return c;
    };
    const kuru = karisim(HIZ) * karCarpani(x, z);
    const nem = islak();
    if (nem <= 0.001) return kuru;
    const hiz = kuru * (1 + (karisim(ISLAK_HIZ) - 1) * nem);
    if (nem <= CAMUR_AYAR.islakBasi) return hiz;
    // Çamur (1.8.3.4): ıslak + killi/çiğnenmiş zeminde ek yavaşlama
    return hiz * (1 - CAMUR_HIZ * camurOrani(camurYatkinligi(a, yolHam, yasamAgirligi(x, z), tesviye), nem));
  }

  // Kar yavaşlatması (1.8.4.3): kalınlık oranına göre; kapsama düşükse etkisi küçülür
  function karCarpani(x, z) {
    const seviye = kar();
    if (seviye <= 0.002) return 1;
    karKalinligi(x, z, seviye, 0, karDurumu);
    return 1 - KAR_HIZ * karDurumu.oran * karDurumu.kapsama;
  }

  function sesleriHazirla(ad) {
    const tarif = SES_TARIFLERI[ad], sr = baglam.sampleRate;
    tamponlar[ad] = Array.from({ length: 3 }, () => {
      const tampon = baglam.createBuffer(1, Math.floor(sr * tarif.sure), sr);
      tarif.uret(tampon.getChannelData(0), sr);
      return tampon;
    });
  }

  // fps-6: AudioContext kurulumu (~20 ms) ve her yüzeyin ilk ses tamponu (~10 ms, ilk çalışmada soğuk kod) ilk adımda yapılınca
  // yürürken ilk adımda ve ilk kez yeni bir zemine basınca küçük bir takılma oluyordu (telefonda katlanır).
  // Oyun açıldıktan 4 sn sonra bağlam kurulur, yüzeylerin sesleri 0,4 sn arayla birer birer hazırlanır. Sesler aynı (aynı tarifler),
  // yalnız zamanı değişti. Bağlam zaten kullanıcı hareketi olmadan kuruluyordu (adim() rAF'ten çağrılır); resume() yine adim()'de.
  const hazirlanacak = Object.keys(SES_TARIFLERI);
  function onHazirlik() {
    try {
      baglam = baglam || new (window.AudioContext || window.webkitAudioContext)();
      const ad = hazirlanacak.find((a) => !tamponlar[a]);
      if (!ad) return;
      sesleriHazirla(ad);
      setTimeout(onHazirlik, 400);
    } catch (hata) { /* ses olmasa da oyun çalışır */ }
  }
  setTimeout(onHazirlik, 4000);

  // Bir adım sesi çal. kosuyor: koşarken biraz daha güçlü ve hızlı.
  function adim(x, z, kosuyor = false) {
    try {
      baglam = baglam || new (window.AudioContext || window.webkitAudioContext)();
      if (baglam.state === "suspended") baglam.resume();
      const ad = tur(x, z), tarif = SES_TARIFLERI[ad];
      if (!tamponlar[ad]) sesleriHazirla(ad);
      const kaynak = baglam.createBufferSource(), suzgec = baglam.createBiquadFilter(), kazanc = baglam.createGain();
      kaynak.buffer = tamponlar[ad][Math.floor(Math.random() * 3)];
      kaynak.playbackRate.value = (0.9 + Math.random() * 0.2) * (kosuyor ? 1.12 : 1);
      [suzgec.type, suzgec.frequency.value, suzgec.Q.value] = tarif.suzgec;
      kazanc.gain.value = tarif.kazanc * (kosuyor ? 1.25 : 1) * (0.85 + Math.random() * 0.3);
      kaynak.connect(suzgec).connect(kazanc).connect(baglam.destination);
      kaynak.start();
    } catch (hata) { /* ses olmasa da oyun çalışır */ }
  }

  return { tur, hizCarpani, adim };
}
