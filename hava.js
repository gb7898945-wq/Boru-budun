// hava.js — hava durumu (1.8). Bu dosya durumu ve geçişleri yönetir; etkiyi gökyüzü, ışık ve sis dosyaları okur.
//
// 1.8.1 (bulutlu gökyüzü): bulutluluk (0 = bulutsuz, 1 = tam kapalı). 1.8.2 (sis ve pus): pus seviyesi (0 = normal, 1 = yoğun sis).
// 1.8.3 (yağmur): yağmur şiddeti (0 = yok, 1 = sağanak). 1.8.4 (kar): kar şiddeti (0 = yok, 1 = yoğun kar). Hepsi yumuşakça değişir. Sonraki alt başlıklar (fırtına, zemin etkileri) aynı durum listesine yeni alanlar ekler.
//
// Çalışma: varsayılan OTOMATİK. Hava birkaç dakikada bir komşu duruma geçer (açık <-> parçalı <-> bulutlu <-> kapalı <-> yağmurlu <-> fırtınalı <-> karlı <-> sisli),
// geçiş ~40 sn sürer, ani sıçrama yoktur. Sol üstteki "Hava" düğmesi (ya da H tuşu) sırayla
// Otomatik -> Açık -> Parçalı -> Bulutlu -> Kapalı -> Yağmurlu -> Fırtınalı -> Karlı -> Sisli seçer; elle seçilen durum sabit kalır. Seçim saklanmaz (her açılışta otomatik).
// Adrese ?hava=acik / parcali / bulutlu / kapali / yagmurlu / firtinali / karli / sisli eklenirse o durumda sabit açılır (otomatik: ?hava=otomatik).

// Durumlar: bulut = hedef bulutluluk (0-1); sis = hedef pus seviyesi (0-1; 1.8.2): 0 normal hava, 1 yoğun sis;
// yagmur = hedef yağmur şiddeti (0-1; 1.8.3): 0 yok, 1 sağanak (yagmur.js okur).
// kar = hedef kar şiddeti (0-1; 1.8.4): 0 yok, 1 yoğun kar (kar.js okur).
// firtina = hedef fırtına şiddeti (0-1; 1.8.5): rüzgâr gücü (ruzgar.js `firtinaAyarla`, `ana.js` her karede yazar), gökyüzü koyulaşır. Yazılmamışsa 0.
// Pus seviyesi küçük sayılarla yetinir: 0,16 bile bulutlu bir günün puslu uzaklığını verir (sis.js'te üstel eğri uygulanır).
export const HAVA_DURUMLARI = [
  { anahtar: "acik", ad: "Açık", bulut: 0.16, sis: 0, yagmur: 0, kar: 0 },
  { anahtar: "parcali", ad: "Parçalı bulutlu", bulut: 0.45, sis: 0.03, yagmur: 0, kar: 0 },
  { anahtar: "bulutlu", ad: "Bulutlu", bulut: 0.75, sis: 0.09, yagmur: 0, kar: 0 },
  { anahtar: "kapali", ad: "Kapalı", bulut: 1.0, sis: 0.16, yagmur: 0, kar: 0 },
  { anahtar: "yagmurlu", ad: "Yağmurlu", bulut: 1.0, sis: 0.3, yagmur: 1.0, kar: 0 },
  { anahtar: "firtinali", ad: "Fırtınalı", bulut: 1.0, sis: 0.45, yagmur: 1.0, kar: 0, firtina: 1.0 },
  { anahtar: "karli", ad: "Karlı", bulut: 1.0, sis: 0.22, yagmur: 0, kar: 1.0 },
  { anahtar: "sisli", ad: "Sisli", bulut: 0.9, sis: 1.0, yagmur: 0, kar: 0 },
];

// Ayarlar (denerken buradan oynanır)
export const HAVA_AYAR = {
  gecisSuresi: 40, // bir durumdan ötekine yumuşak geçiş (saniye)
  otomatikEnAz: 90, // otomatikte bir durumda kalma süresi (saniye): en az
  otomatikEnCok: 240, // ... en çok
  baslangic: "acik", // oyun ilk açıldığında (otomatik modda)
};

