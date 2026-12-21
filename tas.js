// tas.js — TAŞ VE KAYALAR (aşama 2/5, parça: taş/kaya)
// Dış model/resim yok: geometri ve doku tamamen koddan üretilir.
// Kullanım: const tas = tasOlustur(); sahne.add(tas.mesh);   (her karede tas.guncelle(konum, oncekiKonum, dt))
//
// Taşın görünen yüzeyi = çarpışma yüzeyi (dışbükey zarf). Tek taşlar ağırlık merkezi desteklenen bir yüzün üstünde
// başlar; yığınlar ayrı küçük fizik dünyasında kare kare oturtulur; devrilme/yuvarlanmayı Rapier hesaplar.
//
// Bütçe: 3 kaya çeşidi x ~320 üçgen (zarf alınca biraz azalır). Çeşit başına tek InstancedMesh (3 çizim çağrısı).
// Masaüstünde ~900 taş (320 üçgen/taş), dokunmatik ekranda ~500 taş (180 üçgen/taş).

import * as THREE from "three";
import { yukseklik } from "./harita.js";
import { tesviyeIcinde } from "./tesviye.js";
// Dışbükey zarf: ConvexGeometry/ConvexHull (c) three.js yazarları, MIT. Kayanın görünen yüzeyi bununla çıkar.
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";
// Rapier fizik motoru (Apache-2.0, (c) Dimforge): temas, agirlik merkezi, devrilme, yuvarlanma.
import RAPIER from "@dimforge/rapier3d-compat";

await RAPIER.init();

// ---------------------------------------------------------------------------
// Yardımcılar: tohumlu rastgele + gürültü (aynı açılış = aynı dağılım)
// ---------------------------------------------------------------------------

function tohumluUretec(tohum) {
  let durum = tohum >>> 0;
  return () => {
    durum = (durum + 0x6d2b79f5) >>> 0;
    let t = Math.imul(durum ^ (durum >>> 15), durum | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tam sayı ızgara noktası için 0..1 arası sabit değer.
function karma(i, j, k, tohum) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683) ^ Math.imul(tohum, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const yumusat = (t) => t * t * (3 - 2 * t);
const karistir = (a, b, t) => a + (b - a) * t;

function gurultu2(x, z, tohum) {
  const x0 = Math.floor(x), z0 = Math.floor(z);
  const ux = yumusat(x - x0), uz = yumusat(z - z0);
  return karistir(
    karistir(karma(x0, z0, 0, tohum), karma(x0 + 1, z0, 0, tohum), ux),
    karistir(karma(x0, z0 + 1, 0, tohum), karma(x0 + 1, z0 + 1, 0, tohum), ux),
    uz
  );
}

function gurultu3(x, y, z, tohum) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const ux = yumusat(x - x0), uy = yumusat(y - y0), uz = yumusat(z - z0);
  const alt = (zz) =>
    karistir(
      karistir(karma(x0, y0, zz, tohum), karma(x0 + 1, y0, zz, tohum), ux),
      karistir(karma(x0, y0 + 1, zz, tohum), karma(x0 + 1, y0 + 1, zz, tohum), ux),
      uy
    );
  return karistir(alt(z0), alt(z0 + 1), uz);
}

// Doku için "dikişsiz" (kenarları birbirine bağlanan) gürültü: periyot kadar ızgara.
function donguluGurultu(x, y, periyot, tohum) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const ux = yumusat(x - x0), uy = yumusat(y - y0);
  const dongu = (n) => ((n % periyot) + periyot) % periyot;
  return karistir(
    karistir(karma(dongu(x0), dongu(y0), 0, tohum), karma(dongu(x0 + 1), dongu(y0), 0, tohum), ux),
    karistir(karma(dongu(x0), dongu(y0 + 1), 0, tohum), karma(dongu(x0 + 1), dongu(y0 + 1), 0, tohum), ux),
    uy
  );
}

// ---------------------------------------------------------------------------
// Kaya dokusu (Canvas): gri-kahve zemin, benekler, likenli lekeler, çatlaklar
// ---------------------------------------------------------------------------

function kayaDokusuUret(rastgele) {
  const boyut = 256;
  const tuval = document.createElement("canvas");
  tuval.width = tuval.height = boyut;
  const ctx = tuval.getContext("2d");
  const goruntu = ctx.createImageData(boyut, boyut);

  for (let y = 0; y < boyut; y++) {
    for (let x = 0; x < boyut; x++) {
      const u = x / boyut, v = y / boyut;
      const buyuk = donguluGurultu(u * 4, v * 4, 4, 3);
      const orta = donguluGurultu(u * 16, v * 16, 16, 7);
      const ince = donguluGurultu(u * 64, v * 64, 64, 13);
      const ton = buyuk * 0.5 + orta * 0.3 + ince * 0.2;

      let r = 88 + ton * 84;
      let g = 82 + ton * 76;
      let b = 72 + ton * 66;

      // Likenli, yosunumsu sarı-yeşil lekeler (seyrek)
      const liken = donguluGurultu(u * 8 + 0.5, v * 8 + 0.5, 8, 29);
      if (liken > 0.7) {
        const pay = Math.min(1, (liken - 0.7) * 3) * 0.55;
        r = karistir(r, 118, pay);
        g = karistir(g, 124, pay);
        b = karistir(b, 66, pay);
      }

      const benek = (rastgele() - 0.5) * 22; // ince tanecik
      const i = (y * boyut + x) * 4;
      goruntu.data[i] = Math.max(0, Math.min(255, r + benek));
      goruntu.data[i + 1] = Math.max(0, Math.min(255, g + benek));
      goruntu.data[i + 2] = Math.max(0, Math.min(255, b + benek));
      goruntu.data[i + 3] = 255;
    }
  }
  ctx.putImageData(goruntu, 0, 0);

  // Çatlak çizgileri: rastgele yürüyüşle kırık çizgi, ara sıra dallanma.
  ctx.lineCap = "round";
  const catlakCiz = (x, y, aci, parcaSayisi, kalinlik) => {
    ctx.strokeStyle = "rgba(28,24,20,0.6)";
    ctx.lineWidth = kalinlik;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let p = 0; p < parcaSayisi; p++) {
      aci += (rastgele() - 0.5) * 1.1;
      const uzunluk = 8 + rastgele() * 16;
      x += Math.cos(aci) * uzunluk;
      y += Math.sin(aci) * uzunluk;
      ctx.lineTo(x, y);
      if (rastgele() < 0.18 && kalinlik > 0.8) catlakCiz(x, y, aci + (rastgele() - 0.5) * 2.2, 3, kalinlik * 0.6);
    }
    ctx.stroke();
  };
  for (let c = 0; c < 14; c++) {
    catlakCiz(rastgele() * boyut, rastgele() * boyut, rastgele() * Math.PI * 2, 4 + Math.floor(rastgele() * 5), 1.4);
  }

  const doku = new THREE.CanvasTexture(tuval);
  doku.wrapS = doku.wrapT = THREE.RepeatWrapping;
  doku.colorSpace = THREE.SRGBColorSpace;
  doku.anisotropy = 4;
  return doku;
}

// ---------------------------------------------------------------------------
// Kaya geometrisi: ikosahedron (detay 3 = 320 üçgen) gürültüyle bozulur, yassıltılır.
// ---------------------------------------------------------------------------

// Üç kaya çeşidi. yassilik: yükseklik oranı, gerilme: yatay uzama.
const KAYA_CESITLERI = [
  { tohum: 11, genlik: 0.22, frekans: 1.3, yassilik: 0.72, gerilmeX: 1.0, gerilmeZ: 1.0, agirlik: 0.4 }, // yuvarlak taş
  { tohum: 47, genlik: 0.34, frekans: 2.1, yassilik: 0.6, gerilmeX: 1.1, gerilmeZ: 0.9, agirlik: 0.35 }, // köşeli kaya
  { tohum: 93, genlik: 0.2, frekans: 1.6, yassilik: 0.38, gerilmeX: 1.3, gerilmeZ: 1.0, agirlik: 0.25 }, // yassı taş
];

