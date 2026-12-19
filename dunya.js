// dunya.js - acik dunya: 300x300 merkez arazinin disinda zemin parca parca uretilir.
// Oyuncu yaklasinca parca olusur, uzaklasinca silinir. Kose araligi ve doku
// merkez araziyle ayni oldugu icin ek yerinde yarik ya da kayma olmaz.
import * as THREE from "three";
import { yukseklik, bolgeRengi, suCukurlugu } from "./harita.js";
import { camurBagla } from "./camur.js"; // 1.8.3.4: ıslak killi zeminde çamur (köşe niteliği `camur` + ekran kartı kodu)
import { birikintiBagla } from "./birikinti.js"; // 1.8.3.5: alçak düz yerlerde su birikintisi (köşe niteliği `birik`)

const PARCA = 150;          // parca kenari (m)
const BOLME = 80;           // 150 / 80 = 1.875 m, merkez araziyle ayni
const MERKEZ_BOYU = 300;    // harita.js arazisinin boyu

function parcaOlustur(sutun, satir, malzeme) {
  const merkezX = -MERKEZ_BOYU / 2 + (sutun + 0.5) * PARCA;
  const merkezZ = -MERKEZ_BOYU / 2 + (satir + 0.5) * PARCA;
  const geometri = new THREE.PlaneGeometry(PARCA, PARCA, BOLME, BOLME);
  geometri.rotateX(-Math.PI / 2);
  geometri.translate(merkezX, 0, merkezZ);

  const konum = geometri.attributes.position;
  const normal = geometri.attributes.normal;
  const uv = geometri.attributes.uv;
  const renkler = new Float32Array(konum.count * 3);
  const camurlar = new Float32Array(konum.count);
  const birikler = new Float32Array(konum.count * 2);
  const birikSonuc = { cukur: 0, egim: 0 };
  const camurSonuc = { yatkinlik: 0 };
  const renk = new THREE.Color();
  const egim = new THREE.Vector3();
  const adim = PARCA / BOLME;

  for (let i = 0; i < konum.count; i++) {
    const x = konum.getX(i), z = konum.getZ(i);
    konum.setY(i, yukseklik(x, z));
    // Normal komsu yuksekliklerden: parca kenarinda isik cizgisi olusmaz.
    egim.set(
      yukseklik(x - adim, z) - yukseklik(x + adim, z),
      2 * adim,
      yukseklik(x, z - adim) - yukseklik(x, z + adim)
    ).normalize();
    normal.setXYZ(i, egim.x, egim.y, egim.z);
    uv.setXY(i, x / MERKEZ_BOYU + 0.5, 0.5 - z / MERKEZ_BOYU);
    bolgeRengi(x, z, renk, camurSonuc);
    renk.toArray(renkler, i * 3);
    camurlar[i] = camurSonuc.yatkinlik;
    suCukurlugu(x, z, birikSonuc);
    birikler[i * 2] = birikSonuc.cukur;
    birikler[i * 2 + 1] = birikSonuc.egim;
  }
  geometri.setAttribute("color", new THREE.BufferAttribute(renkler, 3));
  geometri.setAttribute("camur", new THREE.BufferAttribute(camurlar, 1));
  geometri.setAttribute("birik", new THREE.BufferAttribute(birikler, 2));
  geometri.computeBoundingSphere();

  const ag = new THREE.Mesh(geometri, malzeme);
  ag.receiveShadow = true;
  ag.userData.tip = "arazi";
  return ag;
}

export function dunyaOlustur({ arazi, menzil = 300 }) {
  const grup = new THREE.Group();
  const malzeme = new THREE.MeshStandardMaterial({
    map: arazi.material.map, vertexColors: true, roughness: 0.95, metalness: 0.02,
  });
  camurBagla(malzeme);
  birikintiBagla(malzeme);   // camurBagla'dan SONRA
  const parcalar = new Map();   // "sutun,satir" -> ag

  // Parcanin en yakin noktasinin oyuncuya uzakligi.
  function uzaklik(sutun, satir, konum) {
    const x0 = -MERKEZ_BOYU / 2 + sutun * PARCA, z0 = -MERKEZ_BOYU / 2 + satir * PARCA;
    const dx = Math.max(x0 - konum.x, 0, konum.x - x0 - PARCA);
    const dz = Math.max(z0 - konum.z, 0, konum.z - z0 - PARCA);
    return Math.hypot(dx, dz);
  }
  const merkezMi = (sutun, satir) => (sutun === 0 || sutun === 1) && (satir === 0 || satir === 1);

  // enCok: bu cagrida en fazla kac yeni parca kurulacagi (takilmayi onler).
  function guncelle(konum, enCok = 1) {
    for (const [anahtar, ag] of parcalar) {
      const [sutun, satir] = anahtar.split(",").map(Number);
      if (uzaklik(sutun, satir, konum) > menzil + PARCA / 2) {
        grup.remove(ag);
        ag.geometry.dispose();
        parcalar.delete(anahtar);
      }
    }
    const ortaSutun = Math.floor((konum.x + MERKEZ_BOYU / 2) / PARCA);
    const ortaSatir = Math.floor((konum.z + MERKEZ_BOYU / 2) / PARCA);
    const cap = Math.ceil(menzil / PARCA);
    const eksikler = [];
    for (let satir = ortaSatir - cap; satir <= ortaSatir + cap; satir++) {
      for (let sutun = ortaSutun - cap; sutun <= ortaSutun + cap; sutun++) {
        if (merkezMi(sutun, satir) || parcalar.has(sutun + "," + satir)) continue;
        const mesafe = uzaklik(sutun, satir, konum);
        if (mesafe <= menzil) eksikler.push({ sutun, satir, mesafe });
      }
    }
    eksikler.sort((a, b) => a.mesafe - b.mesafe);
    for (const { sutun, satir } of eksikler.slice(0, enCok)) {
      const ag = parcaOlustur(sutun, satir, malzeme);
      parcalar.set(sutun + "," + satir, ag);
      grup.add(ag);
    }
  }

  return { mesh: grup, guncelle };
}
