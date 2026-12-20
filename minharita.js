// minharita.js — MİNİ HARİTA (aşama 1.6.3)
// Üç basamaklı: sağ üstte (gökyüzü düğmesinin altında) minicik yuvarlak düğme -> bir dokunuş küçük haritayı açar
// (düğmeye tekrar dokunmak küçük haritayı kapatır) -> küçük haritaya dokunmak tam ekran haritayı açar;
// tam ekrana dokununca küçük haritaya dönülür. Masaüstünde M tuşu tam ekranı açıp kapatır.
// Sağ alt köşe (Kaz düğmesi) boş bırakılır.
// Harita yukarısı kuzeydir (kara). Çevresindeki halka pusuladaki gibi yönün rengini taşır:
// üstte Kara, sağda Gök, altta Kızıl, solda Ak; aralarda iki rengin karışımı.
// Arazi gerçek veriden çizilir (zemin rengi + yamaç gölgesi, patikalar dahil), bölge sınırları ince çizgiyle gösterilir,
// tam ekranda bölge adları görünür. Oyuncu, baktığı yöne dönük küçük bir okla gösterilir.
// Ağır iş (harita pikselleri) her karede küçük bir zaman payıyla yapılır, oyun takılmaz.
//
// Kullanım (ana.js içinde):
//   const miniHarita = miniHaritaOlustur();
//   döngüde: miniHarita.guncelle(kamera, gecen);

import * as THREE from "three";
import { yukseklik, bolgeRengi } from "./harita.js";
import { bolgeBul, bolgeHucreleri } from "./bolgeler.js";
import { dereler } from "./dere.js"; // 1.10.2.5: kurumuş dere yatağı izi
import { yonDerece, renkAl, YON_RENKLERI, ARA_YONLER } from "./pusula.js";

// ---- Ayarlar ----
const MINI_CSS = 92;             // açılan küçük haritanın çapı (css px)
const DUGME_CSS = 36;            // minicik düğmenin çapı (css px)
const MINI_GORUNEN = 240;        // köşedeki haritanın gösterdiği alan (m)
const MINI_CIZIM = 360;          // arka planda çizilen alan (m): yürürken kenarda boşluk görünmesin
const MINI_PIKSEL = 112;         // çizilen alanın piksel sayısı
const MINI_YENILE = 45;          // oyuncu çizim merkezinden bu kadar uzaklaşınca (m) yeniden çizilir
const TAM_KAPSAM = 1500;         // tam ekran haritanın gösterdiği alan (m)
const TAM_PIKSEL = 190;
const ZAMAN_PAYI = 5;            // her karede harita çizimine ayrılan süre (ms)
const GOLGE_ADIMI = 6;           // yamaç gölgesi için örnekleme aralığı (m)
const HALKA_KALINLIK = 4;
const KREM = "#f2e6c9";

// ---- Piksel rengi: zemin rengi + yamaç gölgesi (ışık kuzeybatıdan) ----
const gecici = new THREE.Color();
const srgb = (v) => {
  v = Math.max(0, Math.min(1, v));
  return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
};
function pikselRengi(x, z, hedef, ofset) {
  bolgeRengi(x, z, gecici);
  gecici.multiplyScalar(0.69);   // bolgeRengi doku düzeltmesiyle parlatılmış gelir, haritada geri alınır
  const e = GOLGE_ADIMI;
  const hx = (yukseklik(x + e, z) - yukseklik(x - e, z)) / (2 * e);
  const hz = (yukseklik(x, z + e) - yukseklik(x, z - e)) / (2 * e);
  const golge = Math.max(0.7, Math.min(1.3, 1 + 2.5 * (hx + hz)));
  hedef[ofset] = srgb(gecici.r * golge);
  hedef[ofset + 1] = srgb(gecici.g * golge);
  hedef[ofset + 2] = srgb(gecici.b * golge);
  hedef[ofset + 3] = 255;
}

