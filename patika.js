// patika.js — PATİKA AĞI PLANI (aşama 1.6.6)
// Obadan suya, otlaklara ve çevredeki (1.6.5'teki dünya planından gelen) yerlere uzanan,
// kıvrılarak giden toprak patikaların görünmez planı. harita.js'teki eski iki sabit yol
// (hâlâ "ana yol" olarak duruyor) hiçbir gerçek yere bağlı değildi; bu dosya her gerçek
// yere (su, otlak, yakın hücrelerdeki uzak yerler) obadan birer patika çeker.
// Ekranda hiçbir şey çizmez; harita.js kendi yolAgirligi/yolDaireleri'nde bu dosyanınkiyle
// birleştirir, böylece diğer tüm dosyalar (ayakizi.js, yuzey.js, kazma.js vb.) hiçbir
// değişiklik yapmadan otomatik olarak yeni patikaları da görür.
//
// Dışa açık:
//   yolAgirligi(x, z)         -> (x,z) noktasının bu patika ağına göre yol olma derecesi (0-1)
//   yolDaireleri(x0, z0, boy) -> verilen kare pencereden geçen patikalar boyunca daireler (çim temizliği için)

import { OBA, yerleriBul } from "./yerler.js";

const YOL_IC = 1.2;        // tam toprak yarı genişliği (m) — harita.js'teki ana yollarla aynı
const YOL_DIS = 3.0;       // çayıra karıştığı yarı genişlik (m)
const AG_YARICAPI = 900;   // bu mesafedeki yerlere kadar patika çekilir; ötesi sonraki bir alt başlıkta genişletilir

function duzgun(alt, ust, t) {
  const k = Math.min(1, Math.max(0, (t - alt) / (ust - alt)));
  return k * k * (3 - 2 * k);
}

function karistir(i, j, k) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
function tohumluUretec(tohum) {
  let durum = tohum >>> 0;
  return () => {
    durum = (durum + 0x6d2b79f5) >>> 0;
    let t = Math.imul(durum ^ (durum >>> 15), durum | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Obadan verilen yere uzanan, hafifçe kıvrılan tek bir patika.
// Uçlarda (oba kapısında ve varılan yerde) kıvrım söner, patika düz girer/çıkar.
function patikaKur(bit, tohum) {
  const dx = bit.x - OBA.x, dz = bit.z - OBA.z;
  const uzunluk = Math.hypot(dx, dz) || 1;
  const ux = dx / uzunluk, uz = dz / uzunluk;   // oba -> yer birim yönü
  const nx = -uz, nz = ux;                      // buna dik birim yön
  const r = tohumluUretec(tohum);
  const f1 = 0.014 + r() * 0.01, f2 = 0.045 + r() * 0.02;
  const a1 = 9 + r() * 6, a2 = 3 + r() * 3;
  const faz1 = r() * Math.PI * 2, faz2 = r() * Math.PI * 2;
  const sonSolma = (t) => duzgun(0, 0.12, t / uzunluk) * duzgun(0, 0.12, 1 - t / uzunluk);
  const kivrim = (t) => (a1 * Math.sin(t * f1 + faz1) + a2 * Math.sin(t * f2 + faz2)) * sonSolma(t);
  return { ux, uz, nx, nz, uzunluk, kivrim };
}

// Patika ağı yalnız ilk gerçek ihtiyaçta kurulur (yerler.js'in kendi planını oluştururken
// bu dosyaya geri dönmemesi için — bkz. harita.js'teki anaYolAgirligi notu).
let ag = null;
function agGetir() {
  if (ag) return ag;
  const yerler = yerleriBul(OBA.x - AG_YARICAPI, OBA.z - AG_YARICAPI, OBA.x + AG_YARICAPI, OBA.z + AG_YARICAPI)
    .filter((y) => y.tur !== "oba")
    .filter((y) => Math.hypot(y.x - OBA.x, y.z - OBA.z) <= AG_YARICAPI + y.yaricap)
    .filter((y) => Math.hypot(y.x - OBA.x, y.z - OBA.z) > OBA.yaricap + 40); // obayla iç içe geçen yer yok
  ag = yerler.map((y) => patikaKur(y, karistir(Math.round(y.x), Math.round(y.z), 7)));
  return ag;
}

// Eğriye yaklaşık dik uzaklık (oba merkezli doğrultuda).
function egriUzakligi(p, x, z) {
  const dx = x - OBA.x, dz = z - OBA.z;
  let t = dx * p.ux + dz * p.uz;
  if (t < -20 || t > p.uzunluk + 20) return Infinity; // patikanın epey dışında, hiç ilgilenme
  t = Math.max(0, Math.min(p.uzunluk, t));
  const kayma = dx * p.nx + dz * p.nz;
  return Math.abs(kayma - p.kivrim(t));
}

export function yolAgirligi(x, z) {
  let enYakin = Infinity;
  for (const p of agGetir()) enYakin = Math.min(enYakin, egriUzakligi(p, x, z));
  return 1 - duzgun(YOL_IC, YOL_DIS, enYakin);
}

export function yolDaireleri(x0, z0, boy) {
  const daireler = [];
  for (const p of agGetir()) {
    for (let t = 0; t <= p.uzunluk; t += 0.6) {
      const x = OBA.x + p.ux * t + p.nx * p.kivrim(t);
      const z = OBA.z + p.uz * t + p.nz * p.kivrim(t);
      if (x < x0 - 2 || x > x0 + boy + 2 || z < z0 - 2 || z > z0 + boy + 2) continue;
      daireler.push({ x, z, yaricap: 1.3 });
    }
  }
  return daireler;
}
