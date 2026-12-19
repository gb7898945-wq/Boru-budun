// yasam.js — YAŞAM İZLERİ PLANI (aşama 1.6.7)
// Oba çevresinde insanların ve hayvanların bıraktığı izlerin GÖRÜNMEZ planı:
//   - çiğnenmiş zemin: obanın ortası çok, kenarı az ezilmiş (renk harita.js'te bolgeRengi'ne karışır)
//   - çimsiz yamalar: ezilen yerde çim yer yer kalkar (harita.js yolDaireleri üzerinden cim.js'e gider)
//   - kül yığınları ve tezek yığınlarının nerede duracağı (çizimi yasamizi.js yapar)
// Bu dosya ekranda hiçbir şey çizmez ve THREE kullanmaz.
//
// Döngüsel yükleme notu: harita.js bu dosyayı, bu dosya da harita.js'i içe aktarır.
// Bu yüzden harita.js'ten gelen fonksiyonlar yalnız fonksiyon gövdesinde (ilk çağrıda) kullanılır,
// dosya yüklenirken hiçbir şey çağrılmaz.
//
// Dışa açık:
//   yasamAgirligi(x, z)           -> (x,z) noktasının ezilmiş/çiğnenmiş olma derecesi (0-1)
//   yasamDaireleri(x0, z0, boy)   -> verilen kare pencerede çimsiz yamalar + yığınların daireleri (cim için)
//   yasamYerleri()                -> { kul: [...], tezek: [...] } yığın yerleşimi (her açılışta aynı)

import { OBA } from "./yerler.js";
import { yukseklik, yolAgirligi } from "./harita.js";

const CEKIRDEK_IC = 12;    // bu uzaklığa kadar (m) zemin en çok ezilmiş
const CEKIRDEK_DIS = 62;   // bu uzaklıktan sonra iz yok
const HUCRE = 3.5;         // çimsiz yamaların ızgara aralığı (m)

// kalinti.js'teki zorunlu kalıntı noktaları: yığınlar bunların üstüne kurulmaz.
const KALINTI_NOKTALARI = [[16, 8], [-11, 15], [9, -17], [-17, -9], [-26, 18], [24, -14]];

function duzgun(alt, ust, t) {
  const k = Math.min(1, Math.max(0, (t - alt) / (ust - alt)));
  return k * k * (3 - 2 * k);
}

function karistir(i, j, k) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
const sayi = (i, j, k) => karistir(i, j, k) / 4294967296;

