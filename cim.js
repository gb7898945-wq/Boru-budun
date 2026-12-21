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
//  - Açık dünya: yükseklik, taş maskesi ve ezik dokuları tüm haritayı değil, oyuncuyu
//    izleyen bir pencereyi kaplar; ezik izler karolar halinde saklanır.
//  - Dış resim yok: yükseklik dokusu ve çim rengi tamamen kodla üretilir.
//
// Kullanım (ana.js):
//   import { cimOlustur } from "./cim.js";
//   const cim = cimOlustur({ gunesIsigi: gunes });
//   sahne.add(cim.mesh);
//   // her karede: cim.guncelle(kamera.position, saat.elapsedTime);

import * as THREE from "three";
import { yukseklik, yolDaireleri } from "./harita.js";
import { firtinaSeviye } from "./ruzgar.js"; // 1.8.5.1: fırtınada çim daha çok yatar
const RUZGAR_GUC = 0.22, HAMLE_GUC = 0.75; // normal hava değerleri (fırtına 1.8.5.1 bunları çarpar)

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

// Oyuncuyu izleyen pencere: çim dokuları (yükseklik, taş maskesi, ezik) yalnız bu kareyi kaplar.
const PENCERE = 96; // pencere kenarı (m); uzak çim halkası (~37 m) + kayma payı
const KARO = 16; // pencere bu adımla kayar; ezik izler de bu boyda karolarda saklanır
const KAYMA_ESIGI = 10; // oyuncu pencere ortasından bu kadar (m) uzaklaşınca pencere kayar
const YUKSEKLIK_KENAR = 56; // yükseklik dokusunun kenarı (köşe sayısı)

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

  // Pencerenin sol-ust kosesi (dunya koordinati, KARO'nun kati).
  const pencereBasi = new THREE.Vector2(-PENCERE / 2, -PENCERE / 2);

  // Yukseklik dokusu: arazi ve dunya parcalarinin koseleriyle ayni izgarada.
  const koseAraligi = haritaBoyutu / haritaSegment;
  const yukseklikBasi = new THREE.Vector2();
  const yukseklikVeri = new Uint16Array(YUKSEKLIK_KENAR * YUKSEKLIK_KENAR);
  const yukseklikDokusu = new THREE.DataTexture(yukseklikVeri, YUKSEKLIK_KENAR, YUKSEKLIK_KENAR, THREE.RedFormat, THREE.HalfFloatType);
  yukseklikDokusu.minFilter = yukseklikDokusu.magFilter = THREE.LinearFilter;
  yukseklikDokusu.generateMipmaps = false;
  yukseklikDokusu.unpackAlignment = 2;

  function yukseklikDoldur() {
    const hizala = (deger) => Math.floor((deger + haritaBoyutu / 2) / koseAraligi) * koseAraligi - haritaBoyutu / 2;
    yukseklikBasi.set(hizala(pencereBasi.x), hizala(pencereBasi.y));
    for (let j = 0; j < YUKSEKLIK_KENAR; j++) {
      const z = yukseklikBasi.y + j * koseAraligi;
      for (let i = 0; i < YUKSEKLIK_KENAR; i++) {
        const x = yukseklikBasi.x + i * koseAraligi;
        yukseklikVeri[j * YUKSEKLIK_KENAR + i] = THREE.DataUtils.toHalfFloat(yukseklik(x, z));
      }
    }
    yukseklikDokusu.needsUpdate = true;
  }

  // Ezik izler: hucre basina 0.5 m, KARO boyunda seyrek karolarda saklanir (yalniz basilan yerler).
  // Ezilen yer mevsim degisene kadar kalir; doku yalniz penceredeki karolari gosterir.
  const karoHucre = KARO * 2;
  const ezikKarolari = new Map(); // "sutun,satir" -> Uint8Array
  const ezikKenar = PENCERE * 2;
  const ezikVeri = new Uint8Array(ezikKenar * ezikKenar);
  const ezikDokusu = new THREE.DataTexture(ezikVeri, ezikKenar, ezikKenar, THREE.RedFormat, THREE.UnsignedByteType);
  ezikDokusu.minFilter = ezikDokusu.magFilter = THREE.LinearFilter;
  ezikDokusu.unpackAlignment = 1;

  function ezikDoldur() {
    ezikVeri.fill(0);
    const ilkSutun = pencereBasi.x / KARO, ilkSatir = pencereBasi.y / KARO;
    for (let satir = 0; satir < PENCERE / KARO; satir++) {
      for (let sutun = 0; sutun < PENCERE / KARO; sutun++) {
        const karo = ezikKarolari.get((ilkSutun + sutun) + "," + (ilkSatir + satir));
        if (!karo) continue;
        for (let j = 0; j < karoHucre; j++) {
          ezikVeri.set(karo.subarray(j * karoHucre, (j + 1) * karoHucre),
                       (satir * karoHucre + j) * ezikKenar + sutun * karoHucre);
        }
      }
    }
    ezikDokusu.needsUpdate = true;
  }

  // ---- Ayarlar (gölgelendiriciye giden değerler) ----
  const uniformlar = {
    uZaman: { value: 0 },
    uEzikHaritasi: { value: ezikDokusu },
    uKameraXZ: { value: new THREE.Vector2() },
    uKameraKonum: { value: new THREE.Vector3() },
    uGunesYonu: { value: new THREE.Vector3(0, 1, 0) },
    uYukseklikHaritasi: { value: yukseklikDokusu },
    uYukseklikBasi: { value: yukseklikBasi },
    uKoseAraligi: { value: koseAraligi },
    uYukseklikKenar: { value: YUKSEKLIK_KENAR },
    uPencereBasi: { value: pencereBasi },
    uPencere: { value: PENCERE },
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
    uRuzgarGuc: { value: RUZGAR_GUC },
    uRuzgarHiz: { value: 1.3 },
    uRuzgarOlcek: { value: 0.18 },
    uHamleGuc: { value: HAMLE_GUC }, // bozkirda dalga dalga gecen ruzgar hamlesinin yatirma gucu
    uHamleHiz: { value: 3.2 }, // hamlenin ilerleme hizi (m/sn)
    // Kar (1.8.4.2b): kar orutusu seviyesi (0-1) ve tam karda en kalin kar (m)
    uKar: { value: 0 },
    uKarKalinlik: { value: 0.14 },
  };

  // Tas maskesi: her piksel tasin kenarina uzakligi tutar (0.5 = tam kenar, buyuk = icerde).
  const engelBoyutu = 1024;
  const engelVeri = new Uint8Array(engelBoyutu * engelBoyutu);
  const engelDokusu = new THREE.DataTexture(engelVeri, engelBoyutu, engelBoyutu, THREE.RedFormat);
  engelDokusu.magFilter = engelDokusu.minFilter = THREE.LinearFilter;
  uniformlar.uEngelHaritasi = { value: engelDokusu };
  let engelDaireleri = [];

  // fps-4: pencere kaymasinda yukseklik + engel maskesi tek karede doldurulunca telefonda ~100 ms takilma olusuyordu.
  // Artik yeni pencere yedek tamponlarda kareler boyunca (KAYMA_BUTCESI_MS) hazirlanir, bitince tek seferde yayina alinir
  // (uPencereBasi/uYukseklikBasi ve dokular AYNI anda degisir: gorunum ayni, yalniz gecikmeli). Ayrica gecerli pencerenin
  // yol daireleri onbellege alinir (engelAyarla her cagrida yeniden uretiyordu).
  const ENGEL_PAY = 0.25; // kenarin iki yaninda kodlanan mesafe (m)
  const ENGEL_PIKSEL = PENCERE / engelBoyutu;
  const engelSira = (deger) => Math.max(0, Math.min(engelBoyutu - 1, Math.floor(deger / ENGEL_PIKSEL)));
  let yollar = null; // gecerli pencerenin yol daireleri (pencere kayinca degisir)

  // Tek daireyi veri tamponuna yazar (fps-3: hypot yerine sqrt).
  function engelDaireYaz(veri, basi, { x, z, yaricap }) {
    const erim = yaricap + ENGEL_PAY;
    const yerelX = x - basi.x, yerelZ = z - basi.y;
    if (yerelX + erim < 0 || yerelZ + erim < 0 || yerelX - erim > PENCERE || yerelZ - erim > PENCERE) return;
    const iBas = engelSira(yerelX - erim), iSon = engelSira(yerelX + erim);
    for (let j = engelSira(yerelZ - erim); j <= engelSira(yerelZ + erim); j++) {
      const dz = (j + 0.5) * ENGEL_PIKSEL - yerelZ, dz2 = dz * dz;
      for (let i = iBas; i <= iSon; i++) {
        const dx = (i + 0.5) * ENGEL_PIKSEL - yerelX;
        const uzaklik = Math.sqrt(dx * dx + dz2) - yaricap;
        const deger = Math.round(255 * Math.max(0, Math.min(1, 0.5 - uzaklik / (2 * ENGEL_PAY))));
        const sirasi = j * engelBoyutu + i;
        if (deger > veri[sirasi]) veri[sirasi] = deger;
      }
    }
  }

  function engelDoldur() {
    engelVeri.fill(0);
    if (!yollar) yollar = yolDaireleri(pencereBasi.x, pencereBasi.y, PENCERE);
    for (const d of engelDaireleri) engelDaireYaz(engelVeri, pencereBasi, d);
    for (const d of yollar) engelDaireYaz(engelVeri, pencereBasi, d);
    engelDokusu.needsUpdate = true;
  }

  // Kurulmakta olan pencere kaymasi (yoksa null).
  const KAYMA_BUTCESI_MS = 3;
  const yukseklikYeni = new Uint16Array(YUKSEKLIK_KENAR * YUKSEKLIK_KENAR);
  const engelYeni = new Uint8Array(engelBoyutu * engelBoyutu);
  let kayma = null;

  // yurume-2: taslar oturunca (yurumeyken kendiliginden olur) maske tek karede yeniden yazilinca 45-55 ms takilma oluyordu.
  // yavas=true: maske yedek tamponda kareler boyunca (ENGEL_BUTCESI_MS) yazilir, bitince tek seferde yayina alinir
  // (gorunum ayni, yalniz birkac kare gecikmeli). Kazi/isaret/ates gibi oyuncu eylemleri hemen (yavas=false) yansir.
  const ENGEL_BUTCESI_MS = 2;
  const engelIsVeri = new Uint8Array(engelBoyutu * engelBoyutu);
  let engelIs = null; // { liste, no } yedek tamponda suren maske isi (yoksa null)

  function engelAyarla(daireler, yavas = false) {
    engelDaireleri = daireler.slice(); // pencere kayinca yeniden cizmek icin saklanir
    if (kayma) kayma.engelHazir = false; // kayan pencerenin maskesi yeni dairelerle bastan yazilir
    if (yavas) {
      if (!yollar) yollar = yolDaireleri(pencereBasi.x, pencereBasi.y, PENCERE);
      engelIsVeri.fill(0);
      engelIs = { liste: [...engelDaireleri, ...yollar], no: 0 };
      return;
    }
    engelIs = null;
    engelDoldur();
  }

  function engelIsIlerle() {
    const k = engelIs, bas = performance.now();
    while (k.no < k.liste.length) {
      engelDaireYaz(engelIsVeri, pencereBasi, k.liste[k.no++]);
      if ((k.no & 7) === 0 && performance.now() - bas > ENGEL_BUTCESI_MS) return;
    }
    engelVeri.set(engelIsVeri); // hazir: tek seferde yayina alinir
    engelDokusu.needsUpdate = true;
    engelIs = null;
  }

  function kaymaBaslat(x, z) {
    const basi = new THREE.Vector2(Math.round(x / KARO) * KARO - PENCERE / 2, Math.round(z / KARO) * KARO - PENCERE / 2);
    const hizala = (deger) => Math.floor((deger + haritaBoyutu / 2) / koseAraligi) * koseAraligi - haritaBoyutu / 2;
    kayma = {
      basi, yBasi: new THREE.Vector2(hizala(basi.x), hizala(basi.y)), satir: 0,
      yollar: yolDaireleri(basi.x, basi.y, PENCERE), liste: null, daireNo: 0, engelHazir: false,
    };
  }

  // Butce dolana ya da is bitene dek ilerler; bitince yeni pencereyi yayina alir.
  function kaymaIlerle() {
    const k = kayma, bas = performance.now();
    while (k.satir < YUKSEKLIK_KENAR) {
      const z = k.yBasi.y + k.satir * koseAraligi;
      for (let i = 0; i < YUKSEKLIK_KENAR; i++) {
        yukseklikYeni[k.satir * YUKSEKLIK_KENAR + i] = THREE.DataUtils.toHalfFloat(yukseklik(k.yBasi.x + i * koseAraligi, z));
      }
      k.satir++;
      if (performance.now() - bas > KAYMA_BUTCESI_MS) return;
    }
    if (!k.engelHazir) {
      engelYeni.fill(0);
      k.liste = [...engelDaireleri, ...k.yollar];
      k.daireNo = 0;
      k.engelHazir = true;
    }
    while (k.daireNo < k.liste.length) {
      engelDaireYaz(engelYeni, k.basi, k.liste[k.daireNo]);
      k.daireNo++;
      if (performance.now() - bas > KAYMA_BUTCESI_MS) return;
    }
    // Hazir: hepsi ayni anda yayina alinir
    yukseklikVeri.set(yukseklikYeni);
    yukseklikBasi.copy(k.yBasi);
    pencereBasi.copy(k.basi);
    yollar = k.yollar;
    ezikDoldur(); // pencereBasi'ndan okur
    engelVeri.set(engelYeni);
    engelIs = null; // pencere degisti: yedek tampondaki is eski pencereye gore, yeni maske zaten guncel dairelerle yazildi
    yukseklikDokusu.needsUpdate = true;
    engelDokusu.needsUpdate = true;
    kayma = null;
  }

  function pencereyiTasi(x, z) {
    if (!kayma) {
      if (Math.abs(x - pencereBasi.x - PENCERE / 2) <= KAYMA_ESIGI &&
          Math.abs(z - pencereBasi.y - PENCERE / 2) <= KAYMA_ESIGI) return;
      kaymaBaslat(x, z);
    }
    kaymaIlerle();
  }

  yukseklikDoldur();
  ezikDoldur();
  engelDoldur();

  const malzeme = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.55,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  malzeme.defines.KAR_YOK = 1; // ot zemin gibi boyanmaz; kara gomulmesi bu dosyada (uKar, 1.8.4.2b)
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
        uniform vec2  uYukseklikBasi;
        uniform float uKoseAraligi;
        uniform float uYukseklikKenar;
        uniform vec2  uPencereBasi;
        uniform float uPencere;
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
        uniform float uKar;
        uniform float uKarKalinlik;

        varying float vKarYuk;
        varying float vKarKap;
        varying float vYerYuk;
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
          vec2 uv = ((xz - uYukseklikBasi) / uKoseAraligi + 0.5) / uYukseklikKenar;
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

          // Yakinlik: uzaklastikca kuculup kaybolur.
          float uzaklik = length(goreli);
          // Her yapragin kaybolma mesafesi farkli: toplu buyume/kuculme dalgasi olusmaz.
          float esik = kare * mix(0.26, 0.49, fract(iFaz * 0.159155));
          float yakinlik = 1.0 - smoothstep(esik - 1.5, esik, uzaklik);
          // GPU tasarrufu (fps-5): gorunmeyecek yaprak (tamamen kaybolmus ya da kamera gorusunun disinda) hesaplanmadan atilir.
          // Cikti ayni: bu yapraklarin olcegi zaten 0 ya da ekran disinda. Tum kose noktalari ayni yere gider = alani 0.
          float zemin = zeminYuksekligi(dunyaXZ) - 0.03; // hafif gom: arazi ucgenlerinden tasma olmasin
          bool at = yakinlik <= 0.0;
          if (!at) {
            vec4 gv = modelViewMatrix * vec4(dunyaXZ.x, zemin + 0.15, dunyaXZ.y, 1.0);
            float r = 1.0; // yaprak boyu + ruzgar yatmasi + ezilme payi (yaprak en cok ~0.3 m)
            float p00 = projectionMatrix[0][0];
            float p11 = projectionMatrix[1][1];
            at = (gv.z > r) || (abs(gv.x) * p00 - r * p00 > -gv.z + r) || (abs(gv.y) * p11 - r * p11 > -gv.z + r);
          }
          if (at) {
            gKonum = vec3(dunyaXZ.x, zemin, dunyaXZ.y);
            gNormal = vec3(0.0, 1.0, 0.0);
            vKarYuk = 0.0; vKarKap = 0.0; vYerYuk = 0.0; vT = 0.0; vRenk = 0.0; vHamle = 0.0;
            vCimDunya = gKonum;
            return;
          }

          // Orttu maskesi: yamalar halinde buyuyen cim.
          float n = katmanliGurultu(dunyaXZ * uMaskeOlcek + vec2(3.7, 9.1));
          float maske = mix(0.7, 1.0, smoothstep(uMaskeEsik - 0.1, uMaskeEsik + 0.1, n)); // asla 0 olmaz
          // Tasin altinda cim bitmez.
          vec2 pencereUv = (dunyaXZ - uPencereBasi) / uPencere;
          float pencereIci = step(0.0, min(pencereUv.x, pencereUv.y)) * step(max(pencereUv.x, pencereUv.y), 1.0);
          float engel = texture2D(uEngelHaritasi, pencereUv).r * pencereIci;
          float olcek = maske * yakinlik * (1.0 - smoothstep(0.46, 0.54, engel));

          // Kar (1.8.4.2b): zemindeki kar orutusuyle ayni gurultu (karortusu.js karGurultu, ShaderChunk.common'dan). Kar agirligi otu kisaltir,
          // karin altinda kalan kisim beyazlanir (fragment'ta), tamamen gomulen yaprak kaybolur, uzun yapraklarin ucu kardan cikar.
          float karKalinlik = 0.0;
          float karKapsama = 0.0;
          if (uKar > 0.002) {
            mat2 karD1 = mat2(0.8, -0.6, 0.6, 0.8);
            mat2 karD2 = mat2(0.36, 0.93, -0.93, 0.36);
            mat2 karD3 = mat2(-0.6, -0.8, 0.8, -0.6);
            float karG = 0.45 * karGurultu(karD1 * dunyaXZ * 0.35) + 0.30 * karGurultu(karD2 * dunyaXZ * 1.7 + 3.0) + 0.25 * karGurultu(karD3 * dunyaXZ * 7.0 - 9.0);
            float karD = uKar * 1.3 + (karG - 0.5) * 0.55;
            karKapsama = smoothstep(0.13, 0.21, karD);
            karKalinlik = uKarKalinlik * smoothstep(0.13, 1.1, karD);
          }
          float boy = uBoy * iBoy * olcek * mix(1.0, 0.62, karKapsama);
          boy *= smoothstep(karKalinlik * 0.7, karKalinlik * 1.15 + 0.001, boy);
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

          gKonum = vec3(dunyaXZ.x + pD.x + ruzgarKaymasi.x,
                        zemin + pD.y,
                        dunyaXZ.y + pD.z + ruzgarKaymasi.y);
          // Ezilme: ayak izine yakin yaprak yere yatar ve disa dogru devrilir.
          float ezme = texture2D(uEzikHaritasi, pencereUv).r * pencereIci;
          // Devrilme yonu yaprak basina sabit.
          vec2 itme = vec2(cos(iFaz), sin(iFaz));
          gKonum.y = mix(gKonum.y, zemin + 0.04 * t, ezme * 0.9);
          gKonum.xz += itme * ezme * boy * t * 0.8;
          // Tasa degen yapraklar tastan disa dogru egilir.
          if (engel > 0.05) {
            float adim = 0.15 / uPencere;
            vec2 egimYonu = vec2(
              texture2D(uEngelHaritasi, pencereUv + vec2(adim, 0.0)).r - texture2D(uEngelHaritasi, pencereUv - vec2(adim, 0.0)).r,
              texture2D(uEngelHaritasi, pencereUv + vec2(0.0, adim)).r - texture2D(uEngelHaritasi, pencereUv - vec2(0.0, adim)).r);
            gKonum.xz -= egimYonu / max(length(egimYonu), 0.001) * min(engel * 2.0, 1.0) * boy * t * t * 0.9;
          }
          gNormal = normalize(nD);
          vKarYuk = karKalinlik;
          vKarKap = karKapsama;
          vYerYuk = gKonum.y - zemin - 0.03;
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
        varying float vKarYuk;
        varying float vKarKap;
        varying float vYerYuk;
        `
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        vec3 cimRengi = mix(uRenkTaban, uRenkUc, vT);
        cimRengi *= mix(1.0 - uRenkVaryasyon, 1.0 + uRenkVaryasyon, vRenk);
        cimRengi *= mix(0.85, 1.0, smoothstep(0.0, 0.35, vT)); // tabanda hafif golge
        cimRengi *= 1.0 + 0.22 * vHamle * vT; // yatan otlar isigi yakalar
        // Kar (1.8.4.2b): karin altinda kalan alt kisim zemin karinin rengine (karortusu.js ile ayni) doner; uclar hafif kar tozlu
        vec3 karCimRengi = vec3(0.72, 0.76, 0.82) * 0.97;
        float karAlti = vKarYuk > 0.0005 ? 1.0 - smoothstep(vKarYuk - 0.012, vKarYuk + 0.012, vYerYuk) : 0.0;
        cimRengi = mix(cimRengi, karCimRengi, max(karAlti * 0.96, vKarKap * 0.16 * vT));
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
  malzeme.customProgramCacheKey = () => "bozkir-cim-v9";

  const mesh = new THREE.Mesh(geometri, malzeme);
  mesh.frustumCulled = false; // yapraklar gölgelendiricide yerleştiriliyor
  mesh.castShadow = false; // ince yapraklar: performans için gölge geçişinde yok
  mesh.receiveShadow = true;
  mesh.userData.tip = "cim";

  const sonIz = new THREE.Vector2(1e9, 1e9);

  // Ayagin altindaki hucreleri ezik olarak isaretler (hem karoya hem penceredeki dokuya).
  function izBirak(x, z) {
    const merkezI = Math.floor(x * 2);
    const merkezJ = Math.floor(z * 2);
    for (let j = merkezJ - 2; j <= merkezJ + 2; j++) {
      for (let i = merkezI - 2; i <= merkezI + 2; i++) {
        const uzaklik = Math.hypot((i + 0.5) / 2 - x, (j + 0.5) / 2 - z);
        const guc = Math.round(255 * (1 - THREE.MathUtils.smoothstep(uzaklik, 0.35, 0.9)));
        if (guc === 0) continue;
        const sutun = Math.floor(i / karoHucre), satir = Math.floor(j / karoHucre);
        const anahtar = sutun + "," + satir;
        let karo = ezikKarolari.get(anahtar);
        if (!karo) ezikKarolari.set(anahtar, (karo = new Uint8Array(karoHucre * karoHucre)));
        const sira = (j - satir * karoHucre) * karoHucre + (i - sutun * karoHucre);
        if (guc <= karo[sira]) continue;
        karo[sira] = guc;
        const dokuI = i - pencereBasi.x * 2, dokuJ = j - pencereBasi.y * 2;
        if (dokuI < 0 || dokuJ < 0 || dokuI >= ezikKenar || dokuJ >= ezikKenar) continue;
        ezikVeri[dokuJ * ezikKenar + dokuI] = guc;
        ezikDokusu.needsUpdate = true;
      }
    }
  }

  let temelGecirgenlik;

  return {
    mesh,
    // Taslar degisince yeniden cagrilir.
    engelAyarla,
    // Mevsim dongusu icin: butun ezik cimi dogrultur.
    mevsimYenile() {
      ezikKarolari.clear();
      ezikDoldur();
      sonIz.set(1e9, 1e9);
    },
    guncelle(kameraKonumu, zaman, kar = 0) {
      pencereyiTasi(kameraKonumu.x, kameraKonumu.z);
      if (engelIs) engelIsIlerle();
      if (Math.hypot(kameraKonumu.x - sonIz.x, kameraKonumu.z - sonIz.y) > 0.3) {
        sonIz.set(kameraKonumu.x, kameraKonumu.z);
        izBirak(sonIz.x, sonIz.y);
      }
      uniformlar.uZaman.value = zaman;
      uniformlar.uRuzgarGuc.value = RUZGAR_GUC * (1 + 1.3 * firtinaSeviye()); // 1.8.5.1: fırtınada esinti ve hamle çimi daha çok yatırır
      uniformlar.uHamleGuc.value = HAMLE_GUC * (1 + 0.8 * firtinaSeviye());
      uniformlar.uKar.value = kar; // karortusu.js seviyesi (0-1)
      uniformlar.uKameraXZ.value.set(kameraKonumu.x, kameraKonumu.z);
      uniformlar.uKameraKonum.value.copy(kameraKonumu);
      if (gunesIsigi) {
        uniformlar.uGunesYonu.value.copy(gunesIsigi.position).normalize();
        // Gece çim kendiliğinden parlamasın: arkadan ışık geçişi güneşin gücüne bağlı.
        temelGecirgenlik ??= uniformlar.uGecirgenlik.value;
        uniformlar.uGecirgenlik.value = temelGecirgenlik * (gunesIsigi.guc ?? 1);
      }
    },
    // Telefonda FPS düşükse: 0..1 arası oran verip yaprak sayısını azalt.
    yogunlukAyarla(oran) {
      geometri.instanceCount = Math.floor(toplamYaprak * THREE.MathUtils.clamp(oran, 0, 1));
    },
  };
}
