// buluntu.js — GÖMÜLÜ BULUNTULAR (aşama 1.5.3)
// Toprağın altında, her yerde değil, seyrek buluntular gizlidir: kemik, çömlek parçası, demir ok ucu, bronz halka.
// Yerleri dünya konumundan türetilir (rastgele ama her açılışta aynı): oyun her yüklendiğinde aynı yerde aynı şey çıkar.
// Buluntu, kazı o derinliğe ulaşınca görünür olur; kazı derinleşirse çukurun tabanıyla birlikte alçalır.
//
// Kullanım (ana.js içinde):
//   const buluntu = buluntuOlustur({ zemin: kazma.zemin, yukseklik });
//   sahne.add(buluntu.mesh);
//   kazma: kazildiginda: (x, z) => buluntu.kazildi(x, z)

import * as THREE from "three";

const HUCRE = 2;            // buluntu ızgarası (m)
const OLASILIK = 0.33;      // bir hücrede buluntu olma ihtimali (her kazıda çıkmaması için seyrek)
const KAZI_YARICAPI = 0.7;  // kazma.js'deki kazı yarıçapı ile aynı

// Deterministik 0..1 sayı (hücre ve sıra numarasından)
const karma = (i, j, k) => {
  const n = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

// Tür seçimi: derinliğe göre uygun türler (ağırlıklı)
function turSec(derinlik, r) {
  let secenekler;
  if (derinlik < 0.6) secenekler = [["comlek", 4], ["kemik", 3], ["halka", 1]];
  else if (derinlik < 1.5) secenekler = [["kemik", 4], ["comlek", 2], ["okucu", 3], ["halka", 1]];
  else secenekler = [["okucu", 3], ["kemik", 3], ["halka", 3]];
  const toplam = secenekler.reduce((t, s) => t + s[1], 0);
  let esik = r * toplam;
  for (const [ad, agirlik] of secenekler) { esik -= agirlik; if (esik <= 0) return ad; }
  return secenekler[0][0];
}

const ADLAR = { kemik: "bir kemik", comlek: "bir çömlek parçası", okucu: "bir demir ok ucu", halka: "bir bronz halka" };

// ---- Malzemeler (doku yok; renk ve pürüzlülük) ----
const malzemeler = {
  kemik: new THREE.MeshStandardMaterial({ color: 0xb9ab8c, roughness: 0.85 }),
  comlek: new THREE.MeshStandardMaterial({ color: 0x9a5a3a, roughness: 0.9, side: THREE.DoubleSide }),
  okucu: new THREE.MeshStandardMaterial({ color: 0x4b3326, roughness: 0.65, metalness: 0.55 }),
  halka: new THREE.MeshStandardMaterial({ color: 0x6f8a63, roughness: 0.6, metalness: 0.5 }),
};

function parcaOlustur(tur, r) {
  const kap = new THREE.Group();
  if (tur === "kemik") {
    // uzun kemik: gövde + iki ucunda ikişer yuvarlak çıkıntı
    const boy = 0.22 + r * 0.12, yaricap = 0.013;
    const govde = new THREE.Mesh(new THREE.CylinderGeometry(yaricap, yaricap * 1.05, boy, 8), malzemeler.kemik);
    kap.add(govde);
    for (const uc of [-1, 1]) for (const yan of [-1, 1]) {
      const top = new THREE.Mesh(new THREE.SphereGeometry(yaricap * 1.5, 8, 6), malzemeler.kemik);
      top.position.set(yan * yaricap * 0.9, uc * boy / 2, 0);
      kap.add(top);
    }
    kap.rotation.z = Math.PI / 2;
  } else if (tur === "comlek") {
    // çömlek parçası: küre kabuğundan kesilmiş kıvrık kırık parça
    const parca = new THREE.Mesh(
      new THREE.SphereGeometry(0.12 + r * 0.06, 10, 6, 0, 1.0 + r * 0.7, 0.9, 0.6 + r * 0.3),
      malzemeler.comlek
    );
    parca.rotation.x = -Math.PI / 2 + 0.25;
    kap.add(parca);
  } else if (tur === "okucu") {
    // demir ok ucu: yassı gövde + kovan
    const uc = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.085, 4), malzemeler.okucu);
    uc.scale.set(1, 1, 0.35);
    uc.position.y = 0.025;
    const kovan = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.04, 6), malzemeler.okucu);
    kovan.position.y = -0.032;
    kap.add(uc, kovan);
    kap.rotation.x = Math.PI / 2;
  } else {
    // bronz halka
    const halka = new THREE.Mesh(new THREE.TorusGeometry(0.03 + r * 0.012, 0.0055, 6, 16), malzemeler.halka);
    halka.rotation.x = Math.PI / 2 - 0.15;
    kap.add(halka);
  }
  kap.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return kap;
}