function tohumluUretec(tohum) {
  let durum = tohum >>> 0;
  return () => {
    durum = (durum + 0x6d2b79f5) >>> 0;
    let t = Math.imul(durum ^ (durum >>> 15), durum | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function degerGurultusu(x, y, tuz) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const ux = x - x0, uy = y - y0;
  const sx = ux * ux * (3 - 2 * ux), sy = uy * uy * (3 - 2 * uy);
  const a = sayi(x0, y0, tuz), b = sayi(x0 + 1, y0, tuz);
  const c = sayi(x0, y0 + 1, tuz), d = sayi(x0 + 1, y0 + 1, tuz);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

// (x,z) noktasının çiğnenmişlik derecesi: oba ortasında yoğun, dışa doğru seyrelir; lekeli (düzensiz) dağılır.
export function yasamAgirligi(x, z) {
  const ddx = x - OBA.x, ddz = z - OBA.z;
  const d = Math.sqrt(ddx * ddx + ddz * ddz); // fps-3: hypot yerine sqrt (köşe başına çağrılır)
  if (d >= CEKIRDEK_DIS) return 0;
  const cekirdek = 1 - duzgun(CEKIRDEK_IC, CEKIRDEK_DIS, d);
  const leke = 0.5 * degerGurultusu(x * 0.11 + 3.1, z * 0.11 - 7.7, 21) + 0.5 * degerGurultusu(x * 0.31 - 1.7, z * 0.31 + 5.3, 22);
  return cekirdek * (0.55 + 0.45 * duzgun(0.25, 0.75, leke));
}

// ---- Kül ve tezek yığınlarının yerleşimi (ilk ihtiyaçta bir kez kurulur) ----
let yerlesim = null;

function uygunMu(x, z, oncekiler, aralik) {
  // patikanın üstüne ve kenarına kurulmaz (yığın yarıçapı + patika yarı genişliği payı)
  if (yolAgirligi(x, z) > 0.02) return false;
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI * 0.5;
    if (yolAgirligi(x + Math.cos(a) * 2.5, z + Math.sin(a) * 2.5) > 0.02) return false;
  }
  // dik yerde durmaz
  const h = yukseklik(x, z);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI * 0.5 + 0.4;
    if (Math.abs(yukseklik(x + Math.cos(a) * 1.5, z + Math.sin(a) * 1.5) - h) > 0.35) return false;
  }
  for (const [kx, kz] of KALINTI_NOKTALARI) if (Math.hypot(x - kx, z - kz) < 5) return false;
  for (const o of oncekiler) if (Math.hypot(x - o.x, z - o.z) < aralik) return false;
  return true;
}

function yigin(tur, adet, uzakAlt, uzakUst, tohum, oncekiler) {
  const liste = [];
  const r = tohumluUretec(tohum);
  for (let i = 0; i < adet; i++) {
    for (let deneme = 0; deneme < 14; deneme++) {
      const a = (i / adet) * Math.PI * 2 + (r() - 0.5) * 0.9 + deneme * 0.7;
      const uzaklik = uzakAlt + r() * (uzakUst - uzakAlt);
      const x = OBA.x + Math.cos(a) * uzaklik, z = OBA.z + Math.sin(a) * uzaklik;
      const tohumDeger = Math.floor(r() * 100000);
      const yaricap = tur === "kul" ? 0.9 + r() * 0.7 : 0.55 + r() * 0.25;
      const yaw = r() * Math.PI * 2;
      if (!uygunMu(x, z, oncekiler.concat(liste), 6)) continue;
      liste.push({
        tur, x, z, yaw, yaricap, tohum: tohumDeger,
        // çimin temizleneceği daire: kül kendi alanı + pay; tezekte etrafa saçılmış parçalar da içeride
        daireYaricapi: tur === "kul" ? yaricap + 0.7 : 2.0,
      });
      break;
    }
  }
  return liste;
}

export function yasamYerleri() {
  if (yerlesim) return yerlesim;
  const kul = yigin("kul", 7, 32, 58, 6701, []);
  const tezek = yigin("tezek", 9, 28, 62, 6702, kul);
  yerlesim = { kul, tezek };
  return yerlesim;
}

// Verilen kare pencere (x0,z0 köşe; boy kenar) için çimin kalkacağı daireler.
export function yasamDaireleri(x0, z0, boy) {
  const daireler = [];
  const yakin = OBA.x - CEKIRDEK_DIS, uzak = OBA.x + CEKIRDEK_DIS;
  const zYakin = OBA.z - CEKIRDEK_DIS, zUzak = OBA.z + CEKIRDEK_DIS;
  if (x0 + boy < yakin || x0 > uzak || z0 + boy < zYakin || z0 > zUzak) return daireler;

  // Çiğnenmiş yerde çim yer yer kalkar: ızgara hücresi başına en fazla bir yama; yoğunluk çiğnenmişliğe bağlı.
  const iBas = Math.floor(Math.max(x0, yakin) / HUCRE), iSon = Math.floor(Math.min(x0 + boy, uzak) / HUCRE);
  const jBas = Math.floor(Math.max(z0, zYakin) / HUCRE), jSon = Math.floor(Math.min(z0 + boy, zUzak) / HUCRE);
  for (let j = jBas; j <= jSon; j++) {
    for (let i = iBas; i <= iSon; i++) {
      const x = (i + 0.15 + sayi(i, j, 31) * 0.7) * HUCRE;
      const z = (j + 0.15 + sayi(i, j, 32) * 0.7) * HUCRE;
      const w = yasamAgirligi(x, z);
      if (sayi(i, j, 33) >= w * 0.8) continue;
      daireler.push({ x, z, yaricap: (0.8 + 1.4 * w) * (0.7 + 0.6 * sayi(i, j, 34)) });
    }
  }

  // Kül ve tezek yığınlarının altı çimsiz kalır.
  const y = yasamYerleri();
  for (const o of [...y.kul, ...y.tezek]) {
    if (o.x < x0 - 3 || o.x > x0 + boy + 3 || o.z < z0 - 3 || o.z > z0 + boy + 3) continue;
    daireler.push({ x: o.x, z: o.z, yaricap: o.daireYaricapi });
  }
  return daireler;
}
