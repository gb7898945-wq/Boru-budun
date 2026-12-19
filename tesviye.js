// tesviye.js — YAPI ZEMİNİ HAZIRLIĞI (aşama 1.6.8)
// Bir yapının (otağ, ağıl, kurgan, demirci ocağı...) altını düzleyen ve çimi kaldıran GÖRÜNMEZ altyapı.
// Bu dosya ekranda hiçbir şey çizmez, THREE kullanmaz ve başka hiçbir dosyayı içe aktarmaz
// (böylece harita.js ile döngüsel yükleme olmaz). Yapıların kendisini Aşama 3 çizecek;
// o aşama yalnızca buraya bir "tesviye tanımı" ekler, gerisi (arazi, çim, bitki, taş, döküntü) kendiliğinden uyar.
//
// Bir tesviye alanı üç bölgeden oluşur (içten dışa):
//   1) taban   : yapının ayak izi + "pay" (varsayılan 1 m). Zemin tam düz, çim yok, sıkışmış çıplak toprak.
//   2) şev     : "gecis" metre genişliğinde yumuşak kazı/dolgu yamacı. Zemin doğal yüksekliğe yumuşakça döner
//                (fark büyükse şev kendiliğinden genişler, dik duvar olmaz). Toprak rengi şevin ilk yarısında solar.
//   3) doğal zemin
// Taban yüksekliği, ayak izinin içinden alınan örneklerin ortalamasıdır (kazı ile dolgu birbirine yakın kalır);
// istenirse "yukseklik" ile sabit bir değer verilebilir (ör. su kenarındaki bir yapı için).
//
// ÖNEMLİ: Tesviye tanımları dünya kurulmadan ÖNCE eklenmelidir (ana.js'te araziOlustur()'dan önce).
// Arazi, çim, bitki ve taşlar kurulurken bu alanları okur; sonradan eklenenler görünmez.
//
// Dışa açık:
//   tesviyeEkle(tanim)                    -> tesviye alanını kaydeder, kaydı döndürür
//       tanim: { ad, sekil: "daire" | "dikdortgen",
//                x, z,                    merkez (dünya)
//                yaricap,                 daire için (m)
//                en, boy, donus,          dikdörtgen için (m, m, radyan; en = yerel x, boy = yerel z)
//                pay = 1, gecis = 4,      isteğe bağlı (m)
//                yukseklik }              isteğe bağlı sabit taban yüksekliği (m)
//   tesviyeler()                          -> kayıtlı alanlar
//   tesviyeYukseklik(x, z, dogal, ornekle)-> harita.js'in yukseklik() fonksiyonu için: doğal yüksekliği düzlenmiş hale çevirir
//   tesviyeAgirligi(x, z)                 -> (x,z) noktasının hazırlanmış (çıplak, sıkışmış) zemin olma derecesi (0-1)
//   tesviyeIcinde(x, z, pay = 0)          -> nokta taban + pay içinde mi (taş vb. yerleşimi için)
//   tesviyeDaireleri(x0, z0, boy)         -> verilen kare pencerede çimin kalkacağı daireler (cim.js'e yolDaireleri üzerinden gider)
//   tesviyeKabaDaireleri()                -> her alan için tek büyük daire (bitki gibi tek seferlik yerleşimler için)
//   tesviyeYakinDaireleri(x, z, menzil)   -> menzildeki kaba daireler (döküntü gibi sürekli güncellenenler için)
//   tesviyeDenemesiKur()                  -> sınama alanları (adreste ?tesviye=dene varsa ana.js çağırır)

const liste = [];
let kabaDaireler = null;
let hedefBekleyen = false;

function duzgun(alt, ust, t) {
  const k = Math.min(1, Math.max(0, (t - alt) / (ust - alt)));
  return k * k * (3 - 2 * k);
}

export function tesviyeEkle(tanim) {
  const daireMi = tanim.sekil !== "dikdortgen";
  const alan = {
    ad: tanim.ad || "yapı",
    sekil: daireMi ? "daire" : "dikdortgen",
    x: tanim.x, z: tanim.z,
    yaricap: tanim.yaricap ?? 4,
    yarimEn: (tanim.en ?? 8) / 2,
    yarimBoy: (tanim.boy ?? 8) / 2,
    donus: tanim.donus ?? 0,
    pay: tanim.pay ?? 1,
    gecis: tanim.gecis ?? 4,
    hedef: tanim.yukseklik ?? null,   // taban yüksekliği (yoksa ilk kullanımda ayak izinden hesaplanır)
    sabitHedef: tanim.yukseklik != null,
    fark: 0,                          // ayak izindeki en büyük kazı/dolgu (m)
    gecisEtkin: null,                 // fark büyükse genişleyen şev genişliği
    daireListesi: null,
  };
  alan.cos = Math.cos(alan.donus);
  alan.sin = Math.sin(alan.donus);
  alan.kapsam = daireMi ? alan.yaricap : Math.hypot(alan.yarimEn, alan.yarimBoy);
  liste.push(alan);
  kabaDaireler = null;
  hedefBekleyen = true;
  return alan;
}

