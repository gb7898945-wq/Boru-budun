// Piksel orani (cizim cozunurlugu) - tek yerden okunur.
// Varsayilan: Math.min(devicePixelRatio, 2) (eskisiyle birebir ayni).
// A/B denemesi icin adrese ?piksel=1.5 (0.5 ile 3 arasi) eklenirse o deger kullanilir (saklanmaz).
// Parcacik boyutu hesaplari (ates, mesale, toz, kul/tezek) ayni degeri okur, boylece boyutlari ekranda ayni kalir.

const adresDegeri = Number(new URLSearchParams(location.search).get("piksel"));
const gecerli = Number.isFinite(adresDegeri) && adresDegeri >= 0.5 && adresDegeri <= 3;

export function pikselOrani() {
  return gecerli ? adresDegeri : Math.min(window.devicePixelRatio || 1, 2);
}
