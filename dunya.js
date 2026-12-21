// dunya.js - acik dunya: 300x300 merkez arazinin disinda zemin parca parca uretilir.
// Oyuncu yaklasinca parca olusur, uzaklasinca silinir. Kose araligi ve doku
// merkez araziyle ayni oldugu icin ek yerinde yarik ya da kayma olmaz.
import * as THREE from "three";
import { yukseklik, bolgeRengi, suCukurlugu } from "./harita.js";
import { catlakBagla } from "./catlak.js"; // 1.10.1: çatlak toprak
import { camurBagla } from "./camur.js"; // 1.8.3.4: ıslak killi zeminde çamur (köşe niteliği `camur` + ekran kartı kodu)
import { birikintiBagla } from "./birikinti.js"; // 1.8.3.5: alçak düz yerlerde su birikintisi (köşe niteliği `birik`)

const PARCA = 150;          // parca kenari (m)
const BOLME = 80;           // 150 / 80 = 1.875 m, merkez araziyle ayni
const MERKEZ_BOYU = 300;    // harita.js arazisinin boyu

// fps-3: yeni parça tek karede kurulunca (~6500 köşe x ~18 yükseklik hesabı) 150-180 ms'lik takılma oluyordu.
// Parça artık kareler boyunca bütçeyle kurulur (köşe hesabı aynı, yalnız zamana yayılır); bitince sahneye eklenir.
// Parça menzil kenarında (sis sonu) belirdiği için birkaç kare gecikme görüntüyü değiştirmez.
const KARE_BUTCESI_MS = 3;

// fps-11 (açılış hızlandırma): açılışta (yükleme ekranı) yalnız oyuncuya ACILIS_YAKIN m içindeki uzak parçalar kurulur; kalanı
// oyun başladıktan sonra en yakından uzağa doğru, ilk ACILIS_SURESI_MS boyunca kare başına ACILIS_BUTCESI_MS ile (sonra normal bütçe) yüklenir.
// Parça işi ve görüntüsü aynıdır; yalnız uzak parçalar açılıştan birkaç saniye sonra belirir. Adrese ?acilis=tam eklenirse eski davranış (hepsi açılışta).
const ACILIS_YAKIN = 160;
const ACILIS_BUTCESI_MS = 6;
const ACILIS_SURESI_MS = 30000;

function parcaIsiOlustur(sutun, satir, malzeme) {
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

  const toplam = konum.count;
  let sira = 0;

  return {
    sutun, satir,
    // butceMs kadar çalışır; parça bittiyse true döner (Infinity: kesintisiz, tek seferde)
    ilerle(butceMs) {
      const bas = butceMs === Infinity ? 0 : performance.now();
      while (sira < toplam) {
        const i = sira;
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
        sira++;
        if (butceMs !== Infinity && (sira & 3) === 0 && performance.now() - bas > butceMs) return false;
      }
      return true;
    },
    // ilerle() true döndükten sonra çağrılır: bitmiş ağı verir
    sonuc() {
      geometri.setAttribute("color", new THREE.BufferAttribute(renkler, 3));
      geometri.setAttribute("camur", new THREE.BufferAttribute(camurlar, 1));
      geometri.setAttribute("birik", new THREE.BufferAttribute(birikler, 2));
      geometri.computeBoundingSphere();

      const ag = new THREE.Mesh(geometri, malzeme);
      ag.receiveShadow = true;
      ag.userData.tip = "arazi";
      return ag;
    },
    iptal() { geometri.dispose(); },
  };
}

// Eski, tek seferlik kurulum (açılışta tüm parçalar hemen gerekir).
function parcaOlustur(sutun, satir, malzeme) {
  const is = parcaIsiOlustur(sutun, satir, malzeme);
  is.ilerle(Infinity);
  return is.sonuc();
}

export function dunyaOlustur({ arazi, menzil = 300 }) {
  const grup = new THREE.Group();
  const malzeme = new THREE.MeshStandardMaterial({
    map: arazi.material.map, vertexColors: true, roughness: 0.95, metalness: 0.02,
  });
  camurBagla(malzeme);
  catlakBagla(malzeme);   // 1.10.1: camurBagla'nın değişkenlerini kullanır (sıra önemsiz, ikisi de bağlı olmalı)
  birikintiBagla(malzeme);   // camurBagla'dan SONRA
  const parcalar = new Map();   // "sutun,satir" -> ag
  const isler = new Map();      // "sutun,satir" -> kurulmakta olan parça işi (fps-3); her karede yalnız ilki ilerler
  const tamAcilis = new URLSearchParams(location.search).get("acilis") === "tam";   // fps-11 A/B: eski açılış
  let doldurmaBitisi = 0;       // fps-11: bu zamana (performance.now) kadar kare bütçesi ACILIS_BUTCESI_MS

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
    // Kurulmakta olan parça menzilden çıktıysa iptal
    for (const [anahtar, is] of isler) {
      if (uzaklik(is.sutun, is.satir, konum) > menzil + PARCA / 2) { is.iptal(); isler.delete(anahtar); }
    }
    const ortaSutun = Math.floor((konum.x + MERKEZ_BOYU / 2) / PARCA);
    const ortaSatir = Math.floor((konum.z + MERKEZ_BOYU / 2) / PARCA);
    const cap = Math.ceil(menzil / PARCA);
    const eksikler = [];
    for (let satir = ortaSatir - cap; satir <= ortaSatir + cap; satir++) {
      for (let sutun = ortaSutun - cap; sutun <= ortaSutun + cap; sutun++) {
        if (merkezMi(sutun, satir) || parcalar.has(sutun + "," + satir) || isler.has(sutun + "," + satir)) continue;
        const mesafe = uzaklik(sutun, satir, konum);
        if (mesafe <= menzil) eksikler.push({ sutun, satir, mesafe });
      }
    }
    eksikler.sort((a, b) => a.mesafe - b.mesafe);
    if (enCok === Infinity) {
      // Açılış: yakın olanlar hemen gerekir (?acilis=tam: hepsi); kalanı oyun sırasında bütçeyle yüklenir (fps-11)
      const hemen = tamAcilis ? eksikler : eksikler.filter((e) => e.mesafe <= ACILIS_YAKIN);
      if (!tamAcilis) doldurmaBitisi = performance.now() + ACILIS_SURESI_MS;
      for (const { sutun, satir } of hemen) {
        const ag = parcaOlustur(sutun, satir, malzeme);
        parcalar.set(sutun + "," + satir, ag);
        grup.add(ag);
      }
      return;
    }
    // Oyun sırasında: en yakın eksik parça bütçeyle kurulur (kare başına en çok KARE_BUTCESI_MS)
    if (isler.size === 0 && eksikler.length > 0) {
      const { sutun, satir } = eksikler[0];
      isler.set(sutun + "," + satir, parcaIsiOlustur(sutun, satir, malzeme));
    }
    const butce = performance.now() < doldurmaBitisi ? ACILIS_BUTCESI_MS : KARE_BUTCESI_MS;
    for (const [anahtar, is] of isler) {
      if (is.ilerle(butce)) {
        const ag = is.sonuc();
        parcalar.set(anahtar, ag);
        grup.add(ag);
        isler.delete(anahtar);
      }
      break; // her karede yalnız ilk iş
    }
  }

  return { mesh: grup, guncelle };
}
