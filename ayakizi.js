// ayakizi.js — AYAK İZLERİ (aşama 1.4)
// Oyuncu yürürken çıplak toprakta, kuru bozkırda ve patikada sağ-sol ayak izi kalır; zamanla silinir.
// Dış resim yok: iz şekli köşe rengi/saydamlığıyla koddan üretilir.
// (1.8.3.3b.2) Islak zeminde iz daha belirgin ve daha kalıcıdır: ıslaklık (islak.js, 0-1) izin doğduğu anda okunur; çimde bile iz kalır
// (güç +0,22), iz biraz daha geniş (çamur yayılır, en çok +%15) ve iki kat uzun yaşar. Kuru zemindeki davranış aynen korunur.
// (1.8.3.4) Çamurda (camur.js) iz daha güçlü (+0,45), %12 daha geniş ve 1,2 kat daha uzun yaşar. Çamurdan çıkınca ayakkabıya yapışan çamur
// (`camurBulasma`, her adımda %70'i kalır) çimde ve kuru zeminde bile birkaç adım aynı izi bırakır, her adımda soluklaşır.
// (1.8.4.3) Karda iz: zemin karlıysa (karortusu.js `karKalinligi`, gölgelendirici ile aynı formül) iz karı bastırılmış soğuk mavi-gri (ince karda altından toprak
// görünür: kalınlığa göre toprak rengine karışır) ve çok belirgin, %30 daha geniş, kar yağdıkça kalıcı olur; kapsama ve kalınlık ayak izi başına bir kez okunur.
// Kullanım: const izler = ayakIziOlustur({ islak: islak.seviye, kar: karOrtusu.seviye }); sahne.add(izler.mesh);
//           her karede: izler.guncelle(kamera.position, saniye);

import * as THREE from "three";
import { yukseklik, bolgeAgirliklari, yolAgirligi, suCukurlugu } from "./harita.js";
import { tesviyeAgirligi } from "./tesviye.js";
import { camurSeviyesi } from "./camur.js";
import { karKalinligi } from "./karortusu.js";

const ARAZI_YARI = 150, KARE = 1.875; // harita.js / dunya.js köşe aralığı
const KAPASITE = 140;      // aynı anda en çok iz
const OMUR = 50;           // saniye: iz bu sürede tamamen silinir
const ADIM = 0.8;          // iki iz arası yürüme mesafesi (m)
const YAN = 0.13;          // sağ-sol ayak ayrımı (m)
const ISLAK_IZ = { guc: 0.22, genislik: 0.15, omur: 1.0 }; // tam ıslakken: ek güç, ek genişlik oranı, ek ömür oranı (ömür x2)
const CAMUR_IZ = { guc: 0.45, genislik: 0.12, omur: 0.2, azalma: 0.7 }; // tam çamurda ek güç/genişlik/ömür; ayakkabıdaki çamur her adımda bu kadar kalır
const KAR_IZ = { genislik: 0.3, boy: 0.12, omur: 0.5, esik: 0.35 }; // (1.8.4.3) karda iz: ek genişlik/boy oranı, ek ömür (seviyeyle), karlı sayılma eşiği (kapsama)
const YUKARI = new THREE.Vector3(0, 1, 0);

// Tek ayak: ön taban + topuk. İleri yön +X. Saydamlık merkezde yüksek, kenarda sıfır.
export function izGeometrisi() {
  const konum = [], boya = [];
  const halka = (cx, rx, rz, merkezA) => {
    const dilim = 12;
    const nokta = (k, olcek) => {
      const a = (k / dilim) * Math.PI * 2;
      return [cx + Math.cos(a) * rx * olcek, 0, Math.sin(a) * rz * olcek];
    };
    const ekle = (p, a) => { konum.push(...p); boya.push(1, 1, 1, a); };
    for (let k = 0; k < dilim; k++) {
      // merkezden iç halkaya
      ekle([cx, 0, 0], merkezA); ekle(nokta(k, 0.78), 0.7); ekle(nokta(k + 1, 0.78), 0.7);
      // iç halkadan dış halkaya (yumuşak kenar)
      ekle(nokta(k, 0.78), 0.7); ekle(nokta(k, 1), 0); ekle(nokta(k + 1, 1), 0);
      ekle(nokta(k, 0.78), 0.7); ekle(nokta(k + 1, 0.78), 0.7); ekle(nokta(k + 1, 1), 0);
    }
  };
  halka(0.075, 0.125, 0.058, 0.5); // ön taban
  halka(-0.105, 0.058, 0.046, 0.55); // topuk
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(konum, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(boya, 4));
  return g;
}

