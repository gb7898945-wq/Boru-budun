// pusula.js — PUSULA (aşama 1.6.2, ince ve renk geçişli sürüm)
// Eski Türk dünya düzeninde yönler harfle değil renkle söylenirdi: kuzey KARA, güney KIZIL, doğu GÖK, batı AK,
// merkez SARI. Pusula bu geleneği izler: dört ana yön kendi renginde ve adıyla gösterilir; ara yönler iki rengin
// karışımıdır ve iki adla söylenir (kuzeydoğu = Kara Gök, güneydoğu = Kızıl Gök, güneybatı = Kızıl Ak, kuzeybatı = Kara Ak).
// Gerçekçiliği bozmamak için çok incedir: kutu/zemin yok; renkten oluşan ince bir şerit, küçük çentikler, küçük yazılar.
// Şerit ana yönde saf renktir (kuzeyde kapkara), yön değiştikçe bir sonraki renge doğru yumuşakça geçer.
// Dönmüyorken yarı saydam kalır, dönerken belirginleşir. Gölgeli yazı sayesinde gece ve gündüz okunur.
// Yön düzeni: kuzey = -z, doğu = +x (three.js'in varsayılan "ileri" yönü kuzey sayılır).
//
// Dışa açık: yonDerece(dx, dz) -> 0..360 (0 = kuzey, 90 = doğu), saf fonksiyon.
//             YON_RENKLERI, ARA_YONLER, renkAl(derece) (sonraki alt başlıklar için: mini harita vb.)
//
// Kullanım (ana.js içinde):
//   const pusula = pusulaOlustur();
//   döngüde: pusula.guncelle(kamera, gecen);

import * as THREE from "three";

const GORUS = 110;          // şeridin gösterdiği açı (derece)
const YUMUSAKLIK = 12;      // büyükse yön daha hızlı oturur, küçükse daha akıcı kayar
const BOYUT = { w: 300, h: 40 };
const DURGUN_SAYDAMLIK = 0.62, HAREKETLI_SAYDAMLIK = 0.95;

// Ana yönler: derece, ad, renk (RGB)
export const YON_RENKLERI = {
  0:   { ad: "Kara",  renk: [10, 9, 7] },        // kuzey
  90:  { ad: "Gök",   renk: [79, 159, 216] },    // doğu
  180: { ad: "Kızıl", renk: [207, 74, 55] },     // güney
  270: { ad: "Ak",    renk: [246, 242, 231] },   // batı
};
// Ara yönler: iki ana yönün adı yan yana (önce kuzey/güney rengi, sonra doğu/batı rengi)
export const ARA_YONLER = { 45: "Kara Gök", 135: "Kızıl Gök", 225: "Kızıl Ak", 315: "Kara Ak" };

