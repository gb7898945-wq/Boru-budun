// buluntu.js — GÖMÜLÜ BULUNTULAR (aşama 1.5.3)
// Toprağın altında, doğada gerçekten bulunabilecek şeyler gömülüdür: taş, kök, kireç yumrusu, kömür ve kül,
// çömlek kırığı, kemik, hayvan iskeleti, çok nadir insan iskeleti. Metal eşya yok.
// Her buluntu gerçek 3B nesnedir ve toprağın içinde sabit bir derinlikte durur; kazı o derinliğe inince
// toprak çekilir ve nesne çukurun duvarında / tabanında olduğu gibi görünür (yazı ya da bildirim yok).
// Konumlar dünya konumundan türetilir: rastgele ama her açılışta aynı yerde aynı şey vardır.
// Çukur nesnenin altından da kazılırsa nesne düşer ve çukurun tabanına oturur.
//
// Kullanım (ana.js içinde):
//   const buluntu = buluntuOlustur({ zemin: kazma.zemin, yukseklik });
//   sahne.add(buluntu.mesh);
//   kazma: kazildiginda: (x, z) => buluntu.kazildi(x, z)

import * as THREE from "three";

const HUCRE = 2;            // buluntu ızgarası (m)
const OLASILIK = 0.3;       // bir hücrede buluntu olma ihtimali (her kazıda çıkmaması için seyrek)
const KAZI_YARICAPI = 0.7;  // kazma.js'deki kazı yarıçapı ile aynı