// ---- Harita çizim işi: satır satır, zaman payıyla ----
const bolgeNumaralari = new Map();   // bölge anahtarı -> küçük tam sayı
function bolgeNo(anahtar) {
  let n = bolgeNumaralari.get(anahtar);
  if (n === undefined) { n = bolgeNumaralari.size; bolgeNumaralari.set(anahtar, n); }
  return n;
}

function isOlustur(merkezX, merkezZ, kapsam, n, sinirOpakligi) {
  const tuval = document.createElement("canvas");
  tuval.width = tuval.height = n;
  const ctx = tuval.getContext("2d");
  return {
    merkezX, merkezZ, kapsam, n, sinirOpakligi, tuval, ctx,
    veri: ctx.createImageData(n, n), kimlik: new Int32Array(n * n), satir: 0, bitti: false,
  };
}

function isIlerlet(is, butceMs) {
  if (is.bitti) return;
  const basla = performance.now(), { n, kapsam, veri, kimlik } = is;
  const x0 = is.merkezX - kapsam / 2, z0 = is.merkezZ - kapsam / 2, adim = kapsam / n;
  while (is.satir < n && performance.now() - basla < butceMs) {
    const j = is.satir, z = z0 + (j + 0.5) * adim;
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * adim, o = (j * n + i);
      pikselRengi(x, z, veri.data, o * 4);
      kimlik[o] = bolgeNo(bolgeBul(x, z).anahtar);
    }
    is.satir++;
  }
  if (is.satir >= n) {   // bitti: bölge sınırlarını ince çizgi olarak ekle
    const alfa = is.sinirOpakligi, d = veri.data;
    for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) {
      const o = j * n + i;
      if (kimlik[o] !== kimlik[o - 1] || kimlik[o] !== kimlik[o - n]) {
        const p = o * 4;
        d[p] += (242 - d[p]) * alfa; d[p + 1] += (230 - d[p + 1]) * alfa; d[p + 2] += (201 - d[p + 2]) * alfa;
      }
    }
    is.bitti = true;
  }
  is.ctx.putImageData(veri, 0, 0);   // bitmemiş olsa da o ana kadarki kısım görünür
  if (is.bitti && !is.dereCizildi) { is.dereCizildi = true; dereIziCiz(is); }
}

// 1.10.2.5: kurumuş dere yataklarını soluk, başa doğru incelen açık kum rengi bir iz olarak çizer (çizim bitince bir kez).
// Çizim sırasında harita pikselleri yatakların planını zaten kurmuştur (dere.js plan hücrelerini ilk ihtiyaçta kurar).
function dereIziCiz(is) {
  const { ctx, n, kapsam, merkezX, merkezZ } = is, x0 = merkezX - kapsam / 2, z0 = merkezZ - kapsam / 2, k = n / kapsam;
  const kalin = Math.max(1, 5 * k);
  ctx.save();
  ctx.lineCap = "round"; ctx.strokeStyle = "rgba(226,204,150,0.6)";
  for (const y of dereler()) {
    const iz = y.yol, adim = 3;   // yol noktaları 3 m arayla; her 4'üncüsü yeter (12 m)
    for (let i = 0; i + adim < iz.length + adim; i += adim) {
      const a = iz[i], b = iz[Math.min(i + adim, iz.length - 1)];
      if (a === b) break;
      const t = i / (iz.length - 1);
      ctx.lineWidth = kalin * (1 - 0.6 * t);
      ctx.beginPath(); ctx.moveTo((a[0] - x0) * k, (a[1] - z0) * k); ctx.lineTo((b[0] - x0) * k, (b[1] - z0) * k); ctx.stroke();
    }
  }
  ctx.restore();
}

