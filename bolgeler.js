// bolgeler.js — ADLI BÖLGELER (aşama 1.6.1)
// Dünya sonsuz olduğu için bölgeler elle çizilmez: her ~300 m'lik karenin içinde sabit bir "merkez nokta"
// vardır ve bir yer, hangi merkez noktaya en yakınsa o bölgenin içindedir (Voronoi). Merkez noktalar ve adlar
// hücre numarasından türetilir: her açılışta aynı yerde aynı ad vardır.
// Oyuncu yeni bir bölgeye girince adı ekranda kısa süre görünür (üst orta, kendiliğinden kaybolur).
//
// Dışa açık (sonraki alt başlıklar için): bolgeBul(x, z) -> { ad, merkezX, merkezZ, anahtar }
//                                         bolgeHucreleri(x0, z0, x1, z1) -> merkez noktası bu dikdörtgenin içinde olan bölgeler (mini harita adları için)
//
// Kullanım (ana.js içinde):
//   const bolgeler = bolgelerOlustur();
//   döngüde: bolgeler.guncelle(kamera.position, gecen);

import { dereDeger } from "./dere.js"; // 1.10.2.5: yatağa girince küçük bildirim

const HUCRE = 300;        // bölge boyu (m), merkez haritayla aynı
const GECIS_PAYI = 10;    // yeni bölgeye geçiş için gereken derinlik (m): sınırda gidip gelince ad titremez
const KONTROL_ARALIGI = 0.25;  // saniye; her karede değil, dörtte bir saniyede bir bakılır
const GORUNME_SURESI = 4.5;    // adın ekranda kalma süresi (s)
const YATAK_GIRIS = 0.5;       // 1.10.2.5: yatak tabanı ağırlığı bunu aşınca yatağa girdi sayılır
const YATAK_CIKIS = 0.15;      // bunun altına inince çıktı sayılır (sınırda titremesin)
const YATAK_BEKLEME = 40;      // aynı bildirim en erken bu kadar saniye sonra yeniden çıkar
const YATAK_SURESI = 3.2;      // bildirimin ekranda kalma süresi (s)

// Deterministik sayı (hücre numarasından)
const karma = (i, j, k) => {
  const n = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

// Ad kaynakları (Göktürk / bozkır teması)
const OZEL_ADLAR = [
  "Ötüken", "Kögmen", "Orhun", "Selenge", "Tola", "Yenisey", "Altun", "Bumın", "İstemi", "Kürşad",
  "Bilge", "Tonyukuk", "Çölge", "Ülgen", "Umay", "Tengri", "Börü", "Tamga", "Kengü", "Kutluk",
  "Irkıl", "Aşina", "Tuğ", "Yağma", "Basmıl", "Karluk", "Çigil", "Türgiş", "Tarduş", "Oğuz",
];
const SIFATLAR = [
  "Kök", "Kızıl", "Boz", "Ak", "Kara", "Yağız", "Altın", "Kutlu", "Uzun", "Yalçın",
  "Ulu", "Çiğ", "Alaca", "Sarı", "Yaşıl",
];
// sıfatlı biçim: "Kızıl Yazı"; özel adlı biçim (izafet): "Ötüken Yazısı"
const YERLER = [
  ["Yazı", "Yazısı"], ["Yalın", "Yalını"], ["Otlak", "Otlağı"], ["Yaylak", "Yaylağı"],
  ["Kır", "Kırı"], ["Düz", "Düzü"], ["Bayır", "Bayırı"], ["Sırt", "Sırtı"], ["Etek", "Etekleri"],
];

function adUret(i, j) {
  const yer = YERLER[Math.floor(karma(i, j, 21) * YERLER.length)];
  if (karma(i, j, 22) < 0.5) {
    return OZEL_ADLAR[Math.floor(karma(i, j, 23) * OZEL_ADLAR.length)] + " " + yer[1];
  }
  return SIFATLAR[Math.floor(karma(i, j, 24) * SIFATLAR.length)] + " " + yer[0];
}

// Hücre önbelleği: yalnızca bakılan hücreler üretilir
const hucreler = new Map();
function hucreAl(i, j) {
  const anahtar = i + "," + j;
  let h = hucreler.get(anahtar);
  if (!h) {
    h = {
      anahtar,
      ad: adUret(i, j),
      merkezX: (i + 0.2 + karma(i, j, 11) * 0.6) * HUCRE,   // hücrenin ortasına yakın, tam ortada değil
      merkezZ: (j + 0.2 + karma(i, j, 12) * 0.6) * HUCRE,
    };
    hucreler.set(anahtar, h);
  }
  return h;
}

// (x, z) noktasının bölgesi: dokuz komşu hücrenin merkez noktalarından en yakın olanı.
export function bolgeBul(x, z) {
  const i0 = Math.floor(x / HUCRE), j0 = Math.floor(z / HUCRE);
  let en = null, enUzak = Infinity;
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
    const h = hucreAl(i, j), d = Math.hypot(h.merkezX - x, h.merkezZ - z);
    if (d < enUzak) { enUzak = d; en = h; }
  }
  return en;
}