export function buluntuOlustur({ zemin, yukseklik }) {
  const grup = new THREE.Group();
  const hucreler = new Map();    // "i,j" -> o hücredeki buluntu (ya da null)
  const bulunanlar = [];         // ortaya çıkmış buluntular
  let ileti = null, iletiZamani = 0;

  function hucreBuluntusu(i, j) {
    const anahtar = i + "," + j;
    if (hucreler.has(anahtar)) return hucreler.get(anahtar);
    let b = null;
    if (karma(i, j, 1) < OLASILIK) {
      // Derinlik: çoğu yüzeye yakın, azı derin (karenin alınması dağılımı yüzeye çeker)
      const t = karma(i, j, 2);
      const derinlik = 0.15 + t * t * 2.6;
      const tur = turSec(derinlik, karma(i, j, 3));
      b = {
        x: (i + 0.15 + karma(i, j, 4) * 0.7) * HUCRE,
        z: (j + 0.15 + karma(i, j, 5) * 0.7) * HUCRE,
        derinlik, tur, yon: karma(i, j, 6) * Math.PI * 2, r: karma(i, j, 7),
        mesh: null,
      };
    }
    hucreler.set(anahtar, b);
    return b;
  }

  function haberVer(metin) {
    if (!ileti) {
      ileti = document.createElement("div");
      ileti.style.cssText = "position:fixed;left:50%;top:calc(88px + env(safe-area-inset-top,0px));transform:translateX(-50%);" +
        "padding:10px 18px;border-radius:12px;background:#2a1d10dd;color:#fff;font:600 16px system-ui,sans-serif;" +
        "z-index:13;pointer-events:none;transition:opacity .5s;opacity:0;text-align:center";
      document.body.appendChild(ileti);
    }
    ileti.textContent = metin;
    ileti.style.opacity = "1";
    const bu = ++iletiZamani;
    setTimeout(() => { if (bu === iletiZamani) ileti.style.opacity = "0"; }, 3500);
  }

  function ortayaCikar(b) {
    b.mesh = new THREE.Group();
    const parca = parcaOlustur(b.tur, b.r);
    b.mesh.add(parca);
    b.mesh.rotation.y = b.yon;
    b.mesh.position.set(b.x, zemin(b.x, b.z) + 0.012, b.z);
    grup.add(b.mesh);
    bulunanlar.push(b);
    haberVer("Toprağın altında " + ADLAR[b.tur] + " buldun");
  }

  return {
    mesh: grup,
    bulunanlar,
    // Her kazma vuruşundan sonra çağrılır: yakındaki buluntu açığa çıktı mı, çıkanlar çukurla alçaldı mı?
    kazildi(x, z) {
      const i0 = Math.floor((x - KAZI_YARICAPI) / HUCRE), i1 = Math.floor((x + KAZI_YARICAPI) / HUCRE);
      const j0 = Math.floor((z - KAZI_YARICAPI) / HUCRE), j1 = Math.floor((z + KAZI_YARICAPI) / HUCRE);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const b = hucreBuluntusu(i, j);
        if (!b || b.mesh) continue;
        if (Math.hypot(b.x - x, b.z - z) > KAZI_YARICAPI) continue;
        if (yukseklik(b.x, b.z) - zemin(b.x, b.z) >= b.derinlik) ortayaCikar(b);
      }
      // Çukur derinleşince açığa çıkmış buluntular tabanla birlikte alçalır.
      for (const b of bulunanlar) b.mesh.position.y = zemin(b.x, b.z) + 0.012;
    },
  };
}