export function tesviyeler() {
  return liste;
}

// Ayak izinin kenarına olan işaretli uzaklık: içeride negatif, dışarıda pozitif.
function isaretliUzaklik(a, x, z) {
  const dx = x - a.x, dz = z - a.z;
  if (a.sekil === "daire") return Math.hypot(dx, dz) - a.yaricap;
  const u = Math.abs(dx * a.cos + dz * a.sin) - a.yarimEn;
  const v = Math.abs(-dx * a.sin + dz * a.cos) - a.yarimBoy;
  return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0);
}

const ORNEK_YONLERI = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// Taban yüksekliğini bulmak için ayak izinin içinden dokuz örnek noktası.
function ornekNoktalari(a) {
  const noktalar = [[a.x, a.z]];
  for (const [p, q] of ORNEK_YONLERI) {
    let u, v;
    if (a.sekil === "daire") {
      const n = Math.hypot(p, q);
      u = (p / n) * a.yaricap * 0.8;
      v = (q / n) * a.yaricap * 0.8;
    } else {
      u = p * a.yarimEn * 0.8;
      v = q * a.yarimBoy * 0.8;
    }
    noktalar.push([a.x + u * a.cos - v * a.sin, a.z + u * a.sin + v * a.cos]);
  }
  return noktalar;
}

// Henüz taban yüksekliği bulunmamış alanlar için doğal zemin yüksekliğinden hesap yapar.
function hedefleriHazirla(ornekle) {
  if (!hedefBekleyen) return;
  hedefBekleyen = false;
  for (const a of liste) {
    if (a.gecisEtkin != null) continue;
    const yukseklikler = ornekNoktalari(a).map(([x, z]) => ornekle(x, z));
    if (!a.sabitHedef) a.hedef = yukseklikler.reduce((t, y) => t + y, 0) / yukseklikler.length;
    a.fark = Math.max(...yukseklikler.map((y) => Math.abs(y - a.hedef)));
    // Fark büyükse şev genişler: dik duvar yerine yumuşak yamaç (en çok 12 m).
    a.gecisEtkin = Math.min(12, Math.max(a.gecis, 3 * a.fark));
  }
}

// harita.js'in yukseklik() fonksiyonu çağırır: dogal = tesviyesiz yükseklik, ornekle(x,z) = tesviyesiz yükseklik fonksiyonu.
export function tesviyeYukseklik(x, z, dogal, ornekle) {
  if (liste.length === 0) return dogal;
  hedefleriHazirla(ornekle);
  let y = dogal;
  for (const a of liste) {
    const dx = x - a.x, dz = z - a.z;
    const erim = a.kapsam + a.pay + a.gecisEtkin;
    if (dx * dx + dz * dz > erim * erim) continue;
    const w = 1 - duzgun(a.pay, a.pay + a.gecisEtkin, isaretliUzaklik(a, x, z));
    if (w > 0) y += (a.hedef - y) * w;
  }
  return y;
}

// Sıkışmış çıplak zemin derecesi: tabanda 1, şevin ilk yarısında yumuşakça 0'a iner.
export function tesviyeAgirligi(x, z) {
  let enBuyuk = 0;
  for (const a of liste) {
    const dx = x - a.x, dz = z - a.z;
    const erim = a.kapsam + a.pay + a.gecis * 0.5;
    if (dx * dx + dz * dz > erim * erim) continue;
    const w = 1 - duzgun(a.pay, a.pay + a.gecis * 0.5, isaretliUzaklik(a, x, z));
    if (w > enBuyuk) enBuyuk = w;
  }
  return enBuyuk;
}

export function tesviyeIcinde(x, z, pay = 0) {
  for (const a of liste) {
    const dx = x - a.x, dz = z - a.z;
    const erim = a.kapsam + a.pay + pay;
    if (dx * dx + dz * dz > erim * erim) continue;
    if (isaretliUzaklik(a, x, z) <= a.pay + pay) return true;
  }
  return false;
}