// Deterministik sayılar (hücre numarasından)
const karma = (i, j, k) => {
  const n = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
function rastgeleUret(tohum) {   // mulberry32
  let a = tohum >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tür tablosu: ağırlık (ne kadar sık), derinlik aralığı (m), üs (büyükse yüzeye yakın çıkar), boy (yatay erişim, m)
const TURLER = {
  tas:    { agirlik: 30, derinlik: [0.25, 3.0], us: 1.2, boy: 0.6 },
  kok:    { agirlik: 18, derinlik: [0.15, 1.1], us: 1.0, boy: 0.8 },
  kirec:  { agirlik: 9,  derinlik: [0.9, 2.6],  us: 1.0, boy: 0.4 },
  komur:  { agirlik: 6,  derinlik: [0.2, 0.9],  us: 1.0, boy: 0.5 },
  comlek: { agirlik: 9,  derinlik: [0.2, 1.1],  us: 1.2, boy: 0.5 },
  kemik:  { agirlik: 11, derinlik: [0.25, 1.8], us: 1.3, boy: 0.5 },
  hayvan: { agirlik: 5,  derinlik: [0.45, 1.6], us: 1.0, boy: 0.9 },
  insan:  { agirlik: 2,  derinlik: [1.0, 2.2],  us: 1.0, boy: 1.0 },
};
const TOPLAM_AGIRLIK = Object.values(TURLER).reduce((t, tur) => t + tur.agirlik, 0);

function turSec(r) {
  let esik = r * TOPLAM_AGIRLIK;
  for (const ad of Object.keys(TURLER)) { esik -= TURLER[ad].agirlik; if (esik <= 0) return ad; }
  return "tas";
}

// ---- Dokular: tamamen kodla (Canvas); toprağa bulaşmış, lekeli, eskimiş görünüm ----
const DOKU_TARIFLERI = {
  tas:    { taban: "#7b756b", lekeler: ["#5c574f", "#9a9488", "#6b5a45", "#4f4a42"], cizgi: null },
  kirec:  { taban: "#d6cdb8", lekeler: ["#bfb59d", "#a8957a", "#e6dfcf"], cizgi: null },
  kok:    { taban: "#4a3524", lekeler: ["#3a281a", "#5e4630", "#2f2216"], cizgi: "#2b1e13" },
  kemik:  { taban: "#c9b98f", lekeler: ["#a8926a", "#8a7352", "#6b5b43", "#d8cba6"], cizgi: null },
  komur:  { taban: "#1c1a18", lekeler: ["#2c2a27", "#0f0e0d", "#3a3733"], cizgi: null },
  kul:    { taban: "#8b8780", lekeler: ["#a09c94", "#6f6b65", "#5c5852"], cizgi: null },
  comlek: { taban: "#a3623f", lekeler: ["#8a4e30", "#b87a52", "#6a3f2a", "#7a5a40"], cizgi: "#5a3220" },
};
const dokular = {};
function dokuAl(ad) {
  if (dokular[ad]) return dokular[ad];
  const tarif = DOKU_TARIFLERI[ad], boyut = 128, rnd = rastgeleUret(ad.length * 9973 + ad.charCodeAt(0));
  const tuval = document.createElement("canvas");
  tuval.width = tuval.height = boyut;
  const g = tuval.getContext("2d");
  g.fillStyle = tarif.taban;
  g.fillRect(0, 0, boyut, boyut);
  g.globalAlpha = 0.28;
  for (let k = 0; k < 220; k++) {   // büyük lekeler
    g.fillStyle = tarif.lekeler[Math.floor(rnd() * tarif.lekeler.length)];
    g.beginPath();
    g.arc(rnd() * boyut, rnd() * boyut, 3 + rnd() * 16, 0, 6.2832);
    g.fill();
  }
  g.globalAlpha = 0.5;
  for (let k = 0; k < 420; k++) {   // ince benekler
    g.fillStyle = tarif.lekeler[Math.floor(rnd() * tarif.lekeler.length)];
    g.fillRect(rnd() * boyut, rnd() * boyut, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  if (tarif.cizgi) {   // lif / kıvrım çizgileri (yatay: tüp ve çömlek boyunca)
    g.globalAlpha = 0.45;
    g.strokeStyle = tarif.cizgi;
    for (let k = 0; k < 26; k++) {
      const y = rnd() * boyut;
      g.lineWidth = 0.6 + rnd() * 1.4;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(boyut, y + (rnd() - 0.5) * 6);
      g.stroke();
    }
  }
  const doku = new THREE.CanvasTexture(tuval);
  doku.wrapS = doku.wrapT = THREE.RepeatWrapping;
  doku.colorSpace = THREE.SRGBColorSpace;
  dokular[ad] = doku;
  return doku;
}

const malzemeler = {};
function malzemeAl(ad) {
  if (!malzemeler[ad]) {
    malzemeler[ad] = new THREE.MeshStandardMaterial({
      map: dokuAl(ad), roughness: ad === "komur" ? 0.6 : 0.92,
      side: ad === "comlek" ? THREE.DoubleSide : THREE.FrontSide,
    });
    malzemeler[ad].defines.KAR_YOK = 1; // kazilinca cikan buluntu karla kaplanmaz (karortusu.js)
  }
  return malzemeler[ad];
}
// Göz çukuru gibi koyu yerler için
const KOYU = new THREE.MeshStandardMaterial({ color: 0x17110c, roughness: 1 });
KOYU.defines.KAR_YOK = 1;

function golgele(kap) {
  kap.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return kap;
}

// ---- Parça üreticileri ----

// Düzensiz taş: bozulmuş ikosahedron
function tasGeometrisi(rnd, yaricap, detay = 2, bozulma = 0.2) {
  const geo = new THREE.IcosahedronGeometry(yaricap, detay);
  const k = [rnd() * 6, rnd() * 6, rnd() * 6], konum = geo.attributes.position;
  for (let i = 0; i < konum.count; i++) {
    const x = konum.getX(i), y = konum.getY(i), z = konum.getZ(i);
    const f = 1 + bozulma * Math.sin(x / yaricap * 3 + k[0]) * Math.sin(y / yaricap * 2.6 + k[1]) * Math.sin(z / yaricap * 3.2 + k[2]);
    konum.setXYZ(i, x * f, y * f, z * f);
  }
  geo.computeVertexNormals();
  return geo;
}

// Kemik: gövde + uçlarda iki yuvarlak çıkıntı; x ekseni boyunca uzanır
function kemikUret(uzunluk, yaricap) {
  const kap = new THREE.Group(), m = malzemeAl("kemik");
  const govde = new THREE.Mesh(new THREE.CylinderGeometry(yaricap, yaricap * 1.15, uzunluk, 8).rotateZ(Math.PI / 2), m);
  kap.add(govde);
  for (const uc of [-1, 1]) for (const yan of [-1, 1]) {
    const top = new THREE.Mesh(new THREE.SphereGeometry(yaricap * 1.6, 8, 6), m);
    top.position.set(uc * uzunluk / 2, 0, yan * yaricap * 0.9);
    kap.add(top);
  }
  return kap;
}

// Kaburga: omurdan çıkıp kıvrılan ince tüp. yon: +1/-1 (z yönü), yukari: +1 yukarı / -1 aşağı kıvrılır
function kaburgaUret(olcek, yon, yukari, yaricap = 0.007) {
  // yukari = +1: aşağı doğru sarkar (hayvan, karnı üstü), -1: yukarı doğru kıvrılır (insan, sırtüstü)
  const nokta = [[0, 0, 0], [0, -0.01, 0.07], [0, -0.06, 0.14], [0, -0.14, 0.17], [0, -0.23, 0.14], [0, -0.29, 0.07]]
    .map(([x, y, z]) => new THREE.Vector3(x, (yukari > 0 ? y * olcek : -y * olcek * 0.45), yon * z * olcek));
  const tup = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(nokta), 10, yaricap, 5, false);
  return new THREE.Mesh(tup, malzemeAl("kemik"));
}

// ---- Tür tarifleri: her biri { kap, yari (yarım yükseklik, m) } döndürür; yerel orijin = nesnenin merkezi ----

function tasUret(rnd) {
  const kap = new THREE.Group(), m = malzemeAl("tas");
  const adet = 1 + Math.floor(rnd() * 3), ana = 0.12 + rnd() * 0.3;
  let yari = 0.05;
  for (let k = 0; k < adet; k++) {
    const yaricap = k === 0 ? ana : ana * (0.3 + rnd() * 0.4);
    const tas = new THREE.Mesh(tasGeometrisi(rnd, yaricap, 2, 0.14 + rnd() * 0.12), m);
    const ys = 0.55 + rnd() * 0.35;   // yassı: dikey boy kısa
    tas.scale.set(1 + rnd() * 0.4, ys, 1 + rnd() * 0.3);
    tas.rotation.set(rnd() * 0.5, rnd() * 6.28, rnd() * 0.5);
    tas.position.set(k === 0 ? 0 : (rnd() - 0.5) * 0.6, 0, k === 0 ? 0 : (rnd() - 0.5) * 0.6);
    kap.add(tas);
    yari = Math.max(yari, yaricap * 1.3);
  }
  return { kap, yari };
}

function kirecUret(rnd) {
  const kap = new THREE.Group(), m = malzemeAl("kirec");
  const adet = 2 + Math.floor(rnd() * 3);
  for (let k = 0; k < adet; k++) {
    const yumru = new THREE.Mesh(tasGeometrisi(rnd, 0.04 + rnd() * 0.07, 1, 0.3), m);
    yumru.position.set((rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.4);
    kap.add(yumru);
  }
  return { kap, yari: 0.12 };
}

function komurUret(rnd) {
  const kap = new THREE.Group();
  // ince kül tabakası + üstünde keskin köşeli kömür parçaları
  const kul = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 14), malzemeAl("kul"));
  kul.scale.set(0.8 + rnd() * 0.5, 1, 0.8 + rnd() * 0.5);
  kap.add(kul);
  const adet = 6 + Math.floor(rnd() * 5);
  for (let k = 0; k < adet; k++) {
    const parca = new THREE.Mesh(new THREE.DodecahedronGeometry(0.025 + rnd() * 0.03, 0), malzemeAl("komur"));
    parca.position.set((rnd() - 0.5) * 0.5, 0.015 + rnd() * 0.02, (rnd() - 0.5) * 0.5);
    parca.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
    parca.scale.set(1, 0.6 + rnd() * 0.5, 1);
    kap.add(parca);
  }
  return { kap, yari: 0.06 };
}

function comlekUret(rnd) {
  const kap = new THREE.Group(), m = malzemeAl("comlek");
  const adet = 2 + Math.floor(rnd() * 3);
  for (let k = 0; k < adet; k++) {
    const parca = new THREE.Mesh(new THREE.SphereGeometry(0.1 + rnd() * 0.06, 10, 6, 0, 0.9 + rnd() * 0.8, 0.9, 0.5 + rnd() * 0.3), m);
    parca.rotation.set(-Math.PI / 2 + (rnd() - 0.5) * 0.9, rnd() * 6.28, (rnd() - 0.5) * 0.9);
    parca.position.set((rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.5);
    kap.add(parca);
  }
  return { kap, yari: 0.1 };
}

function kemikTekUret(rnd) {
  const kap = new THREE.Group();
  const adet = 1 + Math.floor(rnd() * 3);
  for (let k = 0; k < adet; k++) {
    const kemik = kemikUret(0.14 + rnd() * 0.22, 0.011 + rnd() * 0.008);
    kemik.rotation.set((rnd() - 0.5) * 0.4, rnd() * 6.28, (rnd() - 0.5) * 0.4);
    kemik.position.set((rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.5);
    kap.add(kemik);
  }
  return { kap, yari: 0.08 };
}

function kokUret(rnd) {
  const kap = new THREE.Group(), m = malzemeAl("kok");
  const ana = 0.018 + rnd() * 0.03;
  const ozel = [], gez = new THREE.Vector3(-0.55, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.2);
  let enAlt = 0;
  for (let k = 0; k < 7; k++) {
    ozel.push(gez.clone());
    gez.x += 0.17; gez.y += (rnd() - 0.55) * 0.09; gez.z += (rnd() - 0.5) * 0.14;
    enAlt = Math.max(enAlt, Math.abs(gez.y));
  }
  kap.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ozel), 24, ana, 6, false), m));
  const dal = 2 + Math.floor(rnd() * 3);
  for (let d = 0; d < dal; d++) {   // yan kökler: ana köke bağlanıp aşağı ve yana uzanır
    const bas = ozel[1 + Math.floor(rnd() * 5)].clone(), yon = rnd() < 0.5 ? -1 : 1, nok = [bas.clone()];
    for (let k = 0; k < 4; k++) {
      bas.x += (rnd() - 0.3) * 0.12; bas.y -= 0.03 + rnd() * 0.05; bas.z += yon * (0.05 + rnd() * 0.07);
      nok.push(bas.clone());
      enAlt = Math.max(enAlt, Math.abs(bas.y));
    }
    kap.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(nok), 14, ana * (0.35 + rnd() * 0.25), 5, false), m));
  }
  return { kap, yari: enAlt + ana + 0.02 };
}