// ---- Yön renkli halka (bir kez çizilir, sonra kopyalanır) ----
function halkaUret(capPx, kalinlik) {
  const tuval = document.createElement("canvas");
  tuval.width = tuval.height = capPx;
  const g = tuval.getContext("2d"), c = capPx / 2, r = c - kalinlik / 2 - 1.5;
  g.beginPath(); g.arc(c, c, r + kalinlik / 2 + 1, 0, 6.2832);
  g.strokeStyle = "rgba(0,0,0,0.55)"; g.lineWidth = 1.5; g.stroke();
  g.lineWidth = kalinlik;
  for (let d = 0; d < 360; d += 1.5) {
    const a0 = (d - 90 - 1) * Math.PI / 180, a1 = (d - 90 + 1.8) * Math.PI / 180, rk = renkAl(d);
    g.strokeStyle = `rgb(${rk[0] | 0},${rk[1] | 0},${rk[2] | 0})`;
    g.beginPath(); g.arc(c, c, r, a0, a1); g.stroke();
  }
  g.strokeStyle = "rgba(242,230,201,0.7)"; g.lineWidth = 0.8;
  g.beginPath(); g.arc(c, c, r + kalinlik / 2, 0, 6.2832); g.stroke();
  g.beginPath(); g.arc(c, c, r - kalinlik / 2, 0, 6.2832); g.stroke();
  return tuval;
}

function oyuncuOku(g, x, y, boy, derece) {
  g.save(); g.translate(x, y); g.rotate(derece * Math.PI / 180);
  g.beginPath();
  g.moveTo(0, -boy); g.lineTo(boy * 0.62, boy * 0.8); g.lineTo(0, boy * 0.4); g.lineTo(-boy * 0.62, boy * 0.8); g.closePath();
  g.fillStyle = KREM; g.strokeStyle = "rgba(0,0,0,0.85)"; g.lineWidth = 1.3;
  g.fill(); g.stroke();
  g.restore();
}

function tuvalKur(cssBoy) {
  const tuval = document.createElement("canvas"), dpr = Math.min(window.devicePixelRatio || 1, 2);
  tuval.width = tuval.height = Math.round(cssBoy * dpr);
  const g = tuval.getContext("2d");
  g.scale(dpr, dpr);
  return { tuval, g, dpr };
}

// İşaret simgesi (1.6.9): kazık = baklava, taş yığını = üçgen. Sıcak sarı, koyu çerçeveli (her zeminde okunur).
function isaretCiz(g, x, y, tur, boy) {
  g.beginPath();
  if (tur === "kazik") { g.moveTo(x, y - boy); g.lineTo(x + boy * 0.75, y); g.lineTo(x, y + boy); g.lineTo(x - boy * 0.75, y); }
  else { g.moveTo(x, y - boy); g.lineTo(x + boy, y + boy * 0.8); g.lineTo(x - boy, y + boy * 0.8); }
  g.closePath();
  g.fillStyle = "#f2c46b"; g.strokeStyle = "rgba(20,14,6,0.9)"; g.lineWidth = 1.2;
  g.fill(); g.stroke();
}