// Çimin kalkacağı alan: taban + pay + 0.4 m. Daire tek daire; dikdörtgen, kenarda küçük, içte büyük dairelerle kaplanır.
const KENAR_ADIMI = 0.7;  // kenar şeridindeki dairelerin aralığı (m)
const KENAR_YARICAP = 0.9;
function alanDaireleri(a) {
  if (a.daireListesi) return a.daireListesi;
  const sinir = a.pay + 0.4;
  const daireler = [];
  if (a.sekil === "daire") {
    daireler.push({ x: a.x, z: a.z, yaricap: a.yaricap + sinir });
  } else {
    // İç kısım: 2 m aralıklı büyük daireler (sd <= -1.5 olan merkezler; çevresine 2 m yarıçapla taşmaz).
    const yarimX = a.yarimEn + sinir + 1, yarimZ = a.yarimBoy + sinir + 1;
    for (let j = -Math.ceil(yarimZ / 2); j <= Math.ceil(yarimZ / 2); j++) {
      for (let i = -Math.ceil(yarimX / 2); i <= Math.ceil(yarimX / 2); i++) {
        const u = i * 2, v = j * 2;
        const x = a.x + u * a.cos - v * a.sin, z = a.z + u * a.sin + v * a.cos;
        if (isaretliUzaklik(a, x, z) <= -1.5) daireler.push({ x, z, yaricap: 2 });
      }
    }
    // Kenar şeridi: sık aralıklı küçük daireler (kenarın 3,5 m içinden sinir mesafesine kadar).
    const adet = Math.ceil(yarimX / KENAR_ADIMI), adetZ = Math.ceil(yarimZ / KENAR_ADIMI);
    for (let j = -adetZ; j <= adetZ; j++) {
      for (let i = -adet; i <= adet; i++) {
        const u = i * KENAR_ADIMI, v = j * KENAR_ADIMI;
        const x = a.x + u * a.cos - v * a.sin, z = a.z + u * a.sin + v * a.cos;
        const sd = isaretliUzaklik(a, x, z);
        if (sd > -3.5 && sd <= sinir - 0.5) daireler.push({ x, z, yaricap: KENAR_YARICAP });
      }
    }
  }
  a.daireListesi = daireler;
  return daireler;
}

export function tesviyeDaireleri(x0, z0, boy) {
  const sonuc = [];
  for (const a of liste) {
    const pay = a.kapsam + a.pay + 2;
    if (a.x + pay < x0 || a.x - pay > x0 + boy || a.z + pay < z0 || a.z - pay > z0 + boy) continue;
    for (const d of alanDaireleri(a)) {
      if (d.x + d.yaricap < x0 || d.x - d.yaricap > x0 + boy || d.z + d.yaricap < z0 || d.z - d.yaricap > z0 + boy) continue;
      sonuc.push(d);
    }
  }
  return sonuc;
}

export function tesviyeKabaDaireleri() {
  if (!kabaDaireler) kabaDaireler = liste.map((a) => ({ x: a.x, z: a.z, yaricap: a.kapsam + a.pay + 0.6 }));
  return kabaDaireler;
}

export function tesviyeYakinDaireleri(x, z, menzil) {
  const sonuc = [];
  for (const d of tesviyeKabaDaireleri()) {
    if (Math.hypot(d.x - x, d.z - z) <= menzil + d.yaricap) sonuc.push(d);
  }
  return sonuc;
}

// Sınama alanları: adreste ?tesviye=dene varsa üç alan kurulur (normal oyunda hiçbir şey eklenmez).
// zeminYuksekligi: harita.js'teki yukseklik (kurganın yükseltilmiş tabanı için). Konumlar kalıntı noktalarından,
// kül/tezek yığınlarından ve patikalardan uzak seçilmiştir; otağ ve ağıl eğimli yerlerdedir (kazı/dolgu görünsün diye).
export function tesviyeDenemesiKur(zeminYuksekligi) {
  const kurgan = { x: 9, z: 36 };
  tesviyeEkle({ ad: "Kurgan tabanı", sekil: "daire", x: kurgan.x, z: kurgan.z, yaricap: 2.6, gecis: 5, yukseklik: zeminYuksekligi(kurgan.x, kurgan.z) + 0.8 });
  tesviyeEkle({ ad: "Otağ tabanı", sekil: "daire", x: 66, z: -9, yaricap: 4.2 });
  tesviyeEkle({ ad: "Ağıl tabanı", sekil: "dikdortgen", x: -39, z: 60, en: 14, boy: 9, donus: 0.5, gecis: 5 });
  console.info("[tesviye] sınama alanları (x, z): Kurgan tabanı (9, 36), Otağ tabanı (66, -9), Ağıl tabanı (-39, 60)");
}