// Hayvan iskeleti (at/koyun gibi): kafatası, omurga, kaburgalar, birkaç uzun kemik. x ekseni boyunca uzanır.
function hayvanUret(rnd) {
  const kap = new THREE.Group(), m = malzemeAl("kemik");
  const omurSayisi = 9, aralik = 0.085, bas = -omurSayisi * aralik / 2 + 0.2;
  const omurGeo = new THREE.CylinderGeometry(0.02, 0.023, 0.065, 7).rotateZ(Math.PI / 2);
  const dikenGeo = new THREE.ConeGeometry(0.009, 0.07, 4);
  for (let k = 0; k < omurSayisi; k++) {
    const x = bas + k * aralik + (rnd() - 0.5) * 0.01;
    const omur = new THREE.Mesh(omurGeo, m); omur.position.set(x, 0, (rnd() - 0.5) * 0.012); kap.add(omur);
    const diken = new THREE.Mesh(dikenGeo, m); diken.position.set(x, 0.05, omur.position.z); kap.add(diken);
    if (k >= 1 && k <= 7) for (const yon of [-1, 1]) {
      const kaburga = kaburgaUret(0.7 + 0.3 * Math.sin(Math.PI * (k - 1) / 6), yon, 1);
      kaburga.position.set(x, 0, omur.position.z);
      kaburga.rotation.x = (rnd() - 0.5) * 0.25;
      kap.add(kaburga);
    }
  }
  // kafatası: uzun burunlu
  const kafa = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), m); kafa.scale.set(1.2, 0.9, 0.8); kafa.position.set(bas - 0.2, 0, 0.01);
  const burun = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.22, 8).rotateZ(Math.PI / 2), m); burun.position.set(bas - 0.37, -0.01, 0.01);
  const cene = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.05), m); cene.position.set(bas - 0.34, -0.055, 0.02); cene.rotation.y = 0.08;
  kap.add(kafa, burun, cene);
  for (const yan of [-1, 1]) {
    const goz = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5), KOYU);
    goz.position.set(bas - 0.24, 0.03, yan * 0.055); kap.add(goz);
  }
  // uzun kemikler (bacak)
  for (const yan of [-1, 1]) {
    const bacak = kemikUret(0.28 + rnd() * 0.06, 0.012);
    bacak.position.set(bas + 0.3 + rnd() * 0.3, -0.12, yan * (0.2 + rnd() * 0.08));
    bacak.rotation.y = (rnd() - 0.5) * 0.8;
    kap.add(bacak);
  }
  return { kap, yari: 0.3 };
}