export function havaOlustur() {
  const a = HAVA_AYAR;
  let dizin = Math.max(0, HAVA_DURUMLARI.findIndex((d) => d.anahtar === a.baslangic));
  let otomatik = true;
  const adres = new URLSearchParams(location.search).get("hava");
  if (adres && adres !== "otomatik") {
    const i = HAVA_DURUMLARI.findIndex((d) => d.anahtar === adres);
    if (i >= 0) { dizin = i; otomatik = false; }
  }
  let bulut = HAVA_DURUMLARI[dizin].bulut; // şu anki (yumuşatılmış) değer
  let sis = HAVA_DURUMLARI[dizin].sis;
  let yagmur = HAVA_DURUMLARI[dizin].yagmur;
  let kar = HAVA_DURUMLARI[dizin].kar;
  let firtina = HAVA_DURUMLARI[dizin].firtina || 0;
  let kalan = a.otomatikEnAz + Math.random() * (a.otomatikEnCok - a.otomatikEnAz);

  // ---- Düğme (AO ve Işıma düğmelerinin altında) ----
  const dugme = document.createElement("button");
  dugme.style.cssText = "position:fixed;left:12px;top:calc(100px + env(safe-area-inset-top,0px));z-index:12;" +
    "padding:8px 12px;border:0;border-radius:10px;background:rgba(0,0,0,.45);color:#fff;font:14px system-ui,sans-serif;" +
    "touch-action:none;user-select:none;";
  document.body.appendChild(dugme);
  function dugmeYaz() {
    dugme.textContent = "Hava: " + (otomatik ? "otomatik · " : "") + HAVA_DURUMLARI[dizin].ad;
  }
  function sonrakiSecim() {
    // Otomatik -> Açık -> Parçalı -> Bulutlu -> Kapalı -> Yağmurlu -> Fırtınalı -> Karlı -> Sisli -> Otomatik
    if (otomatik) { otomatik = false; dizin = 0; }
    else if (dizin < HAVA_DURUMLARI.length - 1) dizin++;
    else { otomatik = true; kalan = a.otomatikEnAz; }
    dugmeYaz();
  }
  dugme.addEventListener("click", sonrakiSecim);
  addEventListener("keydown", (o) => { if (o.code === "KeyH" && !o.repeat) sonrakiSecim(); });
  dugmeYaz();

  function guncelle(gecen) {
    const dt = Math.min(gecen, 0.1);
    if (otomatik) {
      kalan -= dt;
      if (kalan <= 0) {
        // komşu duruma geç (uçlarda tek yön); aynı yerde kalmaz
        if (dizin === 0) dizin = 1;
        else if (dizin === HAVA_DURUMLARI.length - 1) dizin = dizin - 1;
        else dizin += Math.random() < 0.5 ? -1 : 1;
        kalan = a.otomatikEnAz + Math.random() * (a.otomatikEnCok - a.otomatikEnAz);
        dugmeYaz();
      }
    }
    // Hedefe sabit hızla yaklaş (en uzak geçiş = gecisSuresi); sonra yumuşat
    const adim = dt / a.gecisSuresi;
    const yaklas = (simdi, hedef) => (Math.abs(hedef - simdi) <= adim ? hedef : simdi + Math.sign(hedef - simdi) * adim);
    bulut = yaklas(bulut, HAVA_DURUMLARI[dizin].bulut);
    sis = yaklas(sis, HAVA_DURUMLARI[dizin].sis);
    yagmur = yaklas(yagmur, HAVA_DURUMLARI[dizin].yagmur);
    kar = yaklas(kar, HAVA_DURUMLARI[dizin].kar);
    firtina = yaklas(firtina, HAVA_DURUMLARI[dizin].firtina || 0);
  }

  return {
    guncelle,
    bulut: () => bulut,
    sis: () => sis,
    yagmur: () => yagmur,
    kar: () => kar,
    firtina: () => firtina,
    durumAdi: () => HAVA_DURUMLARI[dizin].ad,
  };
}
