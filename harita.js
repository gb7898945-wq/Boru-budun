// harita.js — ARAZİ / HARİTA (v3, aşama 1/5: bölge bölge zemin)
// Dış dosya/heightmap resmi yok: yükseklik ve doku tamamen koddan,
// basit bir "değer gürültüsü" (value noise) ile üretiliyor.
// yukseklik(x,z) başka dosyalardan da çağrılabilir (örn. bir nesneyi
// zemine oturtmak için) — bu yüzden ayrıca dışa aktarılıyor.

import * as THREE from "three";
import { yolAgirligi as planYolAgirligi, yolDaireleri as planYolDaireleri } from "./patika.js";
import { yasamAgirligi, yasamDaireleri } from "./yasam.js";
import { tesviyeYukseklik, tesviyeAgirligi, tesviyeAltToprak, tesviyeDaireleri } from "./tesviye.js";
import { dereOyugu, dereDeger, dereDaireleri } from "./dere.js"; // 1.10.2.1: kurumuş dere yatağı oyuğu; 1.10.2.2: yatak zemini (kum/çakıl) ve çimsiz taban

function tohumluRastgele(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function degerGurultusu(x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const yumusat = (t) => t * t * (3 - 2 * t);
  const a = tohumluRastgele(x0, y0);
  const b = tohumluRastgele(x0 + 1, y0);
  const c = tohumluRastgele(x0, y0 + 1);
  const d = tohumluRastgele(x0 + 1, y0 + 1);
  const ux = yumusat(fx), uy = yumusat(fy);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function katmanliGurultu(x, y, katmanSayisi = 4) {
  let toplam = 0, genlik = 1, frekans = 1, maksGenlik = 0;
  for (let i = 0; i < katmanSayisi; i++) {
    toplam += degerGurultusu(x * frekans, y * frekans) * genlik;
    maksGenlik += genlik;
    genlik *= 0.5;
    frekans *= 2;
  }
  return toplam / maksGenlik;
}

// Dünya koordinatında (x,z) için zemin yüksekliği.
// Geniş düzlükler ile engebeli tepelik alanlar, ufak tümsekler; obası düzce, patikalar hafif çökük.
// Yapı altları (tesviye.js, 1.6.8) bu doğal yükseklikten sonra düzlenir: bkz. aşağıdaki yukseklik().
function tabanYukseklik(x, z) {
  const genis = katmanliGurultu(x * 0.012, z * 0.012, 4);
  const ince = katmanliGurultu(x * 0.08, z * 0.08, 2);
  const obaUzagi = duzgun(15, 60, Math.sqrt(x * x + z * z)); // fps-3: hypot yerine sqrt
  const engebe = duzgun(0.4, 0.65, katmanliGurultu(x * 0.006 + 12.3, z * 0.006 - 4.7, 2)) * obaUzagi;
  const yol = anaYolAgirligi(x, z);
  const tumsek = duzgun(0.62, 0.85, degerGurultusu(x * 0.11 - 19.4, z * 0.11 + 27.8));
  return 5
    + (genis - 0.5) * (4.5 + 4.5 * engebe)
    + ((ince - 0.5) * (0.3 + 0.7 * engebe) + tumsek * 0.45 * obaUzagi) * (1 - yol)
    - 0.15 * yol;
}

// Dere yatağı oyulmamış zemin (1.10.2.1): yerler.js su yerlerini ve dere.js yatak izini bunun üstünde arar (döngüye girmemek için).
export function planYuksekligi(x, z) {
  return tabanYukseklik(x, z);
}

// Doğal yükseklik = taban yükseklik - kurumuş dere yatağı oyuğu (dere.js; yatak yoksa 0, değer eskisiyle birebir aynı).
// 1.10.2.5 (geçit): yatağı kesen yolda oyuk azalır (yol ağırlığı x GECIT_PAYI kadar), yani yol yatağı doldurulmuş bir geçit gibi aşar.
// Yatak yoksa (oyuk 0) değer eskisiyle birebir aynı; yol ağırlığı yalnız yatağın içinde hesaplanır (ucuz). Yerler planı planYuksekligi'ni kullandığı için döngü olmaz.
const GECIT_PAYI = 0.85;
function dogalYukseklik(x, z) {
  const oyuk = dereOyugu(x, z);
  if (oyuk <= 0) return tabanYukseklik(x, z);
  return tabanYukseklik(x, z) - oyuk * (1 - GECIT_PAYI * yolAgirligi(x, z));
}

// Oyunun gördüğü zemin yüksekliği: doğal yükseklik + yapı altlarının düzlenmesi (tesviye.js).
// Tesviye alanı yoksa doğal yüksekliği aynen verir. Başka dosyalar yalnız bunu çağırır.
export function yukseklik(x, z) {
  return tesviyeYukseklik(x, z, dogalYukseklik(x, z), dogalYukseklik);
}

// ---- Bölgeler: çayır, kuru bozkır, çıplak toprak, çakıl (yumuşak geçişli) ----
// Bölge rengi köşe rengi olarak araziye verilir; zemin dokusu yalnız ince detay (nötr gri) taşır.
// kazma.js aynı bolgeRengi'ni kullanır, böylece kazılan kare çevresiyle aynı renkte kalır.
function duzgun(alt, ust, t) {
  const k = Math.min(1, Math.max(0, (t - alt) / (ust - alt)));
  return k * k * (3 - 2 * k);
}

const renkOlustur = (r, g, b) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
const RENK_CAYIR = renkOlustur(84, 100, 44);
const RENK_KURU = renkOlustur(150, 134, 80);
const RENK_CIPLAK = renkOlustur(124, 94, 64);
const RENK_CAKIL = renkOlustur(136, 130, 120);
const RENK_CIGNENMIS = renkOlustur(112, 92, 62); // oba çevresinde ezilmiş, sertleşmiş, tezekli toprak (1.6.7)
const RENK_TESVIYE = renkOlustur(126, 100, 70);  // yapı altında düzlenmiş, çimi kaldırılmış, sıkışmış çıplak toprak (1.6.8)
const RENK_KUM = renkOlustur(190, 164, 118);     // kurumuş dere yatağı tabanında açık, ince kum (1.10.2.2)
const RENK_ALT_TOPRAK = renkOlustur(176, 146, 104); // yapı tabanının kazı duvarında açığa çıkan açık alt toprak (1.6.8)
// Zemin dokusu nötr (ortalama ~0.69 doğrusal parlaklık) olduğu için köşe rengi bununla bölünür.
const DOKU_DUZELTME = 1 / 0.69;

const bolgeGecici = { kuru: 0, ciplak: 0, cakil: 0, kum: 0, dereKilli: 0 };
const DERE_KILLI_PAY = 0.65; // 1.10.2.3: yatağın kum payının ne kadarı aslında ince/killi (kuruyunca çatlar)
const dereGecici = { oyuk: 0, agirlik: 0, dis: 0 };

// ---- Patikalar: obada kesişen iki eski ana yol + 1.6.6'da plana (su/otlak/uzak yerler) bağlanan yeni ağ ----
const RENK_YOL = renkOlustur(146, 116, 80);
const YOL_IC = 1.2;  // tam toprak yarı genişliği (m)
const YOL_DIS = 3.0; // çayıra karıştığı yarı genişlik (m)
const kivrim1 = (x) => 14 * Math.sin(x * 0.022) + 6 * (Math.sin(x * 0.057 + 1.3) - Math.sin(1.3));
const kivrim2 = (z) => 18 * (Math.sin(z * 0.017 + 2) - Math.sin(2)) + 5 * Math.sin(z * 0.063);

// Eğriye yaklaşık dik uzaklık.
function egriUzakligi(kivrim, t, deger) {
  const egim = (kivrim(t + 0.5) - kivrim(t - 0.5));
  return Math.abs(deger - kivrim(t)) / Math.sqrt(1 + egim * egim); // fps-3: hypot yerine sqrt (aynı sonuç, daha hızlı)
}

// İki eski ana yolun ağırlığı: kendi içinde tamamlanmış, yerler.js'e muhtaç değil.
// yukseklik() yalnız bunu kullanır — zemin çökmesi hesaplanırken plana bağlı patika ağına
// (patika.js) başvurulmaz, çünkü yerler.js'nin kendisi de en alçak noktayı ararken
// yukseklik()'i çağırıyor; döngüye (harita.js -> patika.js -> yerler.js -> harita.js)
// girmemek için zemin şekli hep bu basit/sabit yollara göre belirlenir.
function anaYolAgirligi(x, z) {
  const uzaklik = Math.min(egriUzakligi(kivrim1, x, z), egriUzakligi(kivrim2, z, x));
  return 1 - duzgun(YOL_IC, YOL_DIS, uzaklik);
}

// (x,z) noktasının yol olma derecesi (0 = yol değil, 1 = yolun ortası):
// iki eski ana yol + obadan suya/otlaklara/yakın yerlere uzanan yeni patika ağının (patika.js) birleşimi.
export function yolAgirligi(x, z) {
  return Math.max(anaYolAgirligi(x, z), planYolAgirligi(x, z));
}

// Verilen kare pencereden geçen yol boyunca daireler (çimi yoldan uzak tutmak için): ana yollar + patika ağı
// + oba çevresindeki çiğnenmiş çimsiz yamalar ve kül/tezek yığınlarının altı (yasam.js, 1.6.7)
// + yapı zeminlerinin (tesviye.js, 1.6.8) çimsiz tabanı.
export function yolDaireleri(x0, z0, boy) {
  const daireler = [];
  for (let t = 0; t <= boy; t += 0.6) {
    daireler.push({ x: x0 + t, z: kivrim1(x0 + t), yaricap: 1.3 });
    daireler.push({ x: kivrim2(z0 + t), z: z0 + t, yaricap: 1.3 });
  }
  return [...daireler, ...planYolDaireleri(x0, z0, boy), ...yasamDaireleri(x0, z0, boy), ...tesviyeDaireleri(x0, z0, boy), ...dereDaireleri(x0, z0, boy)];
}

// (x,z) için kuru bozkır / çıplak toprak / çakıl ağırlıkları (0-1). Kalan yer çayırdır.
export function bolgeAgirliklari(x, z, hedef = {}) {
  const kurakGurultu = katmanliGurultu(x * 0.014 + 31.7, z * 0.014 - 17.3, 3);
  const toprakGurultu = katmanliGurultu(x * 0.020 - 53.1, z * 0.020 + 9.4, 3);
  const cakilGurultu = katmanliGurultu(x * 0.022 + 71.3, z * 0.022 + 43.9, 3);
  // Oba çevresi (başlangıç noktası) çayır kalır.
  const obaYakini = 1 - duzgun(18, 45, Math.sqrt(x * x + z * z)); // fps-3: hypot yerine sqrt
  hedef.kuru = duzgun(0.44, 0.57, 1 - kurakGurultu) * (1 - 0.85 * obaYakini);
  hedef.ciplak = duzgun(0.55, 0.67, toprakGurultu) * (1 - 0.9 * obaYakini);
  hedef.cakil = duzgun(0.56, 0.68, cakilGurultu) * (1 - 0.9 * obaYakini);
  hedef.kum = 0;
  hedef.dereKilli = 0;
  // Kurumuş dere yatağı (1.10.2.2): tabanda ince kum, dış kıvrımda ve lekeler halinde çakıl; açılmış yamaçta çıplak toprak.
  const d = dereDeger(x, z, dereGecici);
  if (d.oyuk > 0.002) {
    const yamac = duzgun(0.03, 0.4, d.oyuk);
    const leke = 0.5 + 0.5 * Math.sin(x * 0.21 + z * 0.17) * Math.sin(x * 0.13 - z * 0.29);
    const cakilPay = Math.min(1, 0.05 + 0.5 * d.dis + 0.35 * leke);
    const taban = d.agirlik, dereCakil = taban * cakilPay;
    hedef.kum = taban * (1 - cakilPay);
    hedef.cakil = hedef.cakil * (1 - dereCakil) + 0.92 * dereCakil;
    hedef.kuru *= 1 - 0.9 * yamac;
    hedef.ciplak = Math.max(hedef.ciplak, 0.75 * yamac) * Math.max(0, 1 - 0.9 * hedef.kum - 0.9 * dereCakil);
    // 1.10.2.3: ic kivrim ve tabanda (dis ~ 0, yani disi kum sayilan payin icinde) kumun bir kismi aslinda ince silt/kil;
    // dis kivrimda (cakil agir basar) killi pay dusuk kalir. Bu, camurYatkinligi'nde kumun catlagi bastirmasini oranla azaltir.
    hedef.dereKilli = hedef.kum * DERE_KILLI_PAY;
  }
  return hedef;
}

// Çamura yatkınlık (0-1; 1.8.3.4): yağmurdan bağımsız, zeminin ne kadar killi/çiğnenmiş olduğu. Çıplak toprak, patika, oba çevresinin çiğnenmiş
// yeri ve yapı tabanı çamurlaşır; kuru bozkır az, çayır hiç; çakıl su süzdüğü için çok az. Girdiler bölge/yol/yaşam/tesviye ağırlıklarıdır.
export function camurYatkinligi(bolge, yol, yasam, tesviye) {
  // 1.10.2.3: dere yatağının iç kıvrımı ve tabanındaki kumun bir kısmı killi (dereKilli); o pay kumun çamuru/çatlağı
  // bastırmasından MUAF tutulur (saf kum/çakıl su süzer, killi kısım kuruyunca çatlar) ve doğrudan eğilime eklenir.
  const dereKilli = bolge.dereKilli || 0;
  const y = 0.95 * bolge.ciplak + 0.25 * bolge.kuru + 0.9 * yol + 0.6 * yasam + 0.9 * tesviye + 0.9 * dereKilli;
  const kumBaskisi = Math.max(0, (bolge.kum || 0) - dereKilli);
  return Math.min(1, y) * (1 - 0.7 * bolge.cakil) * (1 - 0.85 * kumBaskisi); // kum su süzer, çamur olmaz (1.10.2.2)
}

// (x,z) için köşe/zemin rengi (doğrusal renk uzayı, doku düzeltmesi dahil). hedef: THREE.Color
// camurHedef (isteğe bağlı, { yatkinlik }): aynı ağırlıklardan çamura yatkınlık da yazılır (arazi ve uzak parçalar köşe niteliği olarak kullanır).
// (1.8.3.5) Su birikintisi yatkinligi: hedef.cukur = cevredeki 3,5 m halkanin ortalama yuksekligi - noktanin yuksekligi (m, pozitif = cukur),
// hedef.egim = yerel egim (yukseklik farki / mesafe). birikinti.js'in `birik` kose niteligi bunlardan yazilir.
export function suCukurlugu(x, z, hedef) {
  const R = 3.5, D = R * 0.70710678;
  const h0 = yukseklik(x, z);
  const halka = (yukseklik(x + R, z) + yukseklik(x - R, z) + yukseklik(x, z + R) + yukseklik(x, z - R) +
    yukseklik(x + D, z + D) + yukseklik(x + D, z - D) + yukseklik(x - D, z + D) + yukseklik(x - D, z - D)) / 8;
  hedef.cukur = halka - h0;
  const egimX = yukseklik(x + 1, z) - yukseklik(x - 1, z), egimZ = yukseklik(x, z + 1) - yukseklik(x, z - 1);
  hedef.egim = Math.sqrt(egimX * egimX + egimZ * egimZ) / 2; // fps-3: hypot yerine sqrt
  return hedef;
}

export function bolgeRengi(x, z, hedef, camurHedef) {
  const a = bolgeAgirliklari(x, z, bolgeGecici);
  const yasam = yasamAgirligi(x, z), yol = yolAgirligi(x, z), tesviye = tesviyeAgirligi(x, z);
  hedef.copy(RENK_CAYIR).lerp(RENK_KURU, a.kuru).lerp(RENK_CIPLAK, a.ciplak).lerp(RENK_CAKIL, a.cakil).lerp(RENK_KUM, 0.92 * a.kum);
  const degisim = 0.88 + 0.24 * katmanliGurultu(x * 0.05 + 5.5, z * 0.05 - 8.2, 2);
  hedef.lerp(RENK_CIGNENMIS, 0.8 * yasam);
  hedef.lerp(RENK_YOL, 0.92 * yol);
  hedef.lerp(RENK_TESVIYE, 0.8 * tesviye);
  hedef.lerp(RENK_ALT_TOPRAK, 0.7 * tesviyeAltToprak(x, z));
  if (camurHedef) camurHedef.yatkinlik = camurYatkinligi(a, yol, yasam, tesviye);
  return hedef.multiplyScalar(degisim * DOKU_DUZELTME);
}

function araziDokusuUret() {
  const boyut = 512;
  const tuval = document.createElement("canvas");
  tuval.width = tuval.height = boyut;
  const ctx = tuval.getContext("2d");
  const goruntu = ctx.createImageData(boyut, boyut);
  // Nötr gri doku: renk bölgeden (köşe rengi) gelir, doku yalnız ince açık/koyu detay verir.
  for (let y = 0; y < boyut; y++) {
    for (let x = 0; x < boyut; x++) {
      const i = (y * boyut + x) * 4;
      const t = Math.max(0, Math.min(1, katmanliGurultu(x * 0.08, y * 0.08, 3)));
      const kaba = tohumluRastgele((x >> 2) + (y >> 2) * 131, 21) - 0.5; // 4 px kesek lekesi
      const ince = tohumluRastgele(i >> 2, 22) - 0.5;                     // piksel tanesi
      const gri = 196 + 40 * t + 14 * kaba + 22 * ince;
      goruntu.data[i] = goruntu.data[i + 1] = goruntu.data[i + 2] = gri;
      goruntu.data[i + 3] = 255;
    }
  }
  ctx.putImageData(goruntu, 0, 0);
  // Ot cizgileri (eski): hepsi ayni yone egik 6000 boyali cizgi, 512 px doku 40x40 tekrarlandigi icin
  // zeminde yapay cizik gibi gorunuyordu. 1.11.1a: VARSAYILAN KAPALI (telefonda onaylandi).
  // A/B icin adreste ?doku=eski varsa eski cizgiler yeniden cizilir.
  const cizgiAcik = new URLSearchParams(location.search).get("doku") === "eski";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < (cizgiAcik ? 6000 : 0); i++) {
    const x = tohumluRastgele(i, 1) * boyut, y = tohumluRastgele(i, 2) * boyut;
    ctx.strokeStyle = tohumluRastgele(i, 3) < 0.6 ? "rgba(255,255,255,0.30)" : "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (tohumluRastgele(i, 4) - 0.5) * 8, y - 4 - tohumluRastgele(i, 5) * 8);
    ctx.stroke();
  }
  // Ufak taneler (kum/çakıl kırıntısı): her bölgede hafif görünür.
  for (let i = 0; i < 3500; i++) {
    const x = tohumluRastgele(i, 11) * boyut, y = tohumluRastgele(i, 12) * boyut;
    const r = 0.6 + Math.pow(tohumluRastgele(i, 14), 3) * 2.4;           // cogu kum, azi kesek
    const e = r * (0.6 + tohumluRastgele(i, 15) * 0.4), aci = tohumluRastgele(i, 16) * Math.PI;
    const ton = tohumluRastgele(i, 13);
    const parca = (kay, renk) => {
      ctx.fillStyle = renk;
      ctx.beginPath();
      ctx.ellipse(x + kay, y + kay, r, e, aci, 0, Math.PI * 2);
      ctx.fill();
    };
    parca(r * 0.55, "rgba(0,0,0,0.22)");                                   // altindaki golge
    parca(0, ton < 0.5 ? "rgba(235,232,225,0.28)" : "rgba(95,90,84,0.24)"); // tanenin kendisi
  }
  const doku = new THREE.CanvasTexture(tuval);
  doku.wrapS = doku.wrapT = THREE.RepeatWrapping;
  doku.repeat.set(40, 40);
  doku.colorSpace = THREE.SRGBColorSpace;
  doku.anisotropy = 8; // egik bakista uzak zemin bulaniklasmasin
  return doku;
}

// genislik/derinlik: dünya birimi (metre gibi düşünülebilir).
// segment: mobil FPS bütçesi için 160 seçildi (161x161 köşe, ~51k üçgen,
// tek çizim çağrısı). Telefonda FPS düşükse HARITA.md'deki nota bakıp
// bu sayıyı düşürün.
export function araziOlustur({ genislik = 300, derinlik = 300, segment = 160 } = {}) {
  const geometri = new THREE.PlaneGeometry(genislik, derinlik, segment, segment);
  geometri.rotateX(-Math.PI / 2);

  const pozisyon = geometri.attributes.position;
  for (let i = 0; i < pozisyon.count; i++) {
    const x = pozisyon.getX(i);
    const z = pozisyon.getZ(i);
    pozisyon.setY(i, yukseklik(x, z));
  }
  geometri.computeVertexNormals();

  // Bölge renkleri köşe rengi olarak yazılır (çayır / kuru bozkır / çıplak toprak / çakıl).
  const renkler = new Float32Array(pozisyon.count * 3);
  const camurlar = new Float32Array(pozisyon.count); // çamura yatkınlık (1.8.3.4; camur.js okur)
  const gecici = new THREE.Color();
  const birikler = new Float32Array(pozisyon.count * 2); // su birikintisi: cukurluk, egim (1.8.3.5; birikinti.js okur)
  const birikSonuc = { cukur: 0, egim: 0 };
  const camurSonuc = { yatkinlik: 0 };
  for (let i = 0; i < pozisyon.count; i++) {
    suCukurlugu(pozisyon.getX(i), pozisyon.getZ(i), birikSonuc);
    birikler[i * 2] = birikSonuc.cukur;
    birikler[i * 2 + 1] = birikSonuc.egim;
    bolgeRengi(pozisyon.getX(i), pozisyon.getZ(i), gecici, camurSonuc);
    renkler[i * 3] = gecici.r;
    renkler[i * 3 + 1] = gecici.g;
    renkler[i * 3 + 2] = gecici.b;
    camurlar[i] = camurSonuc.yatkinlik;
  }
  geometri.setAttribute("color", new THREE.BufferAttribute(renkler, 3));
  geometri.setAttribute("camur", new THREE.BufferAttribute(camurlar, 1));
  geometri.setAttribute("birik", new THREE.BufferAttribute(birikler, 2));

  const malzeme = new THREE.MeshStandardMaterial({
    map: araziDokusuUret(),
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geometri, malzeme);
  mesh.receiveShadow = true;
  mesh.userData.tip = "arazi";
  return mesh;
}