// Görünen yüzey = çarpışma yüzeyi: gürültüyle bozulan noktaların DIŞBÜKEY ZARFI taşın kendisidir.
// Fizik gövdesi de aynı noktalardan kurulur; böylece taş ne havada durur ne zemine/komşusuna gömülür.
function kayaGeometrisiUret(cesit, ayrinti) {
  const ikosahedron = new THREE.IcosahedronGeometry(1, ayrinti); // indexsiz: köşeler tekrarlı
  const kaynak = ikosahedron.attributes.position;
  const yon = new THREE.Vector3();
  const noktalar = [];
  const gorulen = new Set();

  // Aynı konumdaki köşeler aynı değeri alır (gürültü yalnızca yöne bağlı); her nokta bir kez alınır.
  for (let i = 0; i < kaynak.count; i++) {
    yon.fromBufferAttribute(kaynak, i).normalize();
    const anahtar = Math.round(yon.x * 1e4) + "_" + Math.round(yon.y * 1e4) + "_" + Math.round(yon.z * 1e4);
    if (gorulen.has(anahtar)) continue;
    gorulen.add(anahtar);
    const p = cesit.frekans;
    const n =
      gurultu3(yon.x * p + 10, yon.y * p + 10, yon.z * p + 10, cesit.tohum) * 0.65 +
      gurultu3(yon.x * p * 2.3 + 40, yon.y * p * 2.3 + 40, yon.z * p * 2.3 + 40, cesit.tohum + 1) * 0.35;
    const olcek = 1 + (n - 0.5) * 2 * cesit.genlik;
    noktalar.push(new THREE.Vector3(
      yon.x * olcek * cesit.gerilmeX,
      yon.y * olcek * cesit.yassilik,
      yon.z * olcek * cesit.gerilmeZ
    ));
  }
  ikosahedron.dispose();

  const geometri = new ConvexGeometry(noktalar); // indexsiz üçgen listesi, dışa bakan yüzler
  const pozisyon = geometri.attributes.position;

  // Yüz normallerini hesapla, her yüze baskın eksene göre UV ver (kutu eşleme).
  geometri.computeVertexNormals();
  const normal = geometri.attributes.normal;
  const uvDizisi = new Float32Array(pozisyon.count * 2);
  for (let ucgen = 0; ucgen < pozisyon.count; ucgen += 3) {
    const nx = Math.abs(normal.getX(ucgen)), ny = Math.abs(normal.getY(ucgen)), nz = Math.abs(normal.getZ(ucgen));
    for (let k = 0; k < 3; k++) {
      const i = ucgen + k;
      const x = pozisyon.getX(i), y = pozisyon.getY(i), z = pozisyon.getZ(i);
      let u, v;
      if (ny >= nx && ny >= nz) { u = x; v = z; }
      else if (nx >= nz) { u = z; v = y; }
      else { u = x; v = y; }
      uvDizisi[i * 2] = u * 0.8;
      uvDizisi[i * 2 + 1] = v * 0.8;
    }
  }
  geometri.setAttribute("uv", new THREE.BufferAttribute(uvDizisi, 2));

  // Yumuşak (gerçekçi) gölgeleme: aynı konumdaki köşelerin normallerini ortala.
  const toplam = new Map();
  const anahtar = (i) =>
    Math.round(pozisyon.getX(i) * 1e4) + "_" + Math.round(pozisyon.getY(i) * 1e4) + "_" + Math.round(pozisyon.getZ(i) * 1e4);
  for (let i = 0; i < pozisyon.count; i++) {
    const a = anahtar(i);
    const t = toplam.get(a) || [0, 0, 0];
    t[0] += normal.getX(i); t[1] += normal.getY(i); t[2] += normal.getZ(i);
    toplam.set(a, t);
  }
  const yumusakNormal = new THREE.Vector3();
  for (let i = 0; i < pozisyon.count; i++) {
    const t = toplam.get(anahtar(i));
    yumusakNormal.set(t[0], t[1], t[2]).normalize();
    normal.setXYZ(i, yumusakNormal.x, yumusakNormal.y, yumusakNormal.z);
  }
  normal.needsUpdate = true;
  geometri.computeBoundingSphere();
  return geometri;
}

// ---------------------------------------------------------------------------
// Toprak izi: kalkan taşın altında kalan, kenarı düzensiz ve yumuşak toprak.
// ---------------------------------------------------------------------------

function toprakDokusuUret(yumusakKenar = true) {
  const boyut = 128;
  const tuval = document.createElement("canvas");
  tuval.width = tuval.height = boyut;
  const ctx = tuval.getContext("2d");
  const goruntu = ctx.createImageData(boyut, boyut);
  for (let y = 0; y < boyut; y++) {
    for (let x = 0; x < boyut; x++) {
      const tane = donguluGurultu(x / 4, y / 4, 32, 51) * 0.6 + donguluGurultu(x / 2, y / 2, 64, 57) * 0.4;
      const kenar = Math.hypot(x - 63.5, y - 63.5) / 64 + (donguluGurultu(x / 16, y / 16, 8, 61) - 0.5) * 0.3;
      const i = (y * boyut + x) * 4;
      const ton = 0.65 + tane * 0.7;
      goruntu.data[i] = 255 * Math.min(1, ton);
      goruntu.data[i + 1] = 250 * Math.min(1, ton);
      goruntu.data[i + 2] = 245 * Math.min(1, ton);
      goruntu.data[i + 3] = yumusakKenar ? 255 * Math.max(0, Math.min(1, (0.98 - kenar) / 0.18)) : 255;
    }
  }
  ctx.putImageData(goruntu, 0, 0);
  const doku = new THREE.CanvasTexture(tuval);
  doku.colorSpace = THREE.SRGBColorSpace;
  return doku;
}

// Arazi ağının (harita.js: 300 m, 160 bölme) gerçek üçgen yüzeyi: iz yere tam otursun.
function araziYuzeyi(x, z, haritaBoyutu, normal) {
  const hucre = haritaBoyutu / 160;
  const i = Math.floor((x + haritaBoyutu / 2) / hucre), j = Math.floor((z + haritaBoyutu / 2) / hucre);
  const x0 = i * hucre - haritaBoyutu / 2, z0 = j * hucre - haritaBoyutu / 2;
  const u = (x - x0) / hucre, v = (z - z0) / hucre;
  const h10 = yukseklik(x0 + hucre, z0), h01 = yukseklik(x0, z0 + hucre);
  if (u + v <= 1) {
    const h00 = yukseklik(x0, z0);
    normal.set(h00 - h10, hucre, h00 - h01).normalize();
    return h00 + (h10 - h00) * u + (h01 - h00) * v;
  }
  const h11 = yukseklik(x0 + hucre, z0 + hucre);
  normal.set(h01 - h11, hucre, h10 - h11).normalize();
  return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
}

// Taşın oturacağı zemin: formül (yukseklik) değil, ekranda çizilen arazi üçgeni.
const gecici = new THREE.Vector3();
const zeminYuzeyi = (x, z, haritaBoyutu) => araziYuzeyi(x, z, haritaBoyutu, gecici);

// Görünen yüzey çarpışma yüzeyiyle aynı olduğu için taş gömülmez; yalnızca 3 mm'lik gölgeleme payı kalır.
const oturmaPayi = () => 0.003;

const FIZIK_ZEMIN_SURTUNMESI = 0.9;
const ACISAL_SONUM = 0.9; // dönmeyi yavaşlatan sürtünme (devrilme/yuvarlanma hızını belirler)
const KAYA_SURTUNMESI = 0.8;

