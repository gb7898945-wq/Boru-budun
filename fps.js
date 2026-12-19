// fps.js — FPS VE TAKILMA GÖSTERGESİ (fps-2)
// Amaç: telefonda "takılma" olduğunda nedeni ayırt edebilmek.
//   FPS        : son ~1 sn'deki kare sayısı
//   kare       : ortalama kare süresi (ms)
//   en kötü    : son 5 sn'nin en uzun karesi (ms) ve o karedeki JS / çizim süresi
//   takılma    : son 5 sn'de 50 ms'yi aşan kare sayısı
//   JS         : o karedeki oyun mantığı süresi (güncellemeler)
//   çizim      : render + AO + bloom komutlarının işlemci süresi
// Yorum: kare süresi uzun ama JS ve çizim küçükse yük ekran kartında ya da tarayıcıdadır (çöp toplama, ekran kartı bekleme).
// JS büyükse yük oyun mantığındadır; çizim büyükse çizim komutları/gölgelendirici derlemesi.
//
// Kullanım (ana.js):
//   const fps = fpsOlustur();
//   döngü başında: fps.kareBasla();   render'dan hemen önce: fps.mantikBitti();   en sonda: fps.kareBitti();
// Açma/kapama: P tuşu; adrese ?fps=kapali eklenirse hiç kurulmaz (varsayılan: açık).
// Gösterge dokunmayı engellemez (pointer-events: none), alt ortadadır.

const PENCERE_MS = 5000;     // en kötü kare ve takılma sayısı için pencere
const YAZI_ARALIGI_MS = 500; // yazı bu aralıkla yenilenir (her karede DOM yazılmaz)
const TAKILMA_MS = 50;       // bundan uzun kare "takılma" sayılır
const KAPASITE = 900;        // pencerede en çok kare (180 FPS x 5 sn)

export function fpsOlustur() {
  const kapali = new URLSearchParams(location.search).get("fps") === "kapali";
  if (kapali) return { kareBasla() {}, mantikBitti() {}, kareBitti() {}, acikMi: () => false };

  const kutu = document.createElement("div");
  kutu.style.cssText =
    "position:fixed;left:50%;transform:translateX(-50%);bottom:max(8px,env(safe-area-inset-bottom));" +
    "font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;color:#d8ffd0;background:rgba(0,0,0,0.5);" +
    "padding:4px 8px;border-radius:6px;white-space:pre;text-align:center;pointer-events:none;z-index:11;";
  kutu.textContent = "FPS ...";
  document.body.appendChild(kutu);

  let acik = true;
  addEventListener("keydown", (olay) => {
    if (olay.repeat || olay.code !== "KeyP") return;
    acik = !acik;
    kutu.style.display = acik ? "block" : "none";
  });

  // Halka tampon: her kare için başlangıç zamanı, kare süresi, JS süresi, çizim süresi (ayırma yok)
  const zaman = new Float64Array(KAPASITE);
  const sure = new Float32Array(KAPASITE);
  const jsSuresi = new Float32Array(KAPASITE);
  const cizimSuresi = new Float32Array(KAPASITE);
  let yaz = 0, say = 0;

  let tOnceki = 0, tBasla = 0, tMantik = 0;
  let sonJs = 0, sonCizim = 0, sonYazi = 0;

  function kaydet(t, d, js, cizim) {
    zaman[yaz] = t; sure[yaz] = d; jsSuresi[yaz] = js; cizimSuresi[yaz] = cizim;
    yaz = (yaz + 1) % KAPASITE;
    if (say < KAPASITE) say++;
  }

  function yenile(simdi) {
    let kare1sn = 0, toplam = 0;
    let enKotu = 0, enKotuJs = 0, enKotuCizim = 0, takilma = 0;
    for (let k = 0; k < say; k++) {
      const i = (yaz - 1 - k + KAPASITE) % KAPASITE;
      if (simdi - zaman[i] > PENCERE_MS) break;
      if (sure[i] > enKotu) { enKotu = sure[i]; enKotuJs = jsSuresi[i]; enKotuCizim = cizimSuresi[i]; }
      if (sure[i] > TAKILMA_MS) takilma++;
      if (simdi - zaman[i] <= 1000) { kare1sn++; toplam += sure[i]; }
    }
    if (kare1sn === 0) return;
    const ort = toplam / kare1sn;
    const fps = Math.round(1000 / Math.max(0.1, ort));
    kutu.textContent =
      "FPS " + fps + "   kare " + ort.toFixed(1) + " ms\n" +
      "en kötü " + enKotu.toFixed(0) + " ms (JS " + enKotuJs.toFixed(1) + ", çizim " + enKotuCizim.toFixed(1) + ")   takılma " + takilma + "\n" +
      "JS " + sonJs.toFixed(1) + " ms   çizim " + sonCizim.toFixed(1) + " ms";
    // Takılma varsa renk uyarır
    kutu.style.color = fps < 30 ? "#ffb4a8" : fps < 50 ? "#ffe9a0" : "#d8ffd0";
  }

  return {
    acikMi: () => acik,
    kareBasla() {
      tBasla = performance.now();
      if (tOnceki > 0) {
        const d = tBasla - tOnceki;
        // Sekme arka plandayken/dönüşte oluşan çok uzun aralıklar takılma sayılmaz
        if (d < 1000) kaydet(tBasla, d, sonJs, sonCizim);
      }
      tOnceki = tBasla;
      if (acik && tBasla - sonYazi >= YAZI_ARALIGI_MS) { sonYazi = tBasla; yenile(tBasla); }
    },
    mantikBitti() {
      tMantik = performance.now();
      sonJs = tMantik - tBasla;
    },
    kareBitti() {
      sonCizim = performance.now() - tMantik;
    },
  };
}
