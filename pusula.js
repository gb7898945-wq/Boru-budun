// pusula.js — PUSULA (aşama 1.6.2, ince ve renkli sürüm)
// Eski Türk dünya düzeninde yönler harfle değil renkle söylenirdi: kuzey KARA, güney KIZIL, doğu GÖK, batı AK,
// merkez SARI. Pusula bu geleneği izler: dört ana yön renkli bir işaret ve adıyla gösterilir.
// Gerçekçiliği bozmamak için çok incedir: kutu/zemin yok; ince bir çizgi, küçük çentikler, küçük yazılar.
// Dönmüyorken yarı saydam kalır, dönerken belirginleşir. Gölgeli yazı sayesinde gece ve gündüz okunur.
// Yön düzeni: kuzey = -z, doğu = +x (three.js'in varsayılan "ileri" yönü kuzey sayılır).
//
// Dışa açık: yonDerece(dx, dz) -> 0..360 (0 = kuzey, 90 = doğu), saf fonksiyon.
//             YON_RENKLERI (sonraki alt başlıklar için: mini harita vb.)
//
// Kullanım (ana.js içinde):
//   const pusula = pusulaOlustur();
//   döngüde: pusula.guncelle(kamera, gecen);

import * as THREE from "three";

const GORUS = 110;          // şeridin gösterdiği açı (derece)
const YUMUSAKLIK = 12;      // büyükse yön daha hızlı oturur, küçükse daha akıcı kayar
const BOYUT = { w: 300, h: 30 };
const DURGUN_SAYDAMLIK = 0.62, HAREKETLI_SAYDAMLIK = 0.95;

// Ana yönler: derece, ad, işaret rengi, işaretin kenar rengi (koyu işaret karanlıkta kaybolmasın diye)
export const YON_RENKLERI = {
  0:   { ad: "Kara",  renk: "#16130f", kenar: "#e7dcc0" },   // kuzey
  90:  { ad: "Gök",   renk: "#4f9fd8", kenar: "#d6ecfa" },   // doğu
  180: { ad: "Kızıl", renk: "#cf4a37", kenar: "#f3c9c0" },   // güney
  270: { ad: "Ak",    renk: "#f6f2e7", kenar: "#8b8574" },   // batı
};

export function yonDerece(dx, dz) {
  const d = Math.atan2(dx, -dz) * 180 / Math.PI;   // dz = -1 (kuzey) -> 0°, dx = +1 (doğu) -> 90°
  return (d + 360) % 360;
}

// İki açı arasındaki en kısa fark (-180..180): 359° -> 1° geçişinde şerit geri sarmasın diye
function aciFarki(hedef, simdi) {
  return ((hedef - simdi + 540) % 360) - 180;
}

export function pusulaOlustur() {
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

  function ciz() {
    const { w, h } = BOYUT, orta = w / 2, pxDerece = w / GORUS, cizgiY = 21;
    g.clearRect(0, 0, w, h);
    g.globalAlpha = DURGUN_SAYDAMLIK + (HAREKETLI_SAYDAMLIK - DURGUN_SAYDAMLIK) * canlilik;
    g.textAlign = "center"; g.textBaseline = "middle";

    // ince yatay çizgi (koyu gölgeli, açık renkli: hem aydınlık hem karanlık zeminde seçilir)
    g.strokeStyle = "rgba(0,0,0,0.45)"; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(0, cizgiY); g.lineTo(w, cizgiY); g.stroke();
    g.strokeStyle = "rgba(242,230,201,0.85)"; g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(0, cizgiY); g.lineTo(w, cizgiY); g.stroke();

    const baslangic = Math.floor((aci - GORUS / 2) / 15) * 15;
    for (let a = baslangic; a <= aci + GORUS / 2 + 15; a += 15) {
      const x = orta + (a - aci) * pxDerece;
      const norm = ((a % 360) + 360) % 360;
      const yon = YON_RENKLERI[norm];
      if (yon) {
        // ana yön: renkli küçük elmas + adı
        g.fillStyle = yon.renk; g.strokeStyle = yon.kenar; g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(x, cizgiY - 6); g.lineTo(x + 4.2, cizgiY); g.lineTo(x, cizgiY + 6); g.lineTo(x - 4.2, cizgiY); g.closePath();
        g.fill(); g.stroke();
        g.font = "400 12px Georgia,'Times New Roman',serif";
        g.shadowColor = "rgba(0,0,0,0.95)"; g.shadowBlur = 3;
        g.fillStyle = "#f2e6c9";
        g.fillText(yon.ad, x, cizgiY - 13);
        g.shadowBlur = 0;
      } else {
        // ara çentikler: 45°'lerde biraz uzun, diğerlerinde kısa
        const uzun = norm % 45 === 0;
        g.strokeStyle = "rgba(0,0,0,0.45)"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(x, cizgiY); g.lineTo(x, cizgiY + (uzun ? 5 : 3)); g.stroke();
        g.strokeStyle = "rgba(242,230,201,0.8)"; g.lineWidth = 0.9;
        g.beginPath(); g.moveTo(x, cizgiY); g.lineTo(x, cizgiY + (uzun ? 5 : 3)); g.stroke();
      }
    }

    // kenarlarda yumuşakça sönme
    g.globalCompositeOperation = "destination-in";
    const sonum = g.createLinearGradient(0, 0, w, 0);
    sonum.addColorStop(0, "rgba(0,0,0,0)"); sonum.addColorStop(0.22, "rgba(0,0,0,1)");
    sonum.addColorStop(0.78, "rgba(0,0,0,1)"); sonum.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = sonum; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "source-over";

    // ortadaki küçük işaret (ince üçgen), maskeden sonra çizilir
    g.fillStyle = "#f2e6c9"; g.strokeStyle = "rgba(0,0,0,0.7)"; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(orta - 3.5, h - 1); g.lineTo(orta + 3.5, h - 1); g.lineTo(orta, h - 6); g.closePath();
    g.fill(); g.stroke();
    g.globalAlpha = 1;
  }

  return {
    guncelle(kamera, gecen) {
      kamera.getWorldDirection(yonVektoru);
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
      ciz();
    },
  };
}