// Fizik zemini: harita.js'deki arazi agiyla ayni ucgenler.
function fizikDunyasiKur(haritaBoyutu) {
  const dunya = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const zemin = new THREE.PlaneGeometry(haritaBoyutu, haritaBoyutu, 160, 160).rotateX(-Math.PI / 2);
  const kose = zemin.attributes.position;
  for (let i = 0; i < kose.count; i++) kose.setY(i, yukseklik(kose.getX(i), kose.getZ(i)));
  dunya.createCollider(RAPIER.ColliderDesc.trimesh(kose.array, new Uint32Array(zemin.index.array)).setFriction(FIZIK_ZEMIN_SURTUNMESI));
  zemin.dispose();
  return dunya;
}

// Küçük fizik dünyası: yalnız bir yığının çevresindeki arazi hücreleri (ana zeminle AYNI üçgenler).
// Yığın burada oturtulur; ana dünyayı ve oyunu yavaşlatmaz.
function yerelFizikDunyasiKur(merkezX, merkezZ, yarimGenislik, haritaBoyutu) {
  const dunya = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const hucre = haritaBoyutu / 160;
  const yarim = haritaBoyutu / 2;
  const i0 = Math.max(0, Math.floor((merkezX - yarimGenislik + yarim) / hucre));
  const i1 = Math.min(159, Math.floor((merkezX + yarimGenislik + yarim) / hucre));
  const j0 = Math.max(0, Math.floor((merkezZ - yarimGenislik + yarim) / hucre));
  const j1 = Math.min(159, Math.floor((merkezZ + yarimGenislik + yarim) / hucre));
  const sutun = i1 - i0 + 2;
  const satir = j1 - j0 + 2;
  const koseler = new Float32Array(sutun * satir * 3);
  for (let j = 0; j < satir; j++) {
    for (let i = 0; i < sutun; i++) {
      const x = (i0 + i) * hucre - yarim, z = (j0 + j) * hucre - yarim;
      koseler.set([x, yukseklik(x, z), z], (j * sutun + i) * 3);
    }
  }
  const sira = [];
  for (let j = 0; j < satir - 1; j++) {
    for (let i = 0; i < sutun - 1; i++) {
      // PlaneGeometry ile aynı bölünme: (a,b,d) ve (b,c,d)
      const a = j * sutun + i, d = a + 1, b = a + sutun, c = b + 1;
      sira.push(a, b, d, b, c, d);
    }
  }
  dunya.createCollider(RAPIER.ColliderDesc.trimesh(koseler, new Uint32Array(sira)).setFriction(FIZIK_ZEMIN_SURTUNMESI));
  return dunya;
}

// ---------------------------------------------------------------------------
// Taşın ağırlık yapısı: ağırlık merkezi ve kararlı oturuş yüzleri
// ---------------------------------------------------------------------------

// Birim ölçekteki zarftan: benzersiz köşeler, ağırlık merkezi (hacim ağırlıklı), dış yarıçap.
// Ağırlık merkezi ölçeğe doğrusal bağlıdır: gerçek taşta merkez = bu merkez * ölçek.
function kayaVerisiCikar(geometri) {
  const p = geometri.attributes.position;
  const benzersiz = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), capraz = new THREE.Vector3();
  const merkez = new THREE.Vector3();
  let hacim = 0, kure = 0;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const v = a.dot(capraz.crossVectors(b, c)) / 6; // orijinden dört yüzlü
    hacim += v;
    merkez.add(a.clone().add(b).add(c).multiplyScalar(v / 4));
  }
  merkez.divideScalar(hacim);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    benzersiz.set(Math.round(x * 1e5) + "_" + Math.round(y * 1e5) + "_" + Math.round(z * 1e5), [x, y, z]);
    kure = Math.max(kure, Math.hypot(x, y, z));
  }
  const tepeler = new Float32Array(benzersiz.size * 3);
  let k = 0;
  for (const nokta of benzersiz.values()) { tepeler.set(nokta, k); k += 3; }
  return { tepeler, merkez, kure, ucgenler: p.array };
}

// Ölçeklenmiş benzersiz köşeler (fizik gövdesinin şekli).
function olceklenmisTepeler(veri, olcek) {
  const sonuc = new Float32Array(veri.tepeler.length);
  for (let i = 0; i < veri.tepeler.length; i += 3) {
    sonuc[i] = veri.tepeler[i] * olcek.x;
    sonuc[i + 1] = veri.tepeler[i + 1] * olcek.y;
    sonuc[i + 2] = veri.tepeler[i + 2] * olcek.z;
  }
  return sonuc;
}

// Kararlı oturuş: taş bir yüzünün üstünde, yüzü zemine yatık dururken AĞIRLIK MERKEZİNDEN İNEN DÜŞEY
// çizgi o yüzün içine düşüyorsa kararlıdır; dışına düşüyorsa taş o yöne devrilir. Eğimli zeminde
// düşey çizgi yüze dik olmadığından deneme, her yüz için gerçek yerçekimi yönüyle yapılır.
// Geniş ve alçak yüzler daha olası seçilir. Sonuç: taşın dönüşü (hedefDonus'a yazılır).
const kdA = new THREE.Vector3(), kdB = new THREE.Vector3(), kdC = new THREE.Vector3();
const kdN = new THREE.Vector3(), kdM = new THREE.Vector3(), kdG = new THREE.Vector3(), kdP = new THREE.Vector3();
const kdAB = new THREE.Vector3(), kdAC = new THREE.Vector3(), kdAP = new THREE.Vector3();
const kdYuz = new THREE.Quaternion(), kdTam = new THREE.Quaternion();
const KD_ASAGI = new THREE.Vector3(0, -1, 0), KD_YUKARI = new THREE.Vector3(0, 1, 0);
function kararliDurusHesapla(veri, olcek, zeminNormali, rastgele, hedefDonus) {
  const u = veri.ucgenler;
  const donme = new THREE.Quaternion().setFromAxisAngle(KD_YUKARI, rastgele() * Math.PI * 2);
  const egim = new THREE.Quaternion().setFromUnitVectors(KD_YUKARI, zeminNormali);
  const yataySonrasi = egim.clone().multiply(donme); // yüz yatırıldıktan sonra uygulanır
  kdM.copy(veri.merkez).multiply(olcek);

  const adaylar = []; // marjlı kararlı yüzler
  let toplamAgirlik = 0;
  let enIyi = null; // hiçbiri marjı geçmezse: izdüşümü en içeride kalan yüz
  for (let i = 0; i < u.length; i += 9) {
    kdA.set(u[i] * olcek.x, u[i + 1] * olcek.y, u[i + 2] * olcek.z);
    kdB.set(u[i + 3] * olcek.x, u[i + 4] * olcek.y, u[i + 5] * olcek.z);
    kdC.set(u[i + 6] * olcek.x, u[i + 7] * olcek.y, u[i + 8] * olcek.z);
    kdAB.subVectors(kdB, kdA); kdAC.subVectors(kdC, kdA);
    kdN.crossVectors(kdAB, kdAC);
    const alan = kdN.length() * 0.5;
    if (alan < 1e-9) continue;
    kdN.normalize();
    const yukseklikM = kdN.dot(kdA) - kdN.dot(kdM); // ağırlık merkezinin yüze dik uzaklığı
    if (yukseklikM <= 1e-6) continue;

    // Bu yüz yere yatırılınca yerçekimi taşın kendi uzayında nereye bakar?
    kdYuz.setFromUnitVectors(kdN, KD_ASAGI);
    kdTam.copy(yataySonrasi).multiply(kdYuz);
    kdG.copy(KD_ASAGI).applyQuaternion(kdTam.clone().invert());
    const dikBilesen = kdN.dot(kdG);
    if (dikBilesen < 0.2) continue; // yüz yerçekimine karşı dik duramaz (çok dik yamaç)

    // Ağırlık merkezinden yerçekimi yönünde inen çizginin yüz düzlemini deldiği nokta
    kdP.copy(kdM).addScaledVector(kdG, yukseklikM / dikBilesen);
    kdAP.subVectors(kdP, kdA);
    const d00 = kdAB.dot(kdAB), d01 = kdAB.dot(kdAC), d11 = kdAC.dot(kdAC);
    const d20 = kdAP.dot(kdAB), d21 = kdAP.dot(kdAC);
    const payda = d00 * d11 - d01 * d01;
    if (Math.abs(payda) < 1e-12) continue;
    const v = (d11 * d20 - d01 * d21) / payda, w = (d00 * d21 - d01 * d20) / payda, uu = 1 - v - w;
    const icerde = Math.min(uu, v, w); // 0 kenar, 1/3 tam orta
    const aday = { yuz: kdTam.clone(), agirlik: alan / yukseklikM, icerde };
    if (!enIyi || icerde > enIyi.icerde) enIyi = aday;
    if (icerde >= 0.15) { adaylar.push(aday); toplamAgirlik += aday.agirlik; }
  }
  let secilen = enIyi;
  if (adaylar.length > 0) {
    let secim = rastgele() * toplamAgirlik;
    secilen = adaylar[adaylar.length - 1];
    for (const aday of adaylar) {
      secim -= aday.agirlik;
      if (secim <= 0) { secilen = aday; break; }
    }
  }
  if (secilen) hedefDonus.copy(secilen.yuz);
  else hedefDonus.copy(yataySonrasi); // hiç yüz bulunamadı (olmamalı): düz bırak
}

