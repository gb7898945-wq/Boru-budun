// yerler.js — DÜNYA PLANI (aşama 1.6.5)
// Obanın, otlakların ve su yerlerinin nerede olacağını belirleyen GÖRÜNMEZ plan.
// Ekranda hiçbir şey çizmez, sahneye bir şey eklemez; sonraki aşamalar (patika ağı, yaşam izleri,
// yapılar, hayvanlar, su, görevler) yerleri buradan okur.
//
// Gerçekçi kurallar (göçebe bozkır düzeni):
//   - Su, arazinin çukur yerlerinde toplanır: su yeri hücrenin en alçak noktasıdır (pınar ya da göl).
//   - Oba suya yakın kurulur: obanın en yakın suyu 200–450 m içindedir.
//   - Otlaklar suyun çevresinde, eğimi az, açık yerlerdedir; oba çevresinde de iki otlak vardır.
//   - Konumlar sabit tohumludur: her oyunda aynı yerdedir. Dünya sonsuzdur, plan hücre hücre üretilir.
//
// Dışa açık:
//   suYerleriHucre(i, j)         -> plan hücresindeki su yerleri (dere.js için)
//   OBA                          -> { x, z, yaricap, ad }
//   yerleriBul(x0, z0, x1, z1)   -> dikdörtgenle kesişen yerler
//   yerBul(x, z)                 -> noktanın içinde bulunduğu yer (su > oba > otlak) ya da null
//   enYakinYer(tur, x, z, enFazla) -> en yakın "su" | "otlak" | "oba" yeri ya da null
// Her yer: { tur: "oba"|"otlak"|"su", cesit?: "pinar"|"gol", ad, x, z, yaricap }

// Su/otlak yeri dere yatağından (dere.js) ÖNCE belirlenir; bu yüzden yatak oyulmamış zemin yüksekliği (planYuksekligi) kullanılır.
// (Yatak yokken yukseklik() ile aynı değeri verir; döngüye girmemek için ayrı tutulur.)
import { planYuksekligi as yukseklik } from "./harita.js";

const HUCRE = 600;           // plan hücresi (m)
const OBA_YARICAPI = 80;     // obanın kapladığı alan (zemin 60 m'ye kadar düzleştirilmiş, bkz. harita.js)
const OBA_BOSLUGU = 160;     // oba çevresinde rastgele su/otlak kurulmaz

export const OBA = { tur: "oba", ad: "Oba", x: 0, z: 0, yaricap: OBA_YARICAPI };

const SU_ADLARI = { pinar: ["Soğuk Pınar", "Ak Pınar", "Kız Pınarı", "Kaynar Pınar", "Taşlı Pınar"], gol: ["Kara Göl", "Gök Göl", "Yeşil Göl", "Uzun Göl", "Sığ Göl"] };
const OTLAK_ADLARI = ["Yaz Otlağı", "Kış Otlağı", "Sarı Otlak", "Uzun Yayla", "Ak Çayır", "Güz Otlağı", "Geniş Çayır"];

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

const uzaklik = (x, z, y) => Math.hypot(x - y.x, z - y.z);

// Bir noktanın çevresindeki eğim (60 m'lik çaprazlarda en büyük yükseklik farkı): düz yer = küçük sayı.
function egim(x, z) {
  const h = yukseklik(x, z);
  let en = 0;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    en = Math.max(en, Math.abs(yukseklik(x + Math.cos(a) * 60, z + Math.sin(a) * 60) - h));
  }
  return en;
}

function adSec(liste, r) { return liste[Math.floor(r() * liste.length)]; }

// ---- Obanın kendi suyu ve otlakları (sabit, oba merkezinden aranır) ----
function obaYakiniKur() {
  // Su: oba çevresindeki 200–450 m halkada en alçak nokta
  let su = null, enAlcak = Infinity;
  for (let d = 200; d <= 450; d += 25) for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI * 2, x = Math.cos(a) * d, z = Math.sin(a) * d, y = yukseklik(x, z);
    if (y < enAlcak) { enAlcak = y; su = { x, z }; }
  }
  const r = tohumluUretec(karistir(0, 0, 3));
  const cesit = "pinar";   // oba suyu: kalıcı, küçük ve temiz bir pınar
  const obaSu = { tur: "su", cesit, ad: adSec(SU_ADLARI[cesit], r), x: su.x, z: su.z, yaricap: 12 };

  // Otlaklar: oba çevresinde 280–560 m'de, suya yakın ve en düz iki yer (birbirinden ayrı yönlerde)
  const adaylar = [];
  for (let d = 280; d <= 560; d += 40) for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (uzaklik(x, z, obaSu) < 120) continue;   // suyun tam üstü otlak olmaz
    adaylar.push({ x, z, puan: egim(x, z) + Math.hypot(x - obaSu.x, z - obaSu.z) * 0.004 });
  }
  adaylar.sort((p, q) => p.puan - q.puan);
  const secilen = [];
  for (const a of adaylar) {
    if (secilen.every((s) => Math.hypot(s.x - a.x, s.z - a.z) > 380)) secilen.push(a);
    if (secilen.length === 2) break;
  }
  const otlaklar = secilen.map((s, i) => ({ tur: "otlak", ad: i === 0 ? "Yaz Otlağı" : "Kış Otlağı", x: s.x, z: s.z, yaricap: 170 + i * 30 }));
  return [obaSu, ...otlaklar];
}
// obaYakini, modül yüklenirken değil ilk gerçek ihtiyaçta kurulur: aksi halde harita.js'teki
// yukseklik() henüz tam hazır olmadan (harita.js -> patika.js -> yerler.js döngüsü yüzünden)
// çağrılır ve "Cannot access before initialization" hatasıyla tüm modül zinciri çöker.
let _obaYakini = null;
function obaYakiniGetir() {
  if (!_obaYakini) _obaYakini = obaYakiniKur();
  return _obaYakini;
}