// Dikdörtgen içinde merkez noktası bulunan bölgeler (mini haritada ad yazmak için).
// Merkez noktası hücrenin içinde kaldığı için yalnızca dikdörtgenin hücreleri taranır.
export function bolgeHucreleri(x0, z0, x1, z1) {
  const liste = [];
  const i0 = Math.floor(x0 / HUCRE), i1 = Math.floor(x1 / HUCRE);
  const j0 = Math.floor(z0 / HUCRE), j1 = Math.floor(z1 / HUCRE);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const h = hucreAl(i, j);
    if (h.merkezX >= x0 && h.merkezX <= x1 && h.merkezZ >= z0 && h.merkezZ <= z1) liste.push(h);
  }
  return liste;
}

function mesafe(h, x, z) { return Math.hypot(h.merkezX - x, h.merkezZ - z); }

// ---- Ekran yazısı: kodla kurulan, tıklamayı engellemeyen, kendiliğinden kaybolan başlık ----
function yaziKur() {
  const kutu = document.createElement("div");
  kutu.style.cssText =
    "position:fixed;left:0;right:0;top:14%;text-align:center;pointer-events:none;z-index:12;" +
    "opacity:0;transition:opacity 1.2s ease;";
  const ad = document.createElement("div");
  ad.style.cssText =
    "display:inline-block;padding:0 1.2em;font:600 clamp(20px,5.2vw,34px) Georgia,'Times New Roman',serif;" +
    "letter-spacing:.14em;text-transform:uppercase;color:#f2e6c9;" +
    "text-shadow:0 1px 3px rgba(0,0,0,.85),0 0 18px rgba(0,0,0,.55);";
  const cizgi = document.createElement("div");
  cizgi.style.cssText =
    "width:min(46vw,260px);height:1px;margin:.55em auto 0;" +
    "background:linear-gradient(90deg,transparent,#d9c89a,transparent);box-shadow:0 1px 4px rgba(0,0,0,.7);";
  kutu.append(ad, cizgi);
  document.body.appendChild(kutu);
  return { kutu, ad };
}

// Yatak bildirimi: bölge adından küçük, altında, aynı üslupta.
function yatakYaziKur() {
  const kutu = document.createElement("div");
  kutu.style.cssText =
    "position:fixed;left:0;right:0;top:calc(14% + 4.4em);text-align:center;pointer-events:none;z-index:12;" +
    "opacity:0;transition:opacity 1s ease;font:600 clamp(11px,2.8vw,15px) Georgia,'Times New Roman',serif;" +
    "letter-spacing:.18em;text-transform:uppercase;color:#e6d7ae;" +
    "text-shadow:0 1px 3px rgba(0,0,0,.85),0 0 14px rgba(0,0,0,.55);";
  kutu.textContent = "Kurumuş dere yatağı";
  document.body.appendChild(kutu);
  return kutu;
}

export function bolgelerOlustur() {
  const yazi = yaziKur();
  const yatakYazi = yatakYaziKur();
  const yatakOlcum = { oyuk: 0, agirlik: 0, dis: 0 };
  let yatakta = false, yatakBekleme = 0, yatakGorunme = 0;
  let simdiki = null;       // şu an içinde bulunulan bölge
  let kontrolSayaci = 0;    // bir sonraki bakışa kalan süre
  let gorunmeSayaci = 0;    // adın ekranda kalmasına kalan süre

  function duyur(bolge) {
    yazi.ad.textContent = bolge.ad;
    yazi.kutu.style.opacity = "1";
    gorunmeSayaci = GORUNME_SURESI;
  }

  return {
    // Şu anki bölgenin adı (mini harita / pusula için)
    get simdiki() { return simdiki; },
    guncelle(konum, gecen) {
      if (yatakBekleme > 0) yatakBekleme -= gecen;
      if (yatakGorunme > 0) { yatakGorunme -= gecen; if (yatakGorunme <= 0) yatakYazi.style.opacity = "0"; }
      if (gorunmeSayaci > 0) {
        gorunmeSayaci -= gecen;
        if (gorunmeSayaci <= 0) yazi.kutu.style.opacity = "0";
      }
      kontrolSayaci -= gecen;
      if (kontrolSayaci > 0) return;
      kontrolSayaci = KONTROL_ARALIGI;

      // 1.10.2.5: yatağa giriş (histerezisli); aynı bildirim sık sık tekrarlanmaz
      dereDeger(konum.x, konum.z, yatakOlcum);
      if (!yatakta && yatakOlcum.agirlik > YATAK_GIRIS) {
        yatakta = true;
        if (yatakBekleme <= 0) { yatakYazi.style.opacity = "1"; yatakGorunme = YATAK_SURESI; yatakBekleme = YATAK_BEKLEME; }
      } else if (yatakta && yatakOlcum.agirlik < YATAK_CIKIS) yatakta = false;

      const aday = bolgeBul(konum.x, konum.z);
      if (!simdiki) { simdiki = aday; duyur(simdiki); return; }       // oyun açılışında bulunulan bölge
      if (aday.anahtar === simdiki.anahtar) return;
      // Sınırda titremesin: yeni bölgenin merkezi eskisinden GECIS_PAYI kadar daha yakın olmalı
      if (mesafe(simdiki, konum.x, konum.z) - mesafe(aday, konum.x, konum.z) > GECIS_PAYI) {
        simdiki = aday;
        duyur(simdiki);
      }
    },
  };
}