// ---------------------------------------------------------------------------
// Dağılım ve oluşturma
// ---------------------------------------------------------------------------

export function tasOlustur({ haritaBoyutu = 300 } = {}) {
  const dokunmatik = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const hedefSayi = dokunmatik ? 500 : 900;
  const rastgele = tohumluUretec(20261217);
  const aralik = (alt, ust) => alt + (ust - alt) * rastgele();

  const sinir = haritaBoyutu / 2 - 10; // kenardan 10 m içeride kal
  const bosYaricap = 6; // başlangıç noktası (0,0) çevresi boş

  // Çeşit başına matris ve renk listeleri.
  const cesitler = KAYA_CESITLERI.map(() => ({ matrisler: [], renkler: [] }));
  let yerlesen = 0;
  const gommeZari = tohumluUretec(4242);
  const daireler = []; // her taşın zeminde kapladığı alan: { x, z, yaricap }
  const geometriler = KAYA_CESITLERI.map((cesit) => kayaGeometrisiUret(cesit, dokunmatik ? 2 : 3));
  const kayaVerisi = geometriler.map(kayaVerisiCikar); // zarf köşeleri, ağırlık merkezi, kararlı yüzler
  const dunya = fizikDunyasiKur(haritaBoyutu);
  const AGIR = 0.3; // bu yarıçaptan büyük taşı oyuncu itemez

  const konum = new THREE.Vector3();
  const donus = new THREE.Quaternion();
  const olcek = new THREE.Vector3();
  const euler = new THREE.Euler();
  const matris = new THREE.Matrix4();
  const renk = new THREE.Color();

  function cesitSec() {
    let kalan = rastgele();
    for (let i = 0; i < KAYA_CESITLERI.length; i++) {
      kalan -= KAYA_CESITLERI[i].agirlik;
      if (kalan <= 0) return i;
    }
    return 0;
  }

  // boyut: taşın toplam genişliği (m). Zemine oturtur, hafifçe gömer.
  function yerlestir(x, z, boyut, yigin = null) {
    if (Math.abs(x) > sinir || Math.abs(z) > sinir) return false;
    if (Math.hypot(x, z) < bosYaricap) return false;

    const c = cesitSec();
    const cesit = KAYA_CESITLERI[c];
    const yariCap = boyut * 0.5;
    const egim = boyut > 1 ? 0.18 : 0.4;
    euler.set((rastgele() - 0.5) * egim, rastgele() * Math.PI * 2, (rastgele() - 0.5) * egim);
    donus.setFromEuler(euler);
    olcek.set(yariCap * aralik(0.85, 1.15), yariCap * aralik(0.9, 1.1), yariCap * aralik(0.85, 1.15));
    const yaricap = 0.45 * (olcek.x * cesit.gerilmeX + olcek.z * cesit.gerilmeZ);
    if (!yigin && daireler.some((d) => Math.hypot(d.x - x, d.z - z) < (d.yaricap + yaricap) * 1.1)) return false;
    if (tesviyeIcinde(x, z, yaricap)) return false; // yapı tabanına (1.6.8) taş konmaz

    // Burada yalnızca taşın tarifi (yeri, boyu) çıkar. Gövdesi oyuncu yaklaşınca kurulur.
    let gomme = 0;
    if (!yigin && yaricap >= 0.1 && gommeZari() < 0.4) {
      gomme = Math.min(0.45, 2 * (0.45 + gommeZari() * 0.25) * olcek.y * cesit.yassilik);
    }
    // Duruş tohumu konumdan türer (rastgele diziyi kaydırmaz: taş dağılımı eskisiyle aynı kalır).
    const duruTohumu = (Math.imul(Math.round(x * 1000), 73856093) ^ Math.imul(Math.round(z * 1000), 19349663) ^ Math.round(boyut * 1000)) >>> 0;
    daireler.push({
      x, z, yaricap, c, yariCap, yassilik: cesit.yassilik, duruTohumu, daireX: x, daireZ: z, katSirasi: yigin ? yigin.katSirasi : 0,
      konum: new THREE.Vector3(x, yukseklik(x, z), z), donus: donus.clone(), olcek: olcek.clone(),
      mx: yigin ? yigin.x : x, mz: yigin ? yigin.z : z, // yığın taşları birlikte yüklenir
      govde: null, yigin: !!yigin, oturtmada: false, gomme, temasY: null, izVar: false, oturuyor: false, uyuyor: true,
    });

    // Hafif ton farkı: bazı taşlar daha koyu/sıcak, bazıları daha açık/soğuk.
    const parlaklik = aralik(0.72, 1.05);
    renk.setRGB(
      parlaklik * aralik(0.94, 1.06),
      parlaklik * aralik(0.94, 1.06),
      parlaklik * aralik(0.92, 1.08)
    );

    cesitler[c].matrisler.push(matris.clone());
    cesitler[c].renkler.push(renk.clone());
    daireler[daireler.length - 1].renk = renk.clone();
    yerlesen++;
    return true;
  }

  // Küme maskesi: taşlar belli bölgelerde toplanır, aralar boş kalır.
  function kumeOlasiligi(x, z) {
    const kume = gurultu2(x * 0.022, z * 0.022, 5) * 0.7 + gurultu2(x * 0.09, z * 0.09, 9) * 0.3;
    const t = Math.max(0, Math.min(1, (kume - 0.48) / 0.25));
    return t * t + 0.04;
  }

  // Yığınlar: geniş taban, üstte giderek daralan iki kat.
  // yayilma: merkezden en çok uzaklık (m), yukselti: tabandan yükseklik (m).
  const YIGIN_KATLARI = [
    { adet: 10, yayilma: 1.0, enAz: 0.35, enCok: 0.75, yukselti: 0 },
    { adet: 6, yayilma: 0.5, enAz: 0.3, enCok: 0.55, yukselti: 0.17 },
    { adet: 3, yayilma: 0.2, enAz: 0.25, enCok: 0.4, yukselti: 0.34 },
  ];
  function yiginKur(x, z) {
    YIGIN_KATLARI.forEach((kat, katSirasi) => {
      for (let k = 0; k < kat.adet; k++) {
        const aci = rastgele() * Math.PI * 2;
        const uzaklik = Math.sqrt(rastgele()) * kat.yayilma;
        yerlestir(x + Math.cos(aci) * uzaklik, z + Math.sin(aci) * uzaklik, aralik(kat.enAz, kat.enCok),
          { x, z, yayilma: kat.yayilma, ustKat: kat.yukselti > 0, katSirasi });
      }
    });
  }
  yiginKur(3, -11); // başlangıca yakın: telefonda hemen görülsün
  const yiginSayisi = dokunmatik ? 12 : 22;
  for (let i = 1; i < yiginSayisi; i++) yiginKur(aralik(-110, 110), aralik(-110, 110));

  const enCokDeneme = hedefSayi * 120;
  for (let deneme = 0; deneme < enCokDeneme && yerlesen < hedefSayi; deneme++) {
    const x = aralik(-sinir, sinir);
    const z = aralik(-sinir, sinir);
    if (rastgele() > kumeOlasiligi(x, z)) continue;

    // Boyut: çoğu küçük (0.1-0.5 m), bir kısmı orta (0.5-1 m), birkaç kaya (1-2.5 m).
    const zar = rastgele();
    let boyut;
    if (zar < 0.03) boyut = aralik(1.0, 2.5);
    else if (zar < 0.15) boyut = aralik(0.5, 1.0);
    else boyut = 0.1 + 0.4 * rastgele() * rastgele();

    if (!yerlestir(x, z, boyut)) continue;

    // Büyük taşların dibinde birkaç ufak taş (gerçekçi serpinti).
    if (boyut > 0.5) {
      const ek = boyut > 1 ? 4 : 2;
      for (let k = 0; k < ek && yerlesen < hedefSayi; k++) {
        const aci = rastgele() * Math.PI * 2;
        const uzaklik = boyut * aralik(0.7, 1.5);
        yerlestir(x + Math.cos(aci) * uzaklik, z + Math.sin(aci) * uzaklik, aralik(0.1, 0.3));
      }
    }
  }

  // Ortak malzeme: tek doku, bump olarak da kullanılır (ek doku maliyeti yok).
  const doku = kayaDokusuUret(tohumluUretec(77));
  const malzeme = new THREE.MeshStandardMaterial({
    map: doku,
    bumpMap: doku,
    bumpScale: 1.0,
    roughness: 0.9,
    metalness: 0.0,
  });

  const grup = new THREE.Group();
  grup.userData.tip = "tas";
  const ornekler = [];
  KAYA_CESITLERI.forEach((cesit, c) => {
    const adet = cesitler[c].matrisler.length;
    if (adet === 0) return;
    const mesh = new THREE.InstancedMesh(geometriler[c], malzeme, adet);
    for (let i = 0; i < adet; i++) mesh.setColorAt(i, cesitler[c].renkler[i]);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    ornekler[c] = mesh;
    grup.add(mesh);
  });

  // ---- Toprak izleri: nemli (koyu, parlak) ve kuru (açık, mat) ----
  const izler = []; // çim bitmeyen eski taş yerleri: { x, z, yaricap }
  const izGeometrisi = new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2);
  const toprakDokusu = toprakDokusuUret();
  const izMeshi = (renkKodu, puruz) => {
    const mesh = new THREE.InstancedMesh(izGeometrisi, new THREE.MeshStandardMaterial({
      color: renkKodu, map: toprakDokusu, roughness: puruz, metalness: 0,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }), daireler.length);
    mesh.count = 0;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    grup.add(mesh);
    return mesh;
  };
  const nemliIz = izMeshi(0x2e1d10, 0.55);
  const kuruIz = izMeshi(0x6e5034, 1.0);
  const yukariYon = new THREE.Vector3(0, 1, 0);
  const zeminNormali = new THREE.Vector3();
  const izNesnesi = new THREE.Object3D();

  // Alçak yerler ve bazı bölgeler nemli kalır.
  const nemliMi = (x, z) => gurultu2(x * 0.06, z * 0.06, 71) * 0.65 + (1 - yukseklik(x, z) / 9.6) * 0.35 > 0.52;
  // Çanak için kenarı saydam olmayan toprak dokusu (saydamlık köşe renginden gelir).
  const toprakIcDokusu = toprakDokusuUret(false);

  function izBirak(tasi) {
    const { x, z, yaricap } = tasi;
    izler.push({ x, z, yaricap });
    const mesh = nemliMi(x, z) ? nemliIz : kuruIz;
    const y = araziYuzeyi(x, z, haritaBoyutu, zeminNormali);
    izNesnesi.position.set(x, y + 0.008, z);
    izNesnesi.quaternion.setFromUnitVectors(yukariYon, zeminNormali);
    izNesnesi.rotateY(Math.random() * Math.PI * 2);
    izNesnesi.scale.setScalar(yaricap * 1.25);
    izNesnesi.updateMatrix();
    const ton = 0.85 + Math.random() * 0.3;
    mesh.setMatrixAt(mesh.count, izNesnesi.matrix);
    mesh.setColorAt(mesh.count, renk.setRGB(ton, ton * (0.95 + Math.random() * 0.1), ton));
    mesh.count++;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }

  // ---- Çukurlar: arazinin o dairesi çizilmez, yerine toprak çanak konur ----
  const EN_COK_CUKUR = 32; // dolunca en eski çukur kapanıp düz toprak izine döner
  const cukurlar = [];
  const cukurUniformlari = {
    uCukurlar: { value: Array.from({ length: EN_COK_CUKUR }, () => new THREE.Vector3()) },
    uCukurSayisi: { value: 0 },
  };

  function araziyeBagla(arazi) {
    arazi.material.onBeforeCompile = (golgelendirici) => {
      Object.assign(golgelendirici.uniforms, cukurUniformlari);
      golgelendirici.vertexShader = "varying vec2 vCukurXZ;\n" + golgelendirici.vertexShader.replace(
        "#include <begin_vertex>", "#include <begin_vertex>\nvCukurXZ = position.xz;");
      golgelendirici.fragmentShader =
        "varying vec2 vCukurXZ;\nuniform vec3 uCukurlar[" + EN_COK_CUKUR + "];\nuniform int uCukurSayisi;\n" +
        golgelendirici.fragmentShader.replace("#include <clipping_planes_fragment>",
          "#include <clipping_planes_fragment>\n" +
          "for (int i = 0; i < " + EN_COK_CUKUR + "; i++) {\n" +
          "  if (i >= uCukurSayisi) break;\n" +
          "  if (distance(vCukurXZ, uCukurlar[i].xy) < uCukurlar[i].z) discard;\n" +
          "}");
    };
    arazi.material.customProgramCacheKey = () => "arazi-cukur";
    arazi.material.needsUpdate = true;
  }

  function cukurUniformlariniYaz() {
    cukurlar.forEach((cukur, i) => cukurUniformlari.uCukurlar.value[i].set(cukur.x, cukur.z, cukur.r * 1.08));
    cukurUniformlari.uCukurSayisi.value = cukurlar.length;
  }

  function canakGeometrisi(x, z, r, derinlik) {
    const DILIM = 20;
    // [yaricap orani, derinlik orani, saydamlik, parlaklik]
    const halkalar = [[1.35, 0, 0, 1], [1.15, 0, 1, 1], [1, 0, 1, 0.95], [0.72, 0.7, 1, 0.7], [0.38, 0.95, 1, 0.55], [0, 1, 1, 0.5]];
    const kose = [], renkler = [], uv = [], sira = [];
    for (const [oran, derin, alfa, parlak] of halkalar) {
      for (let i = 0; i <= DILIM; i++) {
        const aci = (i / DILIM) * Math.PI * 2;
        const px = x + Math.cos(aci) * r * oran, pz = z + Math.sin(aci) * r * oran;
        kose.push(px, araziYuzeyi(px, pz, haritaBoyutu, zeminNormali) + 0.005 - derin * derinlik, pz);
        renkler.push(parlak, parlak, parlak, alfa);
        uv.push(0.5 + Math.cos(aci) * oran * 0.3, 0.5 + Math.sin(aci) * oran * 0.3);
      }
    }
    for (let h = 0; h < halkalar.length - 1; h++) {
      for (let i = 0; i < DILIM; i++) {
        const d = h * (DILIM + 1) + i, ic = d + DILIM + 1;
        sira.push(d, ic, d + 1, d + 1, ic, ic + 1);
      }
    }
    const geometri = new THREE.BufferGeometry();
    geometri.setAttribute("position", new THREE.Float32BufferAttribute(kose, 3));
    geometri.setAttribute("color", new THREE.Float32BufferAttribute(renkler, 4));
    geometri.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometri.setIndex(sira);
    geometri.computeVertexNormals();
    return geometri;
  }

  function cukurAc(tasi) {
    const { x, z } = tasi;
    const r = tasi.yaricap * 1.05;
    const nemli = nemliMi(x, z);
    const mesh = new THREE.Mesh(canakGeometrisi(x, z, r, tasi.gomme), new THREE.MeshStandardMaterial({
      color: nemli ? 0x2e1d10 : 0x6e5034, map: toprakIcDokusu, roughness: nemli ? 0.55 : 1,
      vertexColors: true, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    mesh.receiveShadow = true;
    grup.add(mesh);
    if (cukurlar.length === EN_COK_CUKUR) {
      const eski = cukurlar.shift();
      grup.remove(eski.mesh);
      eski.mesh.geometry.dispose();
      eski.mesh.material.dispose();
      izBirak(eski.tasKaydi);
    }
    cukurlar.push({ x, z, r, mesh, tasKaydi: { x, z, yaricap: tasi.yaricap } });
    izler.push({ x, z, yaricap: r * 1.2 });
    cukurUniformlariniYaz();
  }

  // ---- Hareket: temas, devrilme ve yuvarlanmayı fizik motoru hesaplar ----
  const OYUNCU_YARICAPI = 0.25;
  const ADIM = 1 / 60;
  let birikim = 0;
  let maskeEskidi = false;
  // fps-6: uyuyan taşlar fizik adımında hiçbir şey yapmaz; tüm taşlar uyurken ve hiçbir gövdeye dokunulmamışken
  // `dunya.step()` atlanır (durağan karede ~1,2 ms, telefonda ~5 ms kazanç). Gövde eklenince/çıkarılınca/itilince bayrak kalkar.
  // A/B: adrese ?fps=eski eklenirse her karede adım atılır (eski yol).
  const HER_KARE_ADIM = new URLSearchParams(location.search).get("fps") === "eski";
  let fizikUyanik = true; // true: bir sonraki karede adım atılır
  let sonHareketli = 1;   // önceki karede uyanık (hareketli) taş sayısı

  const gorunenKonum = new THREE.Vector3();
  function esitle(tasi, degisen) {
    const p = tasi.govde.translation(), q = tasi.govde.rotation();
    tasi.konum.set(p.x, p.y, p.z);
    tasi.donus.set(q.x, q.y, q.z, q.w);
    tasi.x = p.x;
    tasi.z = p.z;
    gorunenKonum.copy(tasi.konum).y -= oturmaPayi();
    ornekler[tasi.c].setMatrixAt(tasi.sira, matris.compose(gorunenKonum, tasi.donus, tasi.olcek));
    degisen.add(ornekler[tasi.c]);
  }

  // ---- Parça parça yükleme: taş yalnızca oyuncu yakınken var olur ----
  const YAKIN = dokunmatik ? 70 : 100; // m: bu uzaklıkta oluşur
  const UZAK = YAKIN + 15; // m: bu uzaklıkta kaldırılır (sınırda gidip gelmesin)
  const canlilar = new Set();
  const sonDenetim = new THREE.Vector3(Infinity, 0, Infinity);

  // Zemine değen en alçak köşeye göre taşın merkez yüksekliği (verilen duruşta).
  const noktaGecici = new THREE.Vector3();
  function temasYHesapla(tasi) {
    const tepeler = kayaVerisi[tasi.c].tepeler;
    let temasY = -Infinity;
    for (let i = 0; i < tepeler.length; i += 3) {
      noktaGecici.set(tepeler[i] * tasi.olcek.x, tepeler[i + 1] * tasi.olcek.y, tepeler[i + 2] * tasi.olcek.z)
        .applyQuaternion(tasi.donus);
      temasY = Math.max(temasY, zeminYuzeyi(tasi.x + noktaGecici.x, tasi.z + noktaGecici.z, haritaBoyutu) - noktaGecici.y);
    }
    return temasY;
  }

  // Ağırlık yapısına göre oturuş: ağırlık merkezi desteklenen bir yüz seçilir, o yüz zemine yatırılır.
  function kararliDurusVer(tasi) {
    araziYuzeyi(tasi.x, tasi.z, haritaBoyutu, zeminNormali);
    kararliDurusHesapla(kayaVerisi[tasi.c], tasi.olcek, zeminNormali, tohumluUretec(tasi.duruTohumu), tasi.donus);
  }

  // Tek taş: kararlı yüzünün üstünde, zemine tam değerek başlar (tek köşede asılı kalmaz).
  function tekTasYerlestir(tasi) {
    tasi.x = tasi.konum.x = tasi.daireX; tasi.z = tasi.konum.z = tasi.daireZ;
    kararliDurusVer(tasi);
    tasi.temasY = temasYHesapla(tasi);
    tasi.konum.y = tasi.temasY - tasi.gomme;
  }

  // Yığın: taşlar kararlı yüzleri üstünde, üst üste bırakılır ve AYRI küçük bir fizik dünyasında
  // oturtulur (ana dünya yavaşlamaz, oyuncu havadan düşen taş görmez). Sonuç duruşlar saklanır.
  // Telefon takılmasın diye iş her karede küçük bir süre dilimiyle ilerler (zaman paylaşımlı).
  const YIGIN_YAMA_YARIM = 6; // m: yığın çevresindeki arazi yaması
  const oturtmaIsleri = [];
  const OTURTMA_BUTCESI_MS = 3; // her karede yığın oturtmaya en çok bu kadar süre ayrılır

  // Açılışta hepsi birden; oyun sırasında adım adım (tas-adim-1: tek karede kurulunca takılıyordu).
  function yiginIsiBaslat(taslar) {
    for (const _ of yiginIsiAdimlari(taslar)) { /* bitene kadar */ }
  }

  function* yiginIsiAdimlari(taslar) {
    const kucuk = yerelFizikDunyasiKur(taslar[0].mx, taslar[0].mz, YIGIN_YAMA_YARIM, haritaBoyutu);
    for (const tasi of taslar) {
      tasi.x = tasi.daireX; tasi.z = tasi.daireZ;
      tasi.oturtmada = true;
      tasi.kure = kayaVerisi[tasi.c].kure * Math.max(tasi.olcek.x, tasi.olcek.y, tasi.olcek.z);
    }
    // Aynı kattaki taşlar iç içe başlamasın: yatayda hafifçe aç (iç içe başlayan taş sert fırlar).
    for (let tur = 0; tur < 5; tur++) {
      for (let i = 0; i < taslar.length; i++) {
        for (let k = i + 1; k < taslar.length; k++) {
          const p = taslar[i], q = taslar[k];
          if (p.katSirasi !== q.katSirasi) continue;
          const dx = q.x - p.x, dz = q.z - p.z, uzaklik = Math.hypot(dx, dz) || 1e-3;
          const eksik = (p.kure + q.kure) * 0.6 - uzaklik;
          if (eksik <= 0) continue;
          p.x -= (dx / uzaklik) * eksik * 0.5; p.z -= (dz / uzaklik) * eksik * 0.5;
          q.x += (dx / uzaklik) * eksik * 0.5; q.z += (dz / uzaklik) * eksik * 0.5;
        }
      }
    }
    yield; // küçük dünya kuruldu
    const govdeler = [];
    for (let sira = 0; sira < taslar.length; sira++) {
      const tasi = taslar[sira];
      kararliDurusVer(tasi);
      let y = temasYHesapla(tasi);
      for (let k = 0; k < sira; k++) { // yalnız ALT katın taşlarının üstüne bırak (aynı kat yan yana kalır)
        const alt = taslar[k];
        if (alt.katSirasi >= tasi.katSirasi) continue;
        if (Math.hypot(alt.x - tasi.x, alt.z - tasi.z) < alt.kure + tasi.kure) {
          y = Math.max(y, alt.baslangicY + (alt.kure + tasi.kure) * 0.7);
        }
      }
      tasi.baslangicY = y + 0.02;
      const govde = kucuk.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(tasi.x, tasi.baslangicY, tasi.z).setRotation(tasi.donus)
        .setLinearDamping(0.15).setAngularDamping(ACISAL_SONUM).setCcdEnabled(true));
      kucuk.createCollider(RAPIER.ColliderDesc.convexHull(olceklenmisTepeler(kayaVerisi[tasi.c], tasi.olcek))
        .setDensity(2600).setFriction(KAYA_SURTUNMESI).setRestitution(0.05), govde);
      govdeler.push(govde);
      yield; // her karede en çok birkaç taş
    }
    oturtmaIsleri.push({ taslar, kucuk, govdeler, adim: 0, sakin: 0 });
  }

  // İşi ilerletir; bitince duruşları taşlara yazar ve true döner.
  function yiginIsiIlerlet(is, butceMs) {
    const bitis = performance.now() + butceMs;
    while (is.adim < 600 && is.sakin < 20) { // en çok 10 sn; hepsi dinlenince erken biter
      is.kucuk.step();
      is.adim++;
      if (is.adim >= 30) {
        const hareketli = is.govdeler.some((g) => {
          const v = g.linvel(), w = g.angvel();
          return v.x * v.x + v.y * v.y + v.z * v.z > 0.0009 || w.x * w.x + w.y * w.y + w.z * w.z > 0.04;
        });
        is.sakin = hareketli ? 0 : is.sakin + 1;
      }
      if (performance.now() > bitis) return false; // fps-4: her adımda denetle (telefonda tek adım uzun sürebilir)
    }
    is.taslar.forEach((tasi, i) => {
      const p = is.govdeler[i].translation(), q = is.govdeler[i].rotation();
      tasi.konum.set(p.x, p.y, p.z);
      tasi.donus.set(q.x, q.y, q.z, q.w);
      tasi.x = p.x;
      tasi.z = p.z;
      tasi.temasY = temasYHesapla(tasi);
      // Yamanın dışına yuvarlanıp zeminin altına düşen taş (çok seyrek): düz yerleştirilir.
      if (p.y < tasi.temasY - 0.3 || Math.abs(p.x - tasi.mx) > YIGIN_YAMA_YARIM || Math.abs(p.z - tasi.mz) > YIGIN_YAMA_YARIM) {
        tekTasYerlestir(tasi);
      }
      tasi.oturtmada = false;
    });
    is.kucuk.free();
    return true;
  }

  function canlandir(tasi) {
    // Daha önce oynatılmış taş, bırakıldığı yerde ve duruşta geri gelir.
    const sabit = !tasi.yigin && !tasi.izVar && (tasi.gomme > 0 || tasi.yaricap >= AGIR);
    const tur = sabit ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic();
    tasi.govde = dunya.createRigidBody(tur
      .setTranslation(tasi.x, tasi.konum.y, tasi.z).setRotation(tasi.donus)
      .setLinearDamping(0.15).setAngularDamping(ACISAL_SONUM).setSleeping(tasi.uyuyor));
    dunya.createCollider(RAPIER.ColliderDesc.convexHull(olceklenmisTepeler(kayaVerisi[tasi.c], tasi.olcek))
      .setDensity(2600).setFriction(KAYA_SURTUNMESI).setRestitution(0.05), tasi.govde);
    tasi.oturuyor = tasi.yigin && !tasi.izVar; // uyuyana dek hareketi "oynatma" sayılmaz
    canlilar.add(tasi);
    if (!tasi.uyuyor) fizikUyanik = true; // uyuyan olarak kurulan gövde adım gerektirmez (itilince/uyanınca bayrak kalkar)
  }

  function uyut(tasi) {
    tasi.uyuyor = !tasi.govde.isDynamic() || tasi.govde.isSleeping();
    dunya.removeRigidBody(tasi.govde);
    tasi.govde = null;
    canlilar.delete(tasi);
    if (!tasi.uyuyor) fizikUyanik = true; // uyanık taş kalktıysa adım sürer; uyuyan taş kalkınca adım gerekmez
  }

  // Yalnız canlı taşlar çizilir.
  function cizimiYenile() {
    const sayac = ornekler.map(() => 0);
    const degisen = new Set();
    for (const tasi of canlilar) {
      tasi.sira = sayac[tasi.c]++;
      ornekler[tasi.c].setColorAt(tasi.sira, tasi.renk);
      esitle(tasi, degisen);
    }
    ornekler.forEach((mesh, c) => {
      mesh.count = sayac[c];
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    });
  }

  const sonOyuncu = new THREE.Vector3(0, 0, 0);
  let cizimEskidi = false;

  // Biten yığının taşları, oyuncu hâlâ yakınsa dünyaya katılır.
  // kuyrukla: true ise (oyun sırasında) her taşın gövdesi kuyrukta sırayla kurulur (fps-4).
  function yiginiYukle(taslar, kuyrukla = false) {
    for (const tasi of taslar) {
      if (tasi.govde) continue;
      const uzaklik = Math.hypot(tasi.mx - sonOyuncu.x, tasi.mz - sonOyuncu.z);
      if (uzaklik >= YAKIN) continue;
      if (!kuyrukla) { canlandir(tasi); cizimEskidi = true; continue; }
      tasi.kuyrukta = true;
      kuyruk.push(() => {
        if (!tasi.govde) { canlandir(tasi); cizimEskidi = true; }
        tasi.kuyrukta = false;
      });
    }
  }

  // Bütçe dahilinde sıradaki (oyuncuya en yakın) yığın işini ilerletir.
  function oturtmayiIsle(butceMs) {
    if (oturtmaIsleri.length === 0) return;
    let enYakin = 0, enKisa = Infinity;
    oturtmaIsleri.forEach((is, i) => {
      const uzaklik = Math.hypot(is.taslar[0].mx - sonOyuncu.x, is.taslar[0].mz - sonOyuncu.z);
      if (uzaklik < enKisa) { enKisa = uzaklik; enYakin = i; }
    });
    const is = oturtmaIsleri[enYakin];
    if (!yiginIsiIlerlet(is, butceMs)) return;
    oturtmaIsleri.splice(enYakin, 1);
    yiginiYukle(is.taslar, true);
    maskeEskidi = true; // taşlar oturunca yerleri değişti: çim maskesi yenilensin
  }

  // fps-4: oyun sirasinda yeni tasin fizik govdesi (convexHull) ve yigin kurulumu tek karede yapilinca ~30 ms (telefonda ~100 ms)
  // takilma oluyordu. Bu isler artik kuyruga alinip her karede kucuk bir butceyle islenir (YAKIN 70-100 m: tas yakina gelmeden hazir olur).
  const kuyruk = [];
  const KUYRUK_BUTCESI_MS = 2;
  function kuyruguIsle(butceMs) {
    if (kuyruk.length === 0) return;
    const bitis = performance.now() + butceMs;
    while (kuyruk.length > 0) {
      kuyruk.shift()();
      if (performance.now() > bitis) break;
    }
  }

  // kuyrukla: true ise (oyun sirasinda) govde/yigin kurulumu kuyruga atilir; false ise (acilis) hemen yapilir.
  function cevreyiYukle(oyuncu, kuyrukla = false) {
    sonOyuncu.copy(oyuncu);
    if (Math.hypot(oyuncu.x - sonDenetim.x, oyuncu.z - sonDenetim.z) < 5) return;
    sonDenetim.copy(oyuncu);
    let degisti = false;
    const yeniYiginlar = new Map(); // anahtar: yığın merkezi → taşları (alt kat önce)
    for (const tasi of daireler) { // sıra önemli: yığında alt kat önce kurulur
      const uzaklik = Math.hypot((tasi.izVar ? tasi.x : tasi.mx) - oyuncu.x, (tasi.izVar ? tasi.z : tasi.mz) - oyuncu.z);
      if (!tasi.govde && uzaklik < YAKIN) {
        if (tasi.oturtmada || tasi.kuyrukta) continue; // yığın oturtuluyor ya da kurulum sırada; bitince katılır
        if (tasi.temasY === null && tasi.yigin) {
          const anahtar = tasi.mx + "_" + tasi.mz;
          if (!yeniYiginlar.has(anahtar)) yeniYiginlar.set(anahtar, []);
          yeniYiginlar.get(anahtar).push(tasi);
          continue;
        }
        if (kuyrukla) {
          tasi.kuyrukta = true;
          kuyruk.push(() => {
            if (!tasi.govde) {
              if (tasi.temasY === null) tekTasYerlestir(tasi);
              canlandir(tasi);
              cizimEskidi = true;
            }
            tasi.kuyrukta = false;
          });
          continue;
        }
        if (tasi.temasY === null) tekTasYerlestir(tasi);
        canlandir(tasi);
        degisti = true;
      } else if (tasi.govde && uzaklik > UZAK) { uyut(tasi); degisti = true; }
    }
    for (const taslar of yeniYiginlar.values()) {
      if (!kuyrukla) { yiginIsiBaslat(taslar); continue; }
      for (const tasi of taslar) tasi.kuyrukta = true;
      const adimlar = yiginIsiAdimlari(taslar);
      const ilerlet = () => {
        if (!adimlar.next().done) kuyruk.unshift(ilerlet); // bitmeden sıradaki işe geçilmez
        else for (const tasi of taslar) tasi.kuyrukta = false;
      };
      kuyruk.push(ilerlet);
    }
    if (degisti) cizimEskidi = true;
  }

  // Açılışta başlangıç çevresi kurulur; yakındaki yığınlar (30 m) hemen oturtulur, uzaktakiler oyun
  // başladıktan sonra kare kare oturtulup görünür.
  cevreyiYukle(new THREE.Vector3());
  for (let i = oturtmaIsleri.length - 1; i >= 0; i--) {
    const is = oturtmaIsleri[i];
    if (Math.hypot(is.taslar[0].mx, is.taslar[0].mz) > 30) continue;
    yiginIsiIlerlet(is, Infinity);
    oturtmaIsleri.splice(i, 1);
    yiginiYukle(is.taslar);
  }
  cizimiYenile();
  cizimEskidi = false;

  function yerindenOynat(tasi) {
    if (tasi.izVar) return;
    tasi.izVar = true;
    if (tasi.gomme > 0) {
      cukurAc(tasi);
      tasi.gomme = 0;
      tasi.govde.setTranslation({ x: tasi.x, y: tasi.temasY, z: tasi.z }, true);
    } else if (tasi.konum.y <= tasi.temasY + 0.05) izBirak(tasi);
    tasi.govde.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    tasi.govde.enableCcd(true);
    fizikUyanik = true;
  }

  // Taş hareketi bitip çim maskesi yenilenmesi gerekiyorsa true döner.
  function guncelle(oyuncu, onceki, dt) {
    const gecen = Math.max(0.001, Math.min(dt, 0.05));
    cevreyiYukle(oyuncu, true);
    kuyruguIsle(KUYRUK_BUTCESI_MS);
    oturtmayiIsle(OTURTMA_BUTCESI_MS);
    if (cizimEskidi) { cizimEskidi = false; cizimiYenile(); }
    const hizX = (oyuncu.x - onceki.x) / gecen, hizZ = (oyuncu.z - onceki.z) / gecen;

    for (const tasi of canlilar) {
      const dx = tasi.x - oyuncu.x, dz = tasi.z - oyuncu.z;
      const enYakin = tasi.yaricap + OYUNCU_YARICAPI;
      if (Math.abs(dx) >= enYakin || Math.abs(dz) >= enYakin) continue;
      const uzaklik = Math.hypot(dx, dz);
      if (uzaklik >= enYakin || uzaklik < 1e-4) continue;
      const nx = dx / uzaklik, nz = dz / uzaklik;
      const binme = enYakin - uzaklik;
      const direnc = Math.min(1, Math.pow(tasi.yaricap * (1 + tasi.gomme * 2) / AGIR, 3));
      oyuncu.x -= nx * binme * direnc;
      oyuncu.z -= nz * binme * direnc;
      const carpma = Math.min(5, hizX * nx + hizZ * nz);
      if (direnc >= 1 || carpma <= 0.2) continue;
      yerindenOynat(tasi);
      const hedefHiz = carpma * (1 - direnc * 0.5);
      const hiz = tasi.govde.linvel();
      const ek = hedefHiz - (hiz.x * nx + hiz.z * nz);
      if (ek <= 0) continue;
      const kutle = tasi.govde.mass();
      fizikUyanik = true; // itme uyuyan taşı uyandırır
      // Tekme merkezin biraz üstünden gelir: taş hem gider hem döner.
      const p = tasi.govde.translation();
      tasi.govde.applyImpulseAtPoint(
        { x: nx * ek * kutle, y: 0, z: nz * ek * kutle },
        { x: p.x, y: p.y + tasi.olcek.y * tasi.yassilik * 0.35, z: p.z }, true);
    }

    birikim = Math.min(birikim + gecen, ADIM * 3);
    const adimAtildi = HER_KARE_ADIM || fizikUyanik || sonHareketli > 0;
    if (adimAtildi) {
      while (birikim >= ADIM) {
        dunya.step();
        birikim -= ADIM;
      }
    } else birikim = 0; // her şey uyuyor: adım atlanır, birikim sıfırlanır (uyanınca ani çoklu adım olmasın)

    // Adım atılmadıysa hiçbir taş değişmedi (hepsi uyuyor): taş başına yapılan fizik sorguları da atlanır (fps-6)
    const degisen = new Set();
    let hareketli = 0;
    if (adimAtildi) {
      for (const tasi of canlilar) {
        if (!tasi.govde.isDynamic() || tasi.govde.isSleeping()) { tasi.oturuyor = false; continue; }
        hareketli++;
        if (tasi.konum.distanceToSquared(tasi.govde.translation()) > 1e-6) {
          if (!tasi.oturuyor) { // ilk oturuş iz bırakmaz
            yerindenOynat(tasi);
            maskeEskidi = true;
          }
        }
        esitle(tasi, degisen);
      }
      for (const mesh of degisen) mesh.instanceMatrix.needsUpdate = true;
    }
    sonHareketli = hareketli;
    fizikUyanik = false;

    if (maskeEskidi && hareketli === 0) {
      maskeEskidi = false;
      return true;
    }
    return false;
  }

  return { mesh: grup, daireler, izler, guncelle, araziyeBagla };
}
