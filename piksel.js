// Piksel orani (cizim cozunurlugu) - tek yerden okunur ve cihaza gore OTOMATIK ayarlanir (piksel-2).
// Baslangic: Math.min(devicePixelRatio, 2) (eski gorunum). Kare suresi olculur:
//   cihaz rahatsa cozunurluk adim adim yukselir (ekranin kendi cozunurlugune, en cok 3x),
//   zorlanirsa adim adim duser, ama ALT SINIRIN (eski gorunum, 2x) altina asla inmez (goruntu bozulmasin).
// ?piksel=1.5 (0.5-3) eklenirse o deger sabit kullanilir, otomatik ayar kapanir.
// Parcacik boyutu hesaplari ayni degeri okur, boylece boyutlar ekranda ayni kalir.

export const PIKSEL_AYAR = {
  enAz: 2,        // eski gorunum: bunun altina inilmez
  enCok: 3,
  adim: 0.25,
  pikselButcesi: 8.3e6,   // bellek siniri (~4K)
  yavasMs: 42,            // ortalama kare bundan uzunsa (24 FPS alti) dusur
  hizliMs: 35,            // bundan kisaysa (28 FPS ustu) yukseltmeyi dene
  pencereMs: 3000,
  isinmaMs: 15000,        // acilista uzak arazi yuklenirken karar verme
};

const adresDegeri = Number(new URLSearchParams(location.search).get("piksel"));
const sabit = Number.isFinite(adresDegeri) && adresDegeri >= 0.5 && adresDegeri <= 3;
const ANAHTAR = "bozkir-piksel-tavan";   // ekran karti coktuyse hatirlanan tavan

function sinirlar() {
  const dpr = window.devicePixelRatio || 1;
  let kayitli = 0;
  try { kayitli = Number(localStorage.getItem(ANAHTAR)) || 0; } catch (e) { /* depo yoksa gec */ }
  let ust = Math.min(dpr, PIKSEL_AYAR.enCok,
    Math.sqrt(PIKSEL_AYAR.pikselButcesi / (innerWidth * innerHeight)));
  if (kayitli > 0) ust = Math.min(ust, kayitli);
  ust = Math.max(ust, Math.min(dpr, 1));
  return { alt: Math.min(ust, PIKSEL_AYAR.enAz), ust };
}

let oran = 0;

export function pikselOrani() {
  if (sabit) return adresDegeri;
  if (!oran) oran = Math.min(window.devicePixelRatio || 1, 2, sinirlar().ust);
  if (!(oran > 0)) oran = Math.min(window.devicePixelRatio || 1, 2);
  return oran;
}

export function pikselAyarlayici(olusturucu) {
  if (sabit) return { kare() {}, boyut() {} };
  let onceki = 0, basla = 0, toplam = 0, sayi = 0;
  const yasak = new Map();   // basarisiz olan seviye -> { bitis, sure }

  function uygula(yeni) {
    oran = yeni;
    olusturucu.setPixelRatio(oran);   // ao/bloom/parcaciklar her karede yeni boyutu okur
  }

  olusturucu.domElement.addEventListener("webglcontextlost", (olay) => {
    olay.preventDefault();
    try { localStorage.setItem(ANAHTAR, String(Math.max(1, oran - 2 * PIKSEL_AYAR.adim))); } catch (e) { /* gec */ }
    setTimeout(() => location.reload(), 1500);
  });

  return {
    boyut() {   // ekran donunce / pencere degisince
      const s = sinirlar();
      uygula(Math.min(Math.max(pikselOrani(), s.alt), s.ust));
      toplam = sayi = 0;
    },
    kare(simdi = performance.now()) {
      const d = simdi - onceki;
      onceki = simdi;
      if (!basla) basla = simdi;
      // sekme degisimi ve tek tuk takilmalar karari etkilemesin
      if (simdi - basla < PIKSEL_AYAR.isinmaMs || d > 120 || document.hidden) return;
      toplam += d; sayi++;
      if (toplam < PIKSEL_AYAR.pencereMs) return;
      const ort = toplam / sayi;
      toplam = sayi = 0;
      const { alt, ust } = sinirlar();
      if (ort > PIKSEL_AYAR.yavasMs && oran > alt + 0.001) {
        const sure = Math.min((yasak.get(oran)?.sure || 30000) * 2, 600000);
        yasak.set(oran, { bitis: simdi + sure, sure });
        uygula(Math.max(alt, oran - PIKSEL_AYAR.adim));
      } else if (ort < PIKSEL_AYAR.hizliMs && oran < ust - 0.001) {
        const yeni = Math.min(ust, oran + PIKSEL_AYAR.adim);
        const tahmin = ort * (0.5 + 0.5 * (yeni / oran) ** 2);   // surenin ~yarisi piksele bagli
        if (tahmin < PIKSEL_AYAR.yavasMs && !(yasak.get(yeni)?.bitis > simdi)) uygula(yeni);
      }
    },
  };
}