// ---- Hücre planı (oba çevresi dışında kalan dünya) ----
const hucreler = new Map();   // "i,j" -> yer listesi

function hucreYerleri(i, j) {
  const anahtar = i + "," + j;
  let liste = hucreler.get(anahtar);
  if (liste) return liste;
  liste = [];
  const r = tohumluUretec(karistir(i, j, 21));
  const x0 = i * HUCRE, z0 = j * HUCRE, pay = 70;
  const uygun = (x, z) => Math.hypot(x, z) > OBA_BOSLUGU && obaYakiniGetir().every((y) => uzaklik(x, z, y) > y.yaricap + 60);

  // Su: hücrenin en alçak noktası
  let su = null;
  if (r() < 0.7) {
    const adim = (HUCRE - 2 * pay) / 10;
    let en = Infinity;
    for (let b = 0; b <= 10; b++) for (let a = 0; a <= 10; a++) {
      const x = x0 + pay + a * adim, z = z0 + pay + b * adim;
      if (!uygun(x, z)) continue;
      const y = yukseklik(x, z);
      if (y < en) { en = y; su = { x, z }; }
    }
    if (su) {
      const cesit = r() < 0.65 ? "pinar" : "gol";
      const yaricap = cesit === "pinar" ? 9 + r() * 7 : 35 + r() * 50;
      su = { tur: "su", cesit, ad: adSec(SU_ADLARI[cesit], r), x: su.x, z: su.z, yaricap };
      liste.push(su);
    }
  }

  // Otlak: su varsa çevresinde, yoksa hücrenin içinde; en düz adaylardan biri
  if (r() < 0.8) {
    let en = null, enPuan = Infinity;
    for (let k = 0; k < 8; k++) {
      let x, z;
      if (su) {
        const a = r() * Math.PI * 2, d = 160 + r() * 200;
        x = su.x + Math.cos(a) * d; z = su.z + Math.sin(a) * d;
      } else {
        x = x0 + pay + r() * (HUCRE - 2 * pay); z = z0 + pay + r() * (HUCRE - 2 * pay);
      }
      if (!uygun(x, z) || (su && uzaklik(x, z, su) < su.yaricap + 80)) continue;
      const puan = egim(x, z);
      if (puan < enPuan) { enPuan = puan; en = { x, z }; }
    }
    if (en) liste.push({ tur: "otlak", ad: adSec(OTLAK_ADLARI, r), x: en.x, z: en.z, yaricap: 150 + r() * 130 });
  }
  hucreler.set(anahtar, liste);
  return liste;
}

// Verilen plan hücresindeki su yerleri (pınar/göl); obanın kendi suyu, bulunduğu hücreye eklenir. (dere.js okur, 1.10.2)
export function suYerleriHucre(i, j) {
  const liste = hucreYerleri(i, j).filter((y) => y.tur === "su");
  const obaSu = obaYakiniGetir()[0];
  if (Math.floor(obaSu.x / HUCRE) === i && Math.floor(obaSu.z / HUCRE) === j) liste.push(obaSu);
  return liste;
}

function komsuYerler(x, z, uzak) {
  const i0 = Math.floor((x - uzak) / HUCRE), i1 = Math.floor((x + uzak) / HUCRE);
  const j0 = Math.floor((z - uzak) / HUCRE), j1 = Math.floor((z + uzak) / HUCRE);
  const liste = [OBA, ...obaYakiniGetir()];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) liste.push(...hucreYerleri(i, j));
  return liste;
}

// Dikdörtgenle kesişen yerler (daire - dikdörtgen).
export function yerleriBul(x0, z0, x1, z1) {
  const pay = 400;   // yarıçap payı: komşu hücreden taşan daireler de gelsin
  return komsuYerler((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2 + pay).filter((y) => {
    const dx = Math.max(x0 - y.x, 0, y.x - x1), dz = Math.max(z0 - y.z, 0, y.z - z1);
    return Math.hypot(dx, dz) <= y.yaricap;
  });
}

const ONCELIK = { su: 0, oba: 1, otlak: 2 };

// Noktanın içinde bulunduğu yer: su, oba, otlak sırasıyla; hiçbirinde değilse null.
export function yerBul(x, z) {
  let en = null;
  for (const y of komsuYerler(x, z, 500)) {
    if (uzaklik(x, z, y) > y.yaricap) continue;
    if (!en || ONCELIK[y.tur] < ONCELIK[en.tur]) en = y;
  }
  return en;
}

// Verilen türden en yakın yer (merkezine göre); enFazla metre içinde yoksa null.
export function enYakinYer(tur, x, z, enFazla = 1500) {
  let en = null, enUzak = enFazla;
  for (const y of komsuYerler(x, z, enFazla)) {
    if (y.tur !== tur) continue;
    const d = uzaklik(x, z, y);
    if (d <= enUzak) { enUzak = d; en = y; }
  }
  return en;
}