// İnsan iskeleti: sırtüstü uzanmış (mezar). Başı -x'te. Yüzü yukarı (+y).
function insanUret(rnd) {
  const kap = new THREE.Group(), m = malzemeAl("kemik");
  // kafatası + çene + göz çukurları
  const kafa = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 9), m); kafa.scale.set(1.1, 1, 0.9); kafa.position.set(-0.8, 0.04, 0);
  const cene = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), m); cene.scale.set(1, 0.4, 1); cene.position.set(-0.72, -0.01, 0);
  kap.add(kafa, cene);
  for (const yan of [-1, 1]) {
    const goz = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5), KOYU);
    goz.position.set(-0.835, 0.09, yan * 0.038); kap.add(goz);
  }
  // omurga
  const omurGeo = new THREE.CylinderGeometry(0.018, 0.02, 0.04, 7).rotateZ(Math.PI / 2);
  for (let k = 0; k < 13; k++) {
    const omur = new THREE.Mesh(omurGeo, m);
    omur.position.set(-0.62 + k * 0.052, 0, (rnd() - 0.5) * 0.008); kap.add(omur);
  }
  // köprücük kemikleri
  for (const yan of [-1, 1]) {
    const kopru = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 5).rotateX(Math.PI / 2), m);
    kopru.position.set(-0.6, 0.015, yan * 0.075); kap.add(kopru);
  }
  // göğüs kafesi: yukarı kıvrılan kaburgalar
  for (let k = 0; k < 6; k++) for (const yon of [-1, 1]) {
    const kaburga = kaburgaUret(0.75 + 0.25 * Math.sin(Math.PI * k / 5), yon, -1, 0.006);
    kaburga.position.set(-0.53 + k * 0.05, 0, 0);
    kaburga.rotation.x = (rnd() - 0.5) * 0.2;
    kap.add(kaburga);
  }
  // leken kemiği
  for (const yan of [-1, 1]) {
    const leken = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), m);
    leken.scale.set(0.7, 0.35, 1.1); leken.position.set(0.1, 0, yan * 0.09); kap.add(leken);
  }
  // kollar ve bacaklar (uzun kemikler)
  const uzuvlar = [[-0.28, 0.17, 0.3], [0.04, 0.18, 0.25], [0.42, 0.08, 0.42], [0.84, 0.08, 0.38]];
  for (const [x, z, boy] of uzuvlar) for (const yan of [-1, 1]) {
    const kemik = kemikUret(boy, 0.013);
    kemik.position.set(x, -0.005, yan * z + (rnd() - 0.5) * 0.015);
    kemik.rotation.y = (rnd() - 0.5) * 0.08;
    kap.add(kemik);
  }
  return { kap, yari: 0.14 };
}