export function miniHaritaOlustur({ isaretler = () => [] } = {}) {
  const yonVektoru = new THREE.Vector3();
  let derece = 0, oyuncuX = 0, oyuncuZ = 0;

  // ---- Köşedeki küçük harita ----
  const mini = tuvalKur(MINI_CSS);
  mini.tuval.style.cssText =
    `position:fixed;right:max(12px,env(safe-area-inset-right));top:calc(98px + env(safe-area-inset-top,0px));` +
    `width:${MINI_CSS}px;height:${MINI_CSS}px;z-index:12;touch-action:none;cursor:pointer;opacity:.94;display:none;`;
  document.body.appendChild(mini.tuval);
  let miniAcik = false;   // küçük harita görünüyor mu (düğmeyle açılıp kapanır)

  // ---- Minicik düğme: yön renkli halka + oyuncu oku ----
  const dugme = tuvalKur(DUGME_CSS);
  dugme.tuval.style.cssText =
    `position:fixed;right:max(12px,env(safe-area-inset-right));top:calc(56px + env(safe-area-inset-top,0px));` +
    `width:${DUGME_CSS}px;height:${DUGME_CSS}px;z-index:12;touch-action:none;cursor:pointer;opacity:.92;`;
  document.body.appendChild(dugme.tuval);
  const dugmeHalka = halkaUret(Math.round(DUGME_CSS * dugme.dpr), 3.5 * dugme.dpr);
  function dugmeCiz() {
    const g = dugme.g, c = DUGME_CSS / 2;
    g.setTransform(dugme.dpr, 0, 0, dugme.dpr, 0, 0);
    g.clearRect(0, 0, DUGME_CSS, DUGME_CSS);
    g.beginPath(); g.arc(c, c, c - 4, 0, 6.2832); g.fillStyle = miniAcik ? "rgba(60,48,26,0.9)" : "rgba(26,23,16,0.85)"; g.fill();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(dugmeHalka, 0, 0);
    g.setTransform(dugme.dpr, 0, 0, dugme.dpr, 0, 0);
    oyuncuOku(g, c, c, 5, derece);
  }
  const miniHalka = halkaUret(Math.round(MINI_CSS * mini.dpr), HALKA_KALINLIK * mini.dpr);
  let miniKatman = null, miniIs = null;   // gösterilen çizim ve hazırlanmakta olan çizim

  function miniCiz() {
    const g = mini.g, c = MINI_CSS / 2, r = c - HALKA_KALINLIK - 1.5, olcek = MINI_CSS / MINI_GORUNEN;
    g.setTransform(mini.dpr, 0, 0, mini.dpr, 0, 0);
    g.clearRect(0, 0, MINI_CSS, MINI_CSS);
    g.save();
    g.beginPath(); g.arc(c, c, r, 0, 6.2832); g.clip();
    g.fillStyle = "#1a1710"; g.fillRect(0, 0, MINI_CSS, MINI_CSS);
    if (miniKatman) {
      const boy = miniKatman.kapsam * olcek;
      g.drawImage(miniKatman.tuval,
        c + (miniKatman.merkezX - oyuncuX) * olcek - boy / 2,
        c + (miniKatman.merkezZ - oyuncuZ) * olcek - boy / 2, boy, boy);
    }
    for (const k of isaretler()) {
      const ix = c + (k.x - oyuncuX) * olcek, iy = c + (k.z - oyuncuZ) * olcek;
      if (Math.hypot(ix - c, iy - c) <= r - 3) isaretCiz(g, ix, iy, k.tur, 3.6);
    }
    g.restore();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(miniHalka, 0, 0);
    g.setTransform(mini.dpr, 0, 0, mini.dpr, 0, 0);
    oyuncuOku(g, c, c, 5.5, derece);
  }

  // ---- Tam ekran harita ----
  const kaplama = document.createElement("div");
  kaplama.style.cssText =
    "position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:30;" +
    "background:rgba(8,6,3,0.84);touch-action:none;cursor:pointer;";
  document.body.appendChild(kaplama);
  const ipucu = document.createElement("div");
  ipucu.textContent = "kapatmak için dokun";
  ipucu.style.cssText =
    "position:absolute;left:0;right:0;bottom:max(14px,env(safe-area-inset-bottom));text-align:center;" +
    "font:12px Georgia,serif;letter-spacing:.12em;color:rgba(242,230,201,.6);pointer-events:none;";
  kaplama.appendChild(ipucu);
  let tamBoy = 0, tam = null, tamHalka = null, tamKatman = null, tamIs = null, acik = false;

  function tamKur() {
    tamBoy = Math.floor(Math.min(innerWidth, innerHeight) * 0.92);
    if (tam) tam.tuval.remove();
    tam = tuvalKur(tamBoy);
    tam.tuval.style.cssText = `width:${tamBoy}px;height:${tamBoy}px;`;
    kaplama.insertBefore(tam.tuval, ipucu);
    tamHalka = halkaUret(Math.round(tamBoy * tam.dpr), 8 * tam.dpr);
  }

  function tamCiz() {
    if (!tamKatman) return;
    const g = tam.g, c = tamBoy / 2, r = c - 8 - 1.5, olcek = tamBoy / TAM_KAPSAM;
    g.setTransform(tam.dpr, 0, 0, tam.dpr, 0, 0);
    g.clearRect(0, 0, tamBoy, tamBoy);
    g.save();
    g.beginPath(); g.arc(c, c, r, 0, 6.2832); g.clip();
    g.fillStyle = "#1a1710"; g.fillRect(0, 0, tamBoy, tamBoy);
    g.drawImage(tamKatman.tuval, 0, 0, tamBoy, tamBoy);

    // bölge adları (merkez noktalarında), bulunulan bölge daha parlak
    const yari = TAM_KAPSAM / 2, bulunan = bolgeBul(oyuncuX, oyuncuZ);
    g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "400 12px Georgia,'Times New Roman',serif";
    for (const h of bolgeHucreleri(tamKatman.merkezX - yari, tamKatman.merkezZ - yari, tamKatman.merkezX + yari, tamKatman.merkezZ + yari)) {
      const x = c + (h.merkezX - tamKatman.merkezX) * olcek, y = c + (h.merkezZ - tamKatman.merkezZ) * olcek;
      if (Math.hypot(x - c, y - c) > r - 24) continue;
      g.shadowColor = "rgba(0,0,0,0.95)"; g.shadowBlur = 4;
      g.fillStyle = h.anahtar === bulunan.anahtar ? "#fff4d6" : "rgba(242,230,201,0.78)";
      g.fillText(h.ad, x, y);
    }
    g.shadowBlur = 0;
    for (const k of isaretler()) {
      isaretCiz(g, c + (k.x - tamKatman.merkezX) * olcek, c + (k.z - tamKatman.merkezZ) * olcek, k.tur, 5.5);
    }
    // oyuncu
    oyuncuOku(g, c + (oyuncuX - tamKatman.merkezX) * olcek, c + (oyuncuZ - tamKatman.merkezZ) * olcek, 8, derece);
    g.restore();

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(tamHalka, 0, 0);
    g.setTransform(tam.dpr, 0, 0, tam.dpr, 0, 0);

    // yön adları halkanın hemen içinde: ana yönler büyük, ara yönler küçük
    g.textAlign = "center"; g.textBaseline = "middle";
    g.shadowColor = "rgba(0,0,0,0.95)"; g.shadowBlur = 4; g.fillStyle = KREM;
    const adlar = [[0, YON_RENKLERI[0].ad], [90, YON_RENKLERI[90].ad], [180, YON_RENKLERI[180].ad], [270, YON_RENKLERI[270].ad]];
    for (const [d, ad] of adlar) {
      const a = (d - 90) * Math.PI / 180, rr = r - 16;
      g.font = "600 14px Georgia,'Times New Roman',serif";
      g.fillText(ad, c + Math.cos(a) * rr, c + Math.sin(a) * rr);
    }
    g.font = "400 11px Georgia,'Times New Roman',serif"; g.fillStyle = "rgba(242,230,201,0.85)";
    for (const d of [45, 135, 225, 315]) {
      const a = (d - 90) * Math.PI / 180, rr = r - 16;
      g.fillText(ARA_YONLER[d], c + Math.cos(a) * rr, c + Math.sin(a) * rr);
    }
    g.shadowBlur = 0;
  }

  function ac() {
    if (acik) return;
    if (document.exitPointerLock) document.exitPointerLock();   // masaüstünde fare serbest kalsın
    acik = true;
    kaplama.style.display = "flex";
    if (!tam) tamKur();
    // yakın zamanda aynı yerden çizilmişse yeniden çizme
    if (!tamKatman || Math.hypot(tamKatman.merkezX - oyuncuX, tamKatman.merkezZ - oyuncuZ) > 150) {
      tamIs = isOlustur(oyuncuX, oyuncuZ, TAM_KAPSAM, TAM_PIKSEL, 0.45);
    }
  }
  function kapat() { acik = false; kaplama.style.display = "none"; }   // tam ekrandan küçük haritaya döner
  function miniDegistir() {
    miniAcik = !miniAcik;
    mini.tuval.style.display = miniAcik ? "block" : "none";
  }
  for (const o of [dugme.tuval, mini.tuval]) {   // oyun kontrolleri (joystick vb.) dokunuşu görmesin
    o.addEventListener("pointerdown", (olay) => olay.stopPropagation());
    o.addEventListener("touchstart", (olay) => olay.stopPropagation(), { passive: true });
  }
  dugme.tuval.addEventListener("click", (olay) => { olay.stopPropagation(); miniDegistir(); });
  mini.tuval.addEventListener("click", (olay) => { olay.stopPropagation(); ac(); });
  kaplama.addEventListener("click", (olay) => { olay.stopPropagation(); kapat(); });
  addEventListener("keydown", (olay) => {
    if (olay.repeat) return;
    if (olay.code === "KeyM") (acik ? kapat() : ac());
    else if (olay.code === "Escape" && acik) kapat();
  });
  addEventListener("resize", () => { if (tam) { tamKur(); } });

  // Son çizimlerin girdileri (fps-1): değişmeyen girdiyle tuval yeniden çizilmez.
  const cizilen = {
    dugmeDerece: NaN, dugmeAcik: null,
    mini: { derece: NaN, x: NaN, z: NaN, katman: undefined, imza: NaN },
    tam: { derece: NaN, x: NaN, z: NaN, katman: undefined, tuval: undefined, imza: NaN },
  };

  return {
    get acik() { return acik; },
    guncelle(kamera, gecen) {
      kamera.getWorldDirection(yonVektoru);
      if (Math.hypot(yonVektoru.x, yonVektoru.z) > 0.05) derece = yonDerece(yonVektoru.x, yonVektoru.z);
      oyuncuX = kamera.position.x; oyuncuZ = kamera.position.z;

      // Köşedeki harita: oyuncu çizim merkezinden uzaklaştıysa yenisini hazırla
      if (miniAcik && !miniIs && (!miniKatman || Math.hypot(miniKatman.merkezX - oyuncuX, miniKatman.merkezZ - oyuncuZ) > MINI_YENILE)) {
        miniIs = isOlustur(oyuncuX, oyuncuZ, MINI_CIZIM, MINI_PIKSEL, 0.3);
      }
      // Zaman payı: tam ekran açıkken önce o, değilse köşedeki
      let tamIlerledi = false, miniIlerledi = false;
      if (acik && tamIs) {
        isIlerlet(tamIs, ZAMAN_PAYI);
        tamIlerledi = true;
        tamKatman = tamIs;
        if (tamIs.bitti) tamIs = null;
      } else if (miniIs && miniAcik) {
        isIlerlet(miniIs, ZAMAN_PAYI);
        miniIlerledi = true;
        if (miniIs.bitti) { miniKatman = miniIs; miniIs = null; }
        else if (!miniKatman) miniKatman = miniIs;   // ilk çizimde yarım kalan hali göster
      }

      // FPS (fps-1): çizim girdileri aynıysa tuval yeniden çizilmez (görüntü birebir aynı kalır; tuval içeriği korunur).
      let imza = 0;
      for (const k of isaretler()) imza += k.x * 31.7 + k.z * 17.3 + (k.tur === "kazik" ? 1 : 2) + 1e6;
      if (miniAcik) {
        const s = cizilen.mini;
        if (miniIlerledi || s.derece !== derece || s.x !== oyuncuX || s.z !== oyuncuZ || s.katman !== miniKatman || s.imza !== imza) {
          s.derece = derece; s.x = oyuncuX; s.z = oyuncuZ; s.katman = miniKatman; s.imza = imza;
          miniCiz();
        }
      }
      if (!acik && (cizilen.dugmeDerece !== derece || cizilen.dugmeAcik !== miniAcik)) {
        cizilen.dugmeDerece = derece; cizilen.dugmeAcik = miniAcik;
        dugmeCiz();
      }
      if (acik) {
        const s = cizilen.tam;
        if (tamIlerledi || s.derece !== derece || s.x !== oyuncuX || s.z !== oyuncuZ || s.katman !== tamKatman || s.tuval !== tam || s.imza !== imza) {
          s.derece = derece; s.x = oyuncuX; s.z = oyuncuZ; s.katman = tamKatman; s.tuval = tam; s.imza = imza;
          tamCiz();
        }
      }
    },
  };
}