// islak: () => 0-1 (islak.js `seviye`); verilmezse hep kuru.
export function ayakIziOlustur({ islak = () => 0, kar = () => 0, isik = () => 1 } = {}) {
  const karIsik = { value: 0.3 }; // MeshBasicMaterial isiktan etkilenmez: karli izin rengi gokyuzu isik gucune gore olceklenir (gece/bulutta koyu)
  const malzeme = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  // İzin rengi sabit koyu toprak; silinme, örnek renginin kırmızı kanalıyla (0..1) saydamlığa çevrilir.
  malzeme.onBeforeCompile = (g) => {
    g.uniforms.uKarIsik = karIsik;
    g.fragmentShader = "uniform float uKarIsik;\n" + g.fragmentShader;
    g.fragmentShader = g.fragmentShader.replace("#include <color_fragment>",
      "#include <color_fragment>\n// vColor.r = solma (saydamlik), vColor.b = kar orani (0 toprak izi, 1 kalin karda iz)\ndiffuseColor.rgb = mix(vec3(0.07, 0.05, 0.035), vec3(0.42, 0.47, 0.57) * uKarIsik, vColor.b);\ndiffuseColor.a = vColor.a * vColor.r;");
  };
  malzeme.customProgramCacheKey = () => "ayakizi-kar";

  const mesh = new THREE.InstancedMesh(izGeometrisi(), malzeme, KAPASITE);
  mesh.setColorAt(0, new THREE.Color(0, 0, 0));
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.renderOrder = 2;

  // Çizilen arazi üçgeninin üstündeki yükseklik ve normal (iz zemine oturur).
  const normal = new THREE.Vector3();
  const kose = (i, j) => yukseklik(i * KARE - ARAZI_YARI, j * KARE - ARAZI_YARI);
  function zemin(x, z) {
    const gx = (x + ARAZI_YARI) / KARE, gz = (z + ARAZI_YARI) / KARE;
    const ix = Math.floor(gx), iz = Math.floor(gz), u = gx - ix, v = gz - iz;
    const b = kose(ix, iz + 1), d = kose(ix + 1, iz);
    if (u + v <= 1) {
      const a = kose(ix, iz);
      normal.set(a - d, KARE, a - b).normalize();
      return a + (d - a) * u + (b - a) * v;
    }
    const c = kose(ix + 1, iz + 1);
    normal.set(b - c, KARE, d - c).normalize();
    return c + (b - c) * (1 - u) + (d - c) * (1 - v);
  }

  const kayitlar = []; // { matris, dogum, guc }
  let sayac = 0, sagAyak = false, katedilen = 0, sonX = null, sonZ = null;
  let camurBulasma = 0; // ayakkabıya yapışmış çamur (0-1)
  const bolge = {};
  const karDurumu = {}, cukurDurumu = {};
  const egim = new THREE.Quaternion(), don = new THREE.Quaternion();
  const m = new THREE.Matrix4(), konum = new THREE.Vector3(), olcek = new THREE.Vector3(1, 1, 1);
  const renk = new THREE.Color();

  function izBirak(x, z, yonX, yonZ, simdi) {
    // Yer sertliği: çıplak toprak ve patikada belirgin, çimde belli belirsiz, çakılda silik.
    bolgeAgirliklari(x, z, bolge);
    const nem = islak();
    // Çamur: basılan yerdeki çamur oranı; çamurdan çıkınca ayakkabıdaki çamur her adımda azalır ve izi sürer
    const camur = camurSeviyesi(x, z, nem);
    if (camur > 0.25) camurBulasma = Math.max(camurBulasma, Math.min(1, 0.5 + 0.5 * camur));
    else camurBulasma *= CAMUR_IZ.azalma;
    if (camurBulasma < 0.04) camurBulasma = 0;
    const camurEtki = Math.max(camur, camurBulasma);
    // Kar (1.8.4.3): bastığın yer karlıysa iz çok belirgin, kalın karda mavi-gri, ince karda toprak rengi görünür
    const seviye = kar();
    let karOrani = 0, karIz = 0;
    if (seviye > 0.002) {
      karKalinligi(x, z, seviye, suCukurlugu(x, z, cukurDurumu).cukur, karDurumu);
      if (karDurumu.kapsama > KAR_IZ.esik) { karIz = karDurumu.kapsama; karOrani = Math.min(1, 0.25 + karDurumu.kalinlik / 0.05); }
    }
    const guc = Math.min(1, 0.12 + 1.0 * bolge.ciplak + 0.55 * bolge.kuru + 0.9 * Math.max(yolAgirligi(x, z), tesviyeAgirligi(x, z)) - 0.35 * bolge.cakil + 0.7 * bolge.kum + ISLAK_IZ.guc * nem + CAMUR_IZ.guc * camurEtki + 0.8 * karIz);
    if (guc < 0.15) return;
    const yan = sagAyak ? 1 : -1;
    sagAyak = !sagAyak;
    const px = x + -yonZ * YAN * yan, pz = z + yonX * YAN * yan;
    const y = zemin(px, pz) + 0.012;
    egim.setFromUnitVectors(YUKARI, normal);
    don.setFromAxisAngle(YUKARI, Math.atan2(-yonZ, yonX)).premultiply(egim);
    // Ayak boyu biraz değişir; sağ ayak hafif dışa bakar.
    const boy = 0.95 + Math.random() * 0.15;
    konum.set(px, y, pz);
    const matris = new THREE.Matrix4().compose(konum, don, olcek.set(boy * (1 + 0.05 * nem + KAR_IZ.boy * karIz), 1, boy * (1 + ISLAK_IZ.genislik * nem + CAMUR_IZ.genislik * camurEtki + KAR_IZ.genislik * karIz)));
    const kayit = { matris, dogum: simdi, guc, omur: OMUR * (1 + ISLAK_IZ.omur * nem) * (1 + CAMUR_IZ.omur * camurEtki) * (1 + KAR_IZ.omur * karIz * seviye), karOrani };
    if (kayitlar.length < KAPASITE) kayitlar.push(kayit); else kayitlar[sayac % KAPASITE] = kayit;
    sayac++;
  }

  return {
    mesh,
    guncelle(oyuncu, simdi) {
      karIsik.value = 0.06 + 0.4 * isik();
      if (sonX === null) { sonX = oyuncu.x; sonZ = oyuncu.z; }
      const dx = oyuncu.x - sonX, dz = oyuncu.z - sonZ, uzunluk = Math.hypot(dx, dz);
      if (uzunluk > 4) { sonX = oyuncu.x; sonZ = oyuncu.z; katedilen = 0; } // ışınlanma: iz bırakma
      else if (uzunluk > 0.001) {
        katedilen += uzunluk;
        if (katedilen >= ADIM) {
          izBirak(oyuncu.x, oyuncu.z, dx / uzunluk, dz / uzunluk, simdi);
          katedilen = 0;
        }
        sonX = oyuncu.x; sonZ = oyuncu.z;
      }
      // Silinme: her karede örnek renklerini güncelle (en çok 140 iz).
      let n = 0;
      for (const k of kayitlar) {
        const yas = (simdi - k.dogum) / k.omur;
        if (yas >= 1) continue;
        const solma = k.guc * (1 - yas) * (1 - yas);
        mesh.setMatrixAt(n, k.matris);
        mesh.setColorAt(n, renk.setRGB(solma, solma, k.karOrani));
        n++;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