const URETICILER = { tas: tasUret, kirec: kirecUret, komur: komurUret, comlek: comlekUret, kemik: kemikTekUret, kok: kokUret, hayvan: hayvanUret, insan: insanUret };

export function buluntuOlustur({ zemin, yukseklik }) {
  const grup = new THREE.Group();
  const hucreler = new Map();    // "i,j" -> o hücredeki buluntu bilgisi (ya da null)
  const nesneler = [];           // oluşturulmuş (toprağın altındaki) nesneler

  function hucreBuluntusu(i, j) {
    const anahtar = i + "," + j;
    if (hucreler.has(anahtar)) return hucreler.get(anahtar);
    let b = null;
    if (karma(i, j, 1) < OLASILIK) {
      const tur = turSec(karma(i, j, 2)), t = TURLER[tur];
      b = {
        tur,
        x: (i + 0.15 + karma(i, j, 4) * 0.7) * HUCRE,
        z: (j + 0.15 + karma(i, j, 5) * 0.7) * HUCRE,
        derinlik: t.derinlik[0] + (t.derinlik[1] - t.derinlik[0]) * Math.pow(karma(i, j, 3), t.us),
        yon: karma(i, j, 6) * Math.PI * 2,
        tohum: ((i * 73856093) ^ (j * 19349663)) >>> 0,
        kap: null, ust: 0, alt: 0, ustY: 0,
      };
    }
    hucreler.set(anahtar, b);
    return b;
  }

  // Nesne ilk kez yakınında kazı yapılınca kurulur ve toprağın içinde kendi derinliğinde durur
  // (üstü toprakla kapalı olduğu için arazi onu gizler).
  function kur(b) {
    const uretim = URETICILER[b.tur](rastgeleUret(b.tohum));
    // Gerçek kutu ölçüsü: tepesi asla yüzeye çıkmasın, düşünce de alt kenarı tabana otursun.
    const kutu = new THREE.Box3().setFromObject(uretim.kap);
    b.ust = kutu.max.y; b.alt = -kutu.min.y;
    b.derinlik = Math.max(b.derinlik, b.ust + 0.08);
    b.ustY = yukseklik(b.x, b.z) - b.derinlik;                // merkezin gömülü yüksekliği
    b.kap = golgele(uretim.kap);
    b.kap.rotation.y = b.yon;
    b.kap.position.set(b.x, b.ustY, b.z);
    grup.add(b.kap);
    nesneler.push(b);
  }

  return {
    mesh: grup,
    nesneler,
    // Her kazma vuruşundan sonra: yakındaki buluntuları kur, çukur altlarından derinleştiyse düşür.
    kazildi(x, z) {
      const eriskin = KAZI_YARICAPI + 1.0;
      const i0 = Math.floor((x - eriskin) / HUCRE), i1 = Math.floor((x + eriskin) / HUCRE);
      const j0 = Math.floor((z - eriskin) / HUCRE), j1 = Math.floor((z + eriskin) / HUCRE);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const b = hucreBuluntusu(i, j);
        if (b && !b.kap && Math.hypot(b.x - x, b.z - z) < KAZI_YARICAPI + TURLER[b.tur].boy) kur(b);
      }
      // Taban nesnenin altına inerse nesne düşer ve tabana oturur (havada asılı kalmaz).
      for (const b of nesneler) b.kap.position.y = Math.min(b.ustY, zemin(b.x, b.z) + b.alt);
    },
  };
}
