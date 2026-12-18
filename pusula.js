// pusula.js — PUSULA (aşama 1.6.2)
// Ekranın üst ortasında yatay bir şerit: baktığın yön şeridin ortasındaki işaretin altında akıcı biçimde kayar.
// Gece ve gündüz okunur: koyu yarı saydam zemin + açık renk yazı + gölge; kuzey (K) kızıl renkte ayrılır.
// Yön düzeni: kuzey = -z, doğu = +x (three.js'in varsayılan "ileri" yönü kuzey sayılır).
// Her karede bir küçük Canvas çizilir (çok hafif); şerit 120° görüş açısını gösterir.
//
// Dışa açık: yonDerece(dx, dz) -> 0..360 (0 = kuzey, 90 = doğu), saf fonksiyon.
//
// Kullanım (ana.js içinde):
//   const pusula = pusulaOlustur();
//   döngüde: pusula.guncelle(kamera, gecen);

import * as THREE from "three";

const GORUS = 120;         // şeridin gösterdiği açı (derece)
const YUMUSAKLIK = 14;     // büyükse yön daha hızlı oturur, küçükse daha akıcı kayar
const BOYUT = { w: 360, h: 38 };

const YON_ADLARI = { 0: "K", 45: "KD", 90: "D", 135: "GD", 180: "G", 225: "GB", 270: "B", 315: "KB" };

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
    `position:fixed;left:50%;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%);` +
    `width:min(82vw,${BOYUT.w}px);height:auto;aspect-ratio:${BOYUT.w}/${BOYUT.h};` +
    `pointer-events:none;z-index:12;`;
  document.body.appendChild(tuval);
  const g = tuval.getContext("2d");
  g.scale(olcek, olcek);

  const yonVektoru = new THREE.Vector3();
  let aci = 0;              // gösterilen (yumuşatılmış) yön
  let ilk = true;
  let sonHedef = 0;

  function ciz() {
    const { w, h } = BOYUT, orta = w / 2, pxDerece = w / GORUS;
    g.clearRect(0, 0, w, h);

    // zemin
    g.fillStyle = "rgba(14,11,7,0.55)";
    g.beginPath();
    if (g.roundRect) g.roundRect(0, 6, w, h - 6, 8); else g.rect(0, 6, w, h - 6);   // eski tarayıcılarda köşe yuvarlama yok
    g.fill();
    g.strokeStyle = "rgba(217,200,154,0.35)"; g.lineWidth = 1; g.stroke();

    // çentikler ve yazılar (her 5°)
    const baslangic = Math.floor((aci - GORUS / 2) / 5) * 5;
    g.textAlign = "center"; g.textBaseline = "middle";
    for (let a = baslangic; a <= aci + GORUS / 2 + 5; a += 5) {
      const x = orta + (a - aci) * pxDerece;
      const norm = ((a % 360) + 360) % 360;
      const ad = YON_ADLARI[norm];
      const buyuk = norm % 45 === 0, orta15 = norm % 15 === 0;
      g.strokeStyle = ad === "K" ? "#e8664c" : "#f2e6c9";
      g.lineWidth = buyuk ? 1.8 : 1;
      g.globalAlpha = buyuk ? 1 : orta15 ? 0.85 : 0.5;
      g.beginPath();
      g.moveTo(x, h - 2);
      g.lineTo(x, h - (buyuk ? 12 : orta15 ? 9 : 5));
      g.stroke();
      if (ad) {
        g.globalAlpha = 1;
        g.font = `700 ${ad.length > 1 ? 13 : 17}px Georgia,'Times New Roman',serif`;
        g.fillStyle = ad === "K" ? "#ff7a5e" : "#f2e6c9";
        g.shadowColor = "rgba(0,0,0,0.9)"; g.shadowBlur = 3;
        g.fillText(ad, x, 19);
        g.shadowBlur = 0;
      } else if (norm % 15 === 0) {
        g.globalAlpha = 0.7;
        g.font = "10px system-ui,sans-serif";
        g.fillStyle = "#e6d9b8";
        g.shadowColor = "rgba(0,0,0,0.9)"; g.shadowBlur = 2;
        g.fillText(String(norm), x, 19);
        g.shadowBlur = 0;
      }
    }
    g.globalAlpha = 1;

    // kenarlarda yumuşakça sönme
    g.globalCompositeOperation = "destination-in";
    const sonum = g.createLinearGradient(0, 0, w, 0);
    sonum.addColorStop(0, "rgba(0,0,0,0)"); sonum.addColorStop(0.18, "rgba(0,0,0,1)");
    sonum.addColorStop(0.82, "rgba(0,0,0,1)"); sonum.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = sonum; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "source-over";

    // ortadaki işaret (üçgen) — şeridin maskesinden sonra çizilir, hep net görünür
    g.fillStyle = "#f2e6c9";
    g.strokeStyle = "rgba(0,0,0,0.8)"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(orta - 6, 0); g.lineTo(orta + 6, 0); g.lineTo(orta, 9); g.closePath();
    g.fill(); g.stroke();
  }

  return {
    guncelle(kamera, gecen) {
      kamera.getWorldDirection(yonVektoru);
      // Tam yukarı/aşağı bakınca yatay yön belirsizleşir: o anda son bilinen yön korunur
      if (Math.hypot(yonVektoru.x, yonVektoru.z) > 0.05) sonHedef = yonDerece(yonVektoru.x, yonVektoru.z);
      if (ilk) { aci = sonHedef; ilk = false; }
      else aci += aciFarki(sonHedef, ((aci % 360) + 360) % 360) * (1 - Math.exp(-gecen * YUMUSAKLIK));
      ciz();
    },
  };
}
