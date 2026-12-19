// hava.js — hava durumu (1.8). Bu dosya durumu ve geçişleri yönetir; etkiyi gökyüzü, ışık ve sis dosyaları okur.
//
// 1.8.1 (bulutlu gökyüzü): tek bir sayı vardır, bulutluluk (0 = bulutsuz, 1 = tam kapalı). Bu sayı yumuşakça değişir.
// Sonraki alt başlıklar (yağmur, kar, sis, fırtına, zemin etkileri) aynı durum listesine yeni alanlar ekler.
//
// Çalışma: varsayılan OTOMATİK. Hava birkaç dakikada bir komşu duruma geçer (açık <-> parçalı <-> bulutlu <-> kapalı),
// geçiş ~40 sn sürer, ani sıçrama yoktur. Sol üstteki "Hava" düğmesi (ya da H tuşu) sırayla
// Otomatik -> Açık -> Parçalı -> Bulutlu -> Kapalı seçer; elle seçilen durum sabit kalır. Seçim saklanmaz (her açılışta otomatik).
// Adrese ?hava=acik / parcali / bulutlu / kapali eklenirse o durumda sabit açılır (otomatik: ?hava=otomatik).

// Durumlar: bulut = hedef bulutluluk
export const HAVA_DURUMLARI = [
  { anahtar: "acik", ad: "Açık", bulut: 0.16 },
  { anahtar: "parcali", ad: "Parçalı bulutlu", bulut: 0.45 },
  { anahtar: "bulutlu", ad: "Bulutlu", bulut: 0.75 },
  { anahtar: "kapali", ad: "Kapalı", bulut: 1.0 },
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
    // Otomatik -> Açık -> Parçalı -> Bulutlu -> Kapalı -> Otomatik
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
    const hedef = HAVA_DURUMLARI[dizin].bulut;
    const adim = dt / a.gecisSuresi;
    if (Math.abs(hedef - bulut) <= adim) bulut = hedef;
    else bulut += Math.sign(hedef - bulut) * adim;
  }

  return {
    guncelle,
    bulut: () => bulut,
    durumAdi: () => HAVA_DURUMLARI[dizin].ad,
  };
}