// Bir yönün rengi: ana yönün yakınında saf renk (küçük bir düz bölge), arada yumuşak geçiş
export function renkAl(derece) {
  const n = ((derece % 360) + 360) % 360;
  const parca = Math.floor(n / 90), kesir = (n % 90) / 90;
  const t = Math.min(1, Math.max(0, (kesir - 0.1) / 0.8));
  const f = t * t * (3 - 2 * t);   // smoothstep: uçlarda düz, ortada hızlı geçiş
  const a = YON_RENKLERI[parca * 90].renk, b = YON_RENKLERI[((parca + 1) % 4) * 90].renk;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

export function yonDerece(dx, dz) {
  const d = Math.atan2(dx, -dz) * 180 / Math.PI;   // dz = -1 (kuzey) -> 0°, dx = +1 (doğu) -> 90°
  return (d + 360) % 360;
}

// İki açı arasındaki en kısa fark (-180..180): 359° -> 1° geçişinde şerit geri sarmasın diye
function aciFarki(hedef, simdi) {
  return ((hedef - simdi + 540) % 360) - 180;
}

export function pusulaOlustur({ isaretler = () => [] } = {}) {
  const tuval = document.createElement("canvas");
  const olcek = Math.min(window.devicePixelRatio || 1, 2);
  tuval.width = BOYUT.w * olcek;
  tuval.height = BOYUT.h * olcek;
  tuval.style.cssText =
    `position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);` +
    `width:min(70vw,${BOYUT.w}px);height:auto;aspect-ratio:${BOYUT.w}/${BOYUT.h};` +
    `pointer-events:none;z-index:12;`;
  document.body.appendChild(tuval);
  const g = tuval.getContext("2d");
  g.scale(olcek, olcek);

  const yonVektoru = new THREE.Vector3();
  let aci = 0;              // gösterilen (yumuşatılmış) yön
  let ilk = true;
  let sonHedef = 0;
  let canlilik = 0;         // 0: durgun, 1: dönüyor (saydamlığı belirler)
  let oyuncuX = 0, oyuncuZ = 0;
  const cizildi = { ilk: true, aci: 0, canlilik: 0, imza: 0, x: 0, z: 0 }; // son çizimin girdileri (fps-1)

  function ciz() {
    const { w, h } = BOYUT, orta = w / 2, pxDerece = w / GORUS;
    const bantUst = 17, bantAlt = 23;
    g.clearRect(0, 0, w, h);
    g.globalAlpha = DURGUN_SAYDAMLIK + (HAREKETLI_SAYDAMLIK - DURGUN_SAYDAMLIK) * canlilik;
    g.textAlign = "center"; g.textBaseline = "middle";

    // renk şeridi: her noktası baktığın yönün rengi; kenarında ince açık çizgi (kapkara yer karanlıkta kaybolmasın)
    const gecis = g.createLinearGradient(0, 0, w, 0);
    for (let k = 0; k <= 80; k++) {
      const t = k / 80, r = renkAl(aci - GORUS / 2 + t * GORUS);
      gecis.addColorStop(t, `rgb(${r[0] | 0},${r[1] | 0},${r[2] | 0})`);
    }
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.fillRect(0, bantUst - 1.5, w, bantAlt - bantUst + 3);
    g.fillStyle = gecis;
    g.fillRect(0, bantUst, w, bantAlt - bantUst);
    g.strokeStyle = "rgba(242,230,201,0.7)"; g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(0, bantUst - 0.4); g.lineTo(w, bantUst - 0.4);
    g.moveTo(0, bantAlt + 0.4); g.lineTo(w, bantAlt + 0.4);
    g.stroke();

    const baslangic = Math.floor((aci - GORUS / 2) / 15) * 15;
    for (let a = baslangic; a <= aci + GORUS / 2 + 15; a += 15) {
      const x = orta + (a - aci) * pxDerece;
      const norm = ((a % 360) + 360) % 360;
      const ana = YON_RENKLERI[norm], ara = ARA_YONLER[norm];
      // şeridin altında küçük çentik (ana yönlerde biraz uzun)
      const boy = ana ? 5 : ara ? 4 : 2.5;
      g.strokeStyle = "rgba(0,0,0,0.45)"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, bantAlt + 1); g.lineTo(x, bantAlt + 1 + boy); g.stroke();
      g.strokeStyle = "rgba(242,230,201,0.8)"; g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(x, bantAlt + 1); g.lineTo(x, bantAlt + 1 + boy); g.stroke();
      // şeridin üstünde yön adı
      if (ana || ara) {
        g.font = ana ? "400 12px Georgia,'Times New Roman',serif" : "400 10px Georgia,'Times New Roman',serif";
        g.shadowColor = "rgba(0,0,0,0.95)"; g.shadowBlur = 3;
        g.fillStyle = ana ? "#f2e6c9" : "rgba(242,230,201,0.82)";
        g.fillText(ana ? ana.ad : ara, x, ana ? 8 : 9);
        g.shadowBlur = 0;
      }
    }

    // oyuncunun diktiği işaretler: şeridin üstünde küçük simge, altında uzaklık (kenarlarda birlikte sönerler)
    for (const k of isaretler()) {
      const dx = k.x - oyuncuX, dz = k.z - oyuncuZ;
      const fark = aciFarki(yonDerece(dx, dz), ((aci % 360) + 360) % 360);
      if (Math.abs(fark) > GORUS / 2 + 6) continue;
      const x = orta + fark * pxDerece, y = (bantUst + bantAlt) / 2, b = 4.6;
      g.beginPath();
      if (k.tur === "kazik") { g.moveTo(x, y - b); g.lineTo(x + b * 0.75, y); g.lineTo(x, y + b); g.lineTo(x - b * 0.75, y); }
      else { g.moveTo(x, y - b); g.lineTo(x + b, y + b * 0.8); g.lineTo(x - b, y + b * 0.8); }
      g.closePath();
      g.fillStyle = "#f2c46b"; g.strokeStyle = "rgba(20,14,6,0.95)"; g.lineWidth = 1.2;
      g.fill(); g.stroke();
      g.font = "400 9px Georgia,'Times New Roman',serif";
      g.shadowColor = "rgba(0,0,0,0.95)"; g.shadowBlur = 3; g.fillStyle = "#f2c46b";
      g.fillText(Math.round(Math.hypot(dx, dz)) + " m", x + (Math.abs(fark) * pxDerece < 18 ? 20 : 0), 34);
      g.shadowBlur = 0;
    }

    // kenarlarda yumuşakça sönme
    g.globalCompositeOperation = "destination-in";
    const sonum = g.createLinearGradient(0, 0, w, 0);
    sonum.addColorStop(0, "rgba(0,0,0,0)"); sonum.addColorStop(0.2, "rgba(0,0,0,1)");
    sonum.addColorStop(0.8, "rgba(0,0,0,1)"); sonum.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = sonum; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "source-over";

    // ortadaki küçük işaret (şeridin altında, ince üçgen), maskeden sonra çizilir
    g.fillStyle = "#f2e6c9"; g.strokeStyle = "rgba(0,0,0,0.7)"; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(orta - 3.5, h - 0.5); g.lineTo(orta + 3.5, h - 0.5); g.lineTo(orta, h - 5.5); g.closePath();
    g.fill(); g.stroke();
    g.globalAlpha = 1;
  }

  return {
    guncelle(kamera, gecen) {
      kamera.getWorldDirection(yonVektoru);
      oyuncuX = kamera.position.x; oyuncuZ = kamera.position.z;
      // Tam yukarı/aşağı bakınca yatay yön belirsizleşir: o anda son bilinen yön korunur
      if (Math.hypot(yonVektoru.x, yonVektoru.z) > 0.05) sonHedef = yonDerece(yonVektoru.x, yonVektoru.z);
      let fark = 0;
      if (ilk) { aci = sonHedef; ilk = false; }
      else {
        fark = aciFarki(sonHedef, ((aci % 360) + 360) % 360);
        aci += fark * (1 - Math.exp(-gecen * YUMUSAKLIK));
      }
      // dönüyorsa belirginleş, durunca yavaşça sönükleş
      const hedefCanlilik = Math.abs(fark) > 0.8 ? 1 : 0;
      canlilik += (hedefCanlilik - canlilik) * (1 - Math.exp(-gecen * (hedefCanlilik ? 8 : 1.2)));

      // FPS (fps-1): çizim girdileri gözle ayırt edilir ölçüde değişmediyse tuval yeniden çizilmez.
      // Eşikler ekranın altında: açı 0,001 derece (şeritte ~0,003 px), saydamlık 1/256 (8 bit adımın altı).
      const liste = isaretler();
      let imza = liste.length * 1e6;
      for (const k of liste) imza += k.x * 31.7 + k.z * 17.3 + (k.tur === "kazik" ? 1 : 2);
      const konumGerekli = liste.length > 0; // işaret uzaklığı yazısı oyuncu konumuna bağlı
      if (
        cizildi.ilk ||
        Math.abs(aci - cizildi.aci) > 0.001 ||
        Math.abs(canlilik - cizildi.canlilik) > 1 / 256 ||
        imza !== cizildi.imza ||
        (konumGerekli && (oyuncuX !== cizildi.x || oyuncuZ !== cizildi.z))
      ) {
        cizildi.ilk = false; cizildi.aci = aci; cizildi.canlilik = canlilik; cizildi.imza = imza;
        cizildi.x = oyuncuX; cizildi.z = oyuncuZ;
        ciz();
      }
    },
  };
}
