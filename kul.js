// kul.js — KÜL YIĞINLARI (aşama 1.6.7)
// Obadan atılmış ocak külü: toz gibi ince, kabuk bağlamış kırıntılı, içinde kömür parçaları ve yanık dallar olan alçak yığın.
//   - Yığın gövdesi dokulu bir tümsektir (ince kül tanesi dokusu + tümsek haritası); aşındıkça (morph) yassılır.
//   - Üstünde ve çevresinde tek tek kül kırıntıları (yassı, düzensiz parçalar) ve kömür parçaları durur.
// DAVRANIŞ:
//   - Her ADIMDA (0,8 m) basılan ayağın altından kül bulutu kalkar; ayağın dibindeki kırıntılar kısa sıçrayıp düşer
//     (uçup gitmez, kül kırıntısı hafif ama uçan kuş tüyü değil). Yığın adım adım yassılır ve etrafa yayılır.
//   - BULAŞMA: külün içine basan ayakkabıya kül yapışır; yığından çıktıktan sonra birkaç adım daha her adımda
//     ince toz kalkar ve yere silik, açık gri kül izi çıkar; her adımda azalır, ~5 adımda biter.
//   - Güçlü rüzgâr hamlesinde kırıntılar kalkar, rüzgâr yönünde savrulur, uzağa düşenler toprağa karışıp kaybolur;
//     hamle sırasında yığından ince kül dumanı tüter. Yığın zamanla biraz erir.
// YAĞMUR (1.8.3.3b.4): ıslak kül ağırlaşır ve yapışır.
//   - Islaklık arttıkça rüzgâr kırıntıyı kaldırmaz, kül dumanı tütmez; ayakla kalkan toz azalır ve soluklaşır;
//     ayağın dibindeki kırıntılar sıçramak yerine yapışıp yerinde kalır.
//   - Islak külde ayakkabıya bulaşan kül daha uzun süre kalır (~11 adım), iz daha koyu ve çamurludur; ama yağmur yağarken
//     kül izi hızla yıkanıp silinir.
//   - Yağmur yığını yavaşça yassıltır (sağanakta ~10 dk'da en çok %45); yağmur dinince yassılma geri gelmez.
// Kullanım (yasamizi.js): const kul = kulSistemiOlustur({ yerler, bulut, dokunmatik, islak, yagmur }); kul.guncelle(oyuncu, gecen, simdi, isik)
//   islak, yagmur: () => 0-1 veren işlevler (islak.seviye, hava.yagmur); verilmezse yağmur etkisi yok.

import * as THREE from "three";
import { zemin, duzgun, ruzgarDurumu, parcaHavuzu, kesekGeometrisi, tilGurultu } from "./yasamortak.js";
import { gurultu, renk, tohumluUretec, cubuk, orgu, v3 } from "./dokuntu.js";
import { izGeometrisi } from "./ayakizi.js";

const HALKA = 7, DILIM = 28;
const MAKS_EROZYON = 0.88;      // yığın en çok bu kadar yassılır
const UCUS_MENZIL = 9;          // yığından bu kadar uzağa düşen kırıntı toprağa karışıp kaybolur (m)
const KUL_BULUT_RENGI = renk(0xaaa69c);
const ADIM_BOYU = 0.8;          // iki adım arası (m); ayakizi.js ile aynı
const KOSU_ADIM_BOYU = 1.2;     // koşarken adım daha uzun
const YAN = 0.13;               // sağ-sol ayak ayrımı (m)
const BULASMA_AZALMA = 0.58;    // her adımda ayakkabıdaki kül bu kadar kalır
const IZ_KAPASITE = 48, IZ_OMRU = 35; // kül izi sayısı ve silinme süresi (sn)
// Yağmur (1.8.3.3b.4)
const ISLAK_BULASMA_AZALMA = 0.78; // tam ıslakken ayakkabıdaki kül her adımda bu kadar kalır (kuruda BULASMA_AZALMA)
const YAGMUR_IZ_YIKAMA = 3;        // sağanakta kül izi (1 + bu) kat hızlı yaşlanır (silinir)
const YAGMUR_ERIME = { enCok: 0.45, sure: 600 }; // sağanakta yığının en çok bu kadar yassılması ve gereken süre (sn)

// ---------------------------------------------------------------- DOKU
function kulDokusu() {
  const n = 256;
  const tuval = document.createElement("canvas");
  tuval.width = tuval.height = n;
  const ctx = tuval.getContext("2d");
  const goruntu = ctx.createImageData(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = 0.5 * tilGurultu(x / n * 8, y / n * 8, 8) + 0.3 * tilGurultu(x / n * 32, y / n * 32, 32) + 0.2 * tilGurultu(x / n * 96, y / n * 96, 96);
      const gri = 150 + 95 * v;
      const i = (y * n + x) * 4;
      goruntu.data[i] = gri; goruntu.data[i + 1] = gri * 0.985; goruntu.data[i + 2] = gri * 0.95; goruntu.data[i + 3] = 255;
    }
  }
  ctx.putImageData(goruntu, 0, 0);
  const r = tohumluUretec(31337);
  // ince kömür tozu ve beyaz kireçlenmiş kırıntı lekeleri
  for (let i = 0; i < 1100; i++) { ctx.fillStyle = `rgba(38,34,30,${0.25 + r() * 0.4})`; ctx.fillRect(r() * n, r() * n, 1 + r() * 1.4, 1 + r() * 1.4); }
  for (let i = 0; i < 500; i++) { ctx.fillStyle = `rgba(246,243,236,${0.3 + r() * 0.4})`; ctx.fillRect(r() * n, r() * n, 1 + r() * 1.6, 1 + r() * 1.6); }
  const doku = new THREE.CanvasTexture(tuval);
  doku.wrapS = doku.wrapT = THREE.RepeatWrapping;
  doku.colorSpace = THREE.SRGBColorSpace;
  doku.anisotropy = 4;
  return doku;
}

// ---------------------------------------------------------------- GÖVDE (tümsek)
// Hem yığının yüksekliğini veren fonksiyonu hem de morph hedefli geometriyi üretir.
function tepeKur(y, tepe, doku) {
  const tohum = y.tohum % 997;
  const kenarYaricap = (a) => y.yaricap * (0.8 + 0.3 * gurultu(Math.cos(a) * 1.3 + tohum, Math.sin(a) * 1.3, 0.7));
  // (f: 0 merkez - 1 kenar, a: açı, duzlen: 1 tam yükseklik, ~0.18 yassılmış) -> zemine oturmuş nokta ve zemin üstü yükseklik
  const nokta = (f, a, duzlen = 1) => {
    f = Math.min(1, Math.max(0, f));
    const R = kenarYaricap(a) * f;
    const px = y.x + Math.cos(a + y.yaw) * R, pz = y.z + Math.sin(a + y.yaw) * R;
    const profil = Math.pow(Math.max(0, 1 - f * f), 1.2);
    const tumsek = (gurultu(px * 5, pz * 5, tohum) - 0.5) * 0.05 * (1 - f) + (gurultu(px * 14, pz * 14, tohum + 5) - 0.5) * 0.012 * (1 - f);
    const zg = zemin(px, pz);
    const h = (tepe * profil + tumsek) * duzlen - 0.02 * duzgun(0.8, 1, f);
    return { x: px, y: zg + h, z: pz, g: zg, h };
  };

  const toplam = 1 + HALKA * DILIM;
  const konum = new Float32Array(toplam * 3), yassi = new Float32Array(toplam * 3);
  const normal = new Float32Array(toplam * 3), boya = new Float32Array(toplam * 3), uv = new Float32Array(toplam * 2);
  const indeks = [];
  const sira = (i, k) => (i === 0 ? 0 : 1 + (i - 1) * DILIM + (k % DILIM));
  const n = new THREE.Vector3(), pf = new THREE.Vector3(), pa = new THREE.Vector3();

  for (let i = 0; i <= HALKA; i++) {
    for (let k = 0; k < (i === 0 ? 1 : DILIM); k++) {
      const f = i / HALKA, a = (k / DILIM) * Math.PI * 2;
      const p = nokta(f, a), d = nokta(f, a, 0.18);
      const v = sira(i, k);
      konum.set([p.x, p.y, p.z], v * 3);
      yassi.set([d.x, d.y, d.z], v * 3);
      if (i === 0) n.set(0, 1, 0);
      else {
        const f1 = nokta(f + 0.05, a), f0 = nokta(f - 0.05, a), a1 = nokta(f, a + 0.2), a0 = nokta(f, a - 0.2);
        pf.set(f1.x - f0.x, f1.y - f0.y, f1.z - f0.z);
        pa.set(a1.x - a0.x, a1.y - a0.y, a1.z - a0.z);
        n.crossVectors(pa, pf).normalize();
        if (n.y < 0) n.negate();
      }
      normal.set([n.x, n.y, n.z], v * 3);
      // kül rengi: ortası yanık/koyu, kenarda toprağa karışır; doku asıl rengi verir
      const gur = 0.9 + 0.2 * gurultu(p.x * 3, p.z * 3, tohum + 2);
      const merkezKoyu = 0.8 + 0.2 * duzgun(0, 0.5, f);
      const toprak = duzgun(0.72, 1, f);
      boya[v * 3] = (0.95 * (1 - toprak) + 0.5 * toprak) * gur * merkezKoyu;
      boya[v * 3 + 1] = (0.94 * (1 - toprak) + 0.4 * toprak) * gur * merkezKoyu;
      boya[v * 3 + 2] = (0.92 * (1 - toprak) + 0.28 * toprak) * gur * merkezKoyu;
      uv[v * 2] = p.x * 0.8; uv[v * 2 + 1] = p.z * 0.8;
    }
  }
  for (let k = 0; k < DILIM; k++) {
    indeks.push(0, sira(1, k + 1), sira(1, k)); // merkez yelpazesi
    for (let i = 1; i < HALKA; i++) {
      indeks.push(sira(i, k), sira(i, k + 1), sira(i + 1, k));
      indeks.push(sira(i, k + 1), sira(i + 1, k + 1), sira(i + 1, k));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(konum, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  g.setAttribute("color", new THREE.BufferAttribute(boya, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(indeks);
  g.morphAttributes.position = [new THREE.BufferAttribute(yassi, 3)]; // erime: yığın yassılır
  const malzeme = new THREE.MeshStandardMaterial({ map: doku, bumpMap: doku, bumpScale: 2.2, vertexColors: true, roughness: 1, metalness: 0 });
  const mesh = new THREE.Mesh(g, malzeme);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return { mesh, nokta };
}

// Kül kırıntısı: 7 köşeli, hafif kaşık biçimli yassı parça (çift yüzlü).
function kirintiGeometrisi() {
  const N = 7, r = tohumluUretec(77);
  const kenar = [];
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2 + (r() - 0.5) * 0.5, rr = 0.7 + 0.5 * r();
    kenar.push([Math.cos(a) * rr, 0.15 * r(), Math.sin(a) * rr]);
  }
  const konum = [], boya = [], uv = [];
  const ekle = (p, c) => { konum.push(...p); boya.push(c, c, c); uv.push(0.5 + p[0] * 0.5, 0.5 + p[2] * 0.5); };
  for (let k = 0; k < N; k++) {
    const s = (k + 1) % N;
    ekle([0, 0, 0], 1.0); ekle(kenar[s], 0.86 + 0.12 * r()); ekle(kenar[k], 0.86 + 0.12 * r());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(konum, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(boya, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- SİSTEM
export function kulSistemiOlustur({ yerler, bulut, dokunmatik, islak = () => 0, yagmur = () => 0 }) {
  const grup = new THREE.Group();
  grup.userData.tip = "kul";
  const rastgele = Math.random;
  const doku = kulDokusu();
  const q = new THREE.Quaternion(), euler = new THREE.Euler();

  // ---- yığınlar ----
  const yiginlar = yerler.map((y, idx) => {
    const r = tohumluUretec(y.tohum + 5);
    const tepe = 0.10 + r() * 0.10;
    const { mesh, nokta } = tepeKur(y, tepe, doku);
    grup.add(mesh);
    return {
      ...y, idx, tepe, mesh, nokta, r2: (y.yaricap * 1.3) * (y.yaricap * 1.3),
      n: 0, ilk: 0, komurIlk: 0, komurN: 0, evde: 0, evde0: 1, kaybolan: 0, tozKaybi: 0, yagmurEri: 0, erozyon: 0, gosterilen: 0,
      home: null, komurHome: null,
    };
  });

  // ---- kül kırıntıları ve kömür parçaları (havuzlar) ----
  const yogunluk = dokunmatik ? 0.6 : 1;
  const kirintiSayilari = yiginlar.map((h) => Math.round((80 + 80 * h.yaricap) * yogunluk));
  const komurSayilari = yiginlar.map((h) => Math.round((4 + 5 * h.yaricap) * (dokunmatik ? 0.7 : 1)));
  const kirintiToplam = kirintiSayilari.reduce((a, b) => a + b, 0);
  const komurToplam = komurSayilari.reduce((a, b) => a + b, 0);

  const kirintiMalzeme = new THREE.MeshStandardMaterial({ map: doku, vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  const kirinti = parcaHavuzu({ geometri: kirintiGeometrisi(), malzeme: kirintiMalzeme, kapasite: Math.max(1, kirintiToplam) });
  const komurMalzeme = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const komur = parcaHavuzu({
    geometri: kesekGeometrisi({ tohum: 91, yassi: 0.7, acik: renk(0x3a3631), koyu: renk(0x151311), titrek: 0.32 }),
    malzeme: komurMalzeme, kapasite: Math.max(1, komurToplam), golge: !dokunmatik,
  });
  grup.add(kirinti.mesh, komur.mesh);

  const KIRINTI_KALINLIK = 0.007;
  const renkKul = new THREE.Color();
  let kirintiSira = 0, komurSira = 0;
  for (const h of yiginlar) {
    const r = tohumluUretec(h.tohum + 11);
    h.n = kirintiSayilari[h.idx]; h.ilk = kirintiSira;
    h.home = new Float32Array(h.n * 4); // gx, gz, zemin, yükseklik
    for (let k = 0; k < h.n; k++) {
      const i = kirintiSira++;
      const evde = r() < 0.62;
      let x, z, g, hh;
      if (evde) {
        const p = h.nokta(Math.sqrt(r()) * 0.92, r() * Math.PI * 2);
        x = p.x; z = p.z; g = p.g; hh = p.h; h.evde++;
      } else { // yığın çevresine dağılmış ince kül tabakası
        const a = r() * Math.PI * 2, d = h.yaricap * (0.85 + 1.1 * r());
        x = h.x + Math.cos(a) * d; z = h.z + Math.sin(a) * d; g = zemin(x, z); hh = 0;
      }
      h.home.set([x, z, g, hh], k * 4);
      const olcek = 0.016 + 0.034 * r();
      q.setFromEuler(euler.set((r() - 0.5) * 0.25, r() * Math.PI * 2, (r() - 0.5) * 0.25, "YXZ"));
      const t = r();
      renkKul.set(t < 0.16 ? 0x3b3631 : t < 0.24 ? 0xd9d5cb : 0xb7b3a9).multiplyScalar(0.62 + 0.4 * r());
      kirinti.koy(i, x, g + hh + KIRINTI_KALINLIK * 0.5 + 0.002, z, q, olcek, KIRINTI_KALINLIK, olcek, renkKul, evde ? 1 : 3);
      kirinti.etiket[i] = h.idx;
    }
    h.evde0 = Math.max(1, h.evde);

    h.komurN = komurSayilari[h.idx]; h.komurIlk = komurSira;
    h.komurHome = new Float32Array(h.komurN * 4);
    for (let k = 0; k < h.komurN; k++) {
      const i = komurSira++;
      const evde = r() < 0.7;
      let x, z, g, hh;
      if (evde) { const p = h.nokta(Math.sqrt(r()) * 0.7, r() * Math.PI * 2); x = p.x; z = p.z; g = p.g; hh = p.h; }
      else { const a = r() * Math.PI * 2, d = h.yaricap * (0.9 + 0.7 * r()); x = h.x + Math.cos(a) * d; z = h.z + Math.sin(a) * d; g = zemin(x, z); hh = 0; }
      h.komurHome.set([x, z, g, hh], k * 4);
      const olcek = 0.014 + 0.032 * r();
      q.setFromEuler(euler.set(r() * 6, r() * 6, r() * 6, "YXZ"));
      komur.koy(i, x, g + hh + olcek * 0.3, z, q, olcek, olcek * 0.8, olcek, renkKul.setRGB(1, 1, 1).multiplyScalar(0.7 + 0.5 * r()), evde ? 1 : 3);
      komur.etiket[i] = h.idx;
    }
  }

  // ---- yanık dallar (sabit, yarı yanmış odun) ----
  {
    const dalOrgu = orgu();
    const koyuKap = [renk(0x2a2622), renk(0x211e1b), renk(0x181614)];
    const kulRengi = renk(0xa5a198), kara = renk(0x1d1a17);
    for (const h of yiginlar) {
      const r = tohumluUretec(h.tohum + 21);
      const adet = 2 + Math.floor(r() * 3);
      for (let d = 0; d < adet; d++) {
        const a = r() * Math.PI * 2, uzaklik = h.yaricap * (0.3 + 0.9 * r());
        const bx = h.x + Math.cos(a) * uzaklik, bz = h.z + Math.sin(a) * uzaklik;
        const boy = 0.22 + 0.3 * r(), yon = r() * Math.PI * 2, yaricap = 0.011 + 0.009 * r();
        const dx = Math.cos(yon), dz = Math.sin(yon);
        const noktalar = [], yaricaplar = [];
        for (let k = 0; k < 5; k++) {
          const t = k / 4, e = Math.sin(t * Math.PI) * 0.03 * (r() - 0.3);
          const px = bx + dx * boy * (t - 0.5) - dz * e, pz = bz + dz * boy * (t - 0.5) + dx * e;
          noktalar.push(v3(px, zemin(px, pz) + yaricap * 0.7, pz));
          yaricaplar.push(yaricap * (1 - 0.3 * t));
        }
        cubuk(dalOrgu, noktalar, yaricaplar, (i, k) => kara.clone().lerp(kulRengi, Math.max(0, gurultu(i * 2.1 + h.idx, k * 1.7, d) - 0.45) * 1.6), 5, koyuKap);
      }
    }
    const dallar = new THREE.Mesh(dalOrgu.bitir(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }));
    dallar.receiveShadow = true;
    dallar.castShadow = !dokunmatik;
    grup.add(dallar);
  }

  // ---- kül ayak izleri (yığından çıkınca birkaç adım) ----
  const izMalzeme = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const izIsik = { value: 1 }, izIslak = { value: 0 }; // izIslak: ıslak kül izi daha koyu ve belirgin (çamur)
  izMalzeme.onBeforeCompile = (g) => {
    g.uniforms.uIsik = izIsik;
    g.uniforms.uIslak = izIslak;
    g.fragmentShader = g.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uIsik;\nuniform float uIslak;")
      .replace("#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb = vec3(0.36, 0.35, 0.32) * (0.25 + 0.75 * uIsik) * (1.0 - 0.4 * uIslak);\ndiffuseColor.a = min(1.0, vColor.a * vColor.r * 0.8 * (1.0 + 0.35 * uIslak));");
  };
  izMalzeme.customProgramCacheKey = () => "kulizi-2";
  const izMesh = new THREE.InstancedMesh(izGeometrisi(), izMalzeme, IZ_KAPASITE);
  izMesh.setColorAt(0, new THREE.Color(0, 0, 0));
  izMesh.frustumCulled = false;
  izMesh.count = 0;
  izMesh.renderOrder = 3; // ayakizi.js'in koyu izinin üstünde
  grup.add(izMesh);
  const izlar = []; // { matris, dogum, guc }
  let izSayaci = 0;
  const izMatris = new THREE.Matrix4(), izKonum = new THREE.Vector3(), izOlcek = new THREE.Vector3(), izNormal = new THREE.Vector3();
  const izEgim = new THREE.Quaternion(), izDon = new THREE.Quaternion(), izRenk = new THREE.Color();
  const YUKARI = new THREE.Vector3(0, 1, 0);

  function izBirak(x, z, yonX, yonZ, guc, simdi) {
    const e = 0.2;
    izNormal.set(zemin(x - e, z) - zemin(x + e, z), 2 * e, zemin(x, z - e) - zemin(x, z + e)).normalize();
    izEgim.setFromUnitVectors(YUKARI, izNormal);
    izDon.setFromAxisAngle(YUKARI, Math.atan2(-yonZ, yonX)).premultiply(izEgim);
    const boy = 0.95 + Math.random() * 0.15;
    izKonum.set(x, yuzeyYuksekligi(x, z) + 0.016, z);
    const kayit = { matris: new THREE.Matrix4().compose(izKonum, izDon, izOlcek.set(boy, 1, boy)), yas: 0, guc }; // yas (sn): yağmurda daha hızlı akar
    if (izlar.length < IZ_KAPASITE) izlar.push(kayit); else izlar[izSayaci % IZ_KAPASITE] = kayit;
    izSayaci++;
  }

  function izleriGuncelle(gecen) {
    const akis = gecen * (1 + YAGMUR_IZ_YIKAMA * yag); // yağmur kül izini yıkar
    let n = 0;
    for (const k of izlar) {
      k.yas += akis;
      const yas = k.yas / IZ_OMRU;
      if (yas >= 1) continue;
      const solma = k.guc * (1 - yas) * (1 - yas);
      izMesh.setMatrixAt(n, k.matris);
      izMesh.setColorAt(n, izRenk.setRGB(solma, solma, solma));
      n++;
    }
    izMesh.count = n;
    izMesh.instanceMatrix.needsUpdate = true;
    if (izMesh.instanceColor) izMesh.instanceColor.needsUpdate = true;
  }

  // ---- fizik ortamı ----
  let simdiT = 0;
  let isl = 0, yag = 0; // ıslaklık ve yağmur şiddeti (0-1), her karede okunur
  const ruz = { guc: 0, hiz: 0, vx: 0, vz: 0 };

  // Yığının (aşınmış) yüzeyi: parçalar yığının içine düşüp kaybolmasın.
  function yuzeyYuksekligi(x, z) {
    let y = zemin(x, z);
    for (const h of yiginlar) {
      const dx = x - h.x, dz = z - h.z, d2 = dx * dx + dz * dz;
      if (d2 > h.r2) continue;
      const f = Math.sqrt(d2) / (h.yaricap * 0.85);
      if (f >= 1) continue;
      y += h.tepe * Math.pow(1 - f * f, 1.2) * (1 - 0.82 * h.erozyon);
    }
    return y;
  }

  const kirintiOrtami = {
    sekmeEsigi: 99, surtunme: 25,
    hiz(i, dt, V) {
      const ix = i * 3;
      ruzgarDurumu(kirinti.P[ix], kirinti.P[ix + 2], simdiT, ruz);
      // Kırıntı hafif ama uçan tüy değil: rüzgâra zayıf uyar, hızla düşer.
      // Islak kırıntı ağırdır: rüzgâra az uyar, kaldırılmaz, daha hızlı düşer.
      const kuru = 1 - duzgun(0.15, 0.7, isl);
      const k = Math.min(1, 0.9 * dt);
      V[ix] += (ruz.vx * 0.6 * kuru - V[ix]) * k;
      V[ix + 2] += (ruz.vz * 0.6 * kuru - V[ix + 2]) * k;
      const kaldir = ruz.guc > 0.8 ? (ruz.guc - 0.8) * 3.0 * (0.5 + 0.5 * Math.sin(simdiT * 3.1 + i)) * kuru : 0;
      V[ix + 1] += ((-1.6 - 0.8 * isl + kaldir) - V[ix + 1]) * Math.min(1, 4 * dt);
    },
    yuzey: yuzeyYuksekligi,
    yerlesti(i) {
      const h = yiginlar[kirinti.etiket[i]];
      if (Math.hypot(kirinti.P[i * 3] - h.x, kirinti.P[i * 3 + 2] - h.z) > UCUS_MENZIL) kirinti.sil(i); // uzağa düştü: toprağa karıştı
    },
  };
  const komurOrtami = {
    sekmeEsigi: 0.7, surtunme: 14, sekme: 0.15, yatayKorunum: 0.4, duruHizi: 0.2,
    hiz(i, dt, V) { const s = Math.max(0, 1 - 0.8 * dt); V[i * 3 + 1] -= 9.8 * dt; V[i * 3] *= s; V[i * 3 + 2] *= s; },
    yuzey: yuzeyYuksekligi,
  };

  // ---- yardımcılar ----
  function erozyonGuncelle(h) {
    const e = Math.min(MAKS_EROZYON, 0.8 * (h.kaybolan / h.evde0) + h.tozKaybi + h.yagmurEri);
    if (e === h.erozyon) return;
    h.erozyon = e;
    h.mesh.morphTargetInfluences[0] = Math.min(1, e / 0.88);
    if (Math.abs(e - h.gosterilen) < 0.02) return;
    h.gosterilen = e;
    // Yığında kalan kırıntı ve kömürler aşınan yüzeyle birlikte alçalır.
    const eski = (havuz, ilk, n, home, kal) => {
      for (let k = 0; k < n; k++) {
        const i = ilk + k;
        if (havuz.durum[i] !== 1) continue;
        havuz.P[i * 3 + 1] = home[k * 4 + 2] + home[k * 4 + 3] * (1 - 0.82 * e) + kal(i);
        havuz.yaz(i);
      }
    };
    eski(kirinti, h.ilk, h.n, h.home, (i) => kirinti.S[i * 3 + 1] * 0.5 + 0.002);
    eski(komur, h.komurIlk, h.komurN, h.komurHome, (i) => komur.S[i * 3 + 1] * 0.4);
  }

  function ucur(havuz, h, i, vx, vy, vz, donus) {
    if (havuz === kirinti && havuz.durum[i] === 1) { h.evde--; h.kaybolan++; }
    havuz.uyandir(i, vx, vy, vz, (rastgele() - 0.5) * donus, (rastgele() - 0.5) * donus, (rastgele() - 0.5) * donus);
  }

  const kulBulutu = (x, y, z, vx, vy, vz, boyut, alfa, omur) =>
    bulut.yay(x, y, z, vx, vy, vz, boyut, 0.5, alfa, omur, KUL_BULUT_RENGI, 0.25, 0.85);

  // (x,z) noktasında ayağın kül içinde olma derecesi 0-1 ve hangi yığın (yığının içi 0.4-1, çevresindeki ince tabaka en çok 0.4).
  const temasSonucu = { t: 0, h: null };
  function kulTemasi(x, z) {
    let en = 0, hh = null;
    for (const h of yiginlar) {
      const dx = x - h.x, dz = z - h.z;
      if (dx * dx + dz * dz > h.r2 * 1.4) continue;
      const d = Math.sqrt(dx * dx + dz * dz), R = h.yaricap;
      let t = 0;
      if (d < R) { const f = d / R; t = 0.4 + 0.6 * Math.pow(1 - f * f, 1.2); }
      else if (d < R * 1.6) t = 0.4 * (1 - (d - R) / (0.6 * R));
      t *= 1 - 0.5 * h.erozyon;
      if (t > en) { en = t; hh = h; }
    }
    temasSonucu.t = en; temasSonucu.h = hh;
    return temasSonucu;
  }

  // Basılan ayağın dibindeki kırıntılar ve kömürler kısa sıçrayıp düşer.
  function ayakDibiniTepele(h, fx, fz, yx, yz, guc) {
    const kare = 0.34 * 0.34;
    for (let k = 0; k < h.n; k++) {
      const i = h.ilk + k, d = kirinti.durum[i];
      if (d !== 1 && d !== 3) continue;
      const dx = kirinti.P[i * 3] - fx, dz = kirinti.P[i * 3 + 2] - fz, uz2 = dx * dx + dz * dz;
      if (uz2 > kare || rastgele() > 0.85 * (1 - 0.85 * isl)) continue; // ıslak kırıntı yapışıp yerinde kalır
      const uz = Math.sqrt(uz2) || 1, hiz = (0.5 + 0.6 * rastgele()) * (0.7 + 0.3 * guc) * (1 - 0.5 * isl);
      ucur(kirinti, h, i, (dx / uz * 0.7 + yx * 0.5) * hiz, 0.6 + rastgele() * 0.7, (dz / uz * 0.7 + yz * 0.5) * hiz, 8);
    }
    for (let k = 0; k < h.komurN; k++) {
      const i = h.komurIlk + k, d = komur.durum[i];
      if (d !== 1 && d !== 3) continue;
      const dx = komur.P[i * 3] - fx, dz = komur.P[i * 3 + 2] - fz, uz2 = dx * dx + dz * dz;
      if (uz2 > 0.09) continue;
      const uz = Math.sqrt(uz2) || 1, hiz = (0.4 + 0.25 * guc) * (1 - 0.3 * isl);
      ucur(komur, h, i, (dx / uz * 0.7 + yx * 0.5) * hiz, 0.5 + rastgele() * 0.5, (dz / uz * 0.7 + yz * 0.5) * hiz, 6);
    }
  }

  // Ayağın altından kalkan kül bulutu. guc 0-1: bulutun yoğunluğu.
  function adimTozu(fx, fz, yx, yz, guc, adet, hizOlcek) {
    adet = Math.round(adet * (1 - 0.85 * isl)); // ıslak kül toz kaldırmaz
    const soluk = 1 - 0.75 * isl;
    for (let k = 0; k < adet; k++) {
      const a = rastgele() * Math.PI * 2, yayilma = 0.3 + rastgele() * 0.6;
      const x = fx + (rastgele() - 0.5) * 0.16, z = fz + (rastgele() - 0.5) * 0.16;
      kulBulutu(x, yuzeyYuksekligi(x, z) + 0.04, z,
        Math.cos(a) * yayilma + yx * 0.4 * hizOlcek, 0.6 + rastgele() * 0.7, Math.sin(a) * yayilma + yz * 0.4 * hizOlcek,
        0.2 + 0.2 * rastgele() * (0.6 + 0.4 * guc), (0.28 + 0.3 * guc * (0.7 + 0.3 * rastgele())) * soluk, 1.3 + 1.2 * rastgele());
    }
  }

  // Oyuncu için bir adım: kül içine bastıysa toz kalkar, kırıntı sıçrar, ayakkabıya kül bulaşır;
  // bulaşıkken kül dışında da birkaç adım toz kalkar ve açık gri iz çıkar.
  let adimYolu = 0, sagAyak = false, bulasma = 0;
  function adimAt(oyuncu, simdi) {
    const yx = oyuncu.vx / oyuncu.hiz, yz = oyuncu.vz / oyuncu.hiz;
    const yan = sagAyak ? 1 : -1;
    sagAyak = !sagAyak;
    const fx = oyuncu.x - yz * YAN * yan, fz = oyuncu.z + yx * YAN * yan;
    const hizOlcek = Math.min(1.6, oyuncu.hiz / 5);
    const { t, h } = kulTemasi(fx, fz);
    if (t > 0.04 && h) {
      adimTozu(fx, fz, yx, yz, t, 3 + Math.round(6 * t * hizOlcek), hizOlcek);
      if (t > 0.3) ayakDibiniTepele(h, fx, fz, yx, yz, hizOlcek);
      h.tozKaybi += t * 0.006;
      erozyonGuncelle(h);
      bulasma = Math.max(bulasma, Math.min(1, 0.4 + 0.6 * t));
      if (t < 0.55) izBirak(fx, fz, yx, yz, bulasma * 0.8, simdi);
    } else if (bulasma > 0.06) {
      adimTozu(fx, fz, yx, yz, bulasma * 0.7, 1 + Math.round(2 * bulasma * hizOlcek), hizOlcek);
      izBirak(fx, fz, yx, yz, bulasma, simdi);
      bulasma *= BULASMA_AZALMA + (ISLAK_BULASMA_AZALMA - BULASMA_AZALMA) * isl; // ıslakken kül ayakkabıya daha çok yapışır
    } else bulasma = 0;
  }

  // ---- her kare ----
  return {
    mesh: grup,
    guncelle(oyuncu, gecen, simdi, isik = 1) {
      simdiT = simdi;
      isl = Math.min(1, Math.max(0, islak()));
      yag = Math.min(1, Math.max(0, yagmur()));
      izIsik.value = Math.max(0.2, isik);
      izIslak.value = isl;
      const kuru = 1 - duzgun(0.15, 0.7, isl); // ıslak kül rüzgârda savrulmaz, duman tütmez
      const erimeAdimi = yag > 0.05 ? gecen * yag * (YAGMUR_ERIME.enCok / YAGMUR_ERIME.sure) : 0;

      // Adım sayacı: her adımda (yürüyüşte 0,8 m, koşuda 1,2 m) ayağın altına bakılır.
      if (oyuncu.hiz > 0.6) {
        adimYolu += oyuncu.hiz * gecen;
        const boy = oyuncu.hiz > 8 ? KOSU_ADIM_BOYU : ADIM_BOYU;
        while (adimYolu >= boy) { adimYolu -= boy; adimAt(oyuncu, simdi); }
      }
      for (const h of yiginlar) {
        // Yağmur yığını yassıltır (uzaktakiler de: oyuncu yaklaşınca görünür)
        if (erimeAdimi > 0 && h.yagmurEri < YAGMUR_ERIME.enCok) h.yagmurEri = Math.min(YAGMUR_ERIME.enCok, h.yagmurEri + erimeAdimi);
        const dx = oyuncu.x - h.x, dz = oyuncu.z - h.z, d2 = dx * dx + dz * dz;
        if (d2 > 90 * 90) continue; // uzaktaki yığınlar donuk kalır
        let degisti = h.yagmurEri > 0;

        // Rüzgâr: güçlü hamlede kırıntılar kalkar, yığından ince kül tüter.
        ruzgarDurumu(h.x, h.z, simdi, ruz);
        if (ruz.guc > 0.8 && kuru > 0.02 && h.erozyon < MAKS_EROZYON) {
          const siddet = (ruz.guc - 0.8) / 0.2 * kuru;
          let adet = Math.floor(siddet * 0.035 * h.n * gecen + rastgele());
          for (let deneme = 0; adet > 0 && deneme < adet * 4; deneme++) {
            const i = h.ilk + Math.floor(rastgele() * h.n);
            const d = kirinti.durum[i];
            if (d !== 1 && d !== 3) continue;
            ucur(kirinti, h, i, ruz.vx * 0.5, 0.8 + rastgele() * 1.6, ruz.vz * 0.5, 16);
            adet--; degisti = true;
          }
        }
        if (ruz.guc > 0.6 && kuru > 0.02 && h.erozyon < MAKS_EROZYON) {
          const adet = Math.floor((ruz.guc - 0.6) / 0.4 * 9 * h.yaricap * gecen * kuru + rastgele());
          for (let k = 0; k < adet; k++) {
            const a = rastgele() * Math.PI * 2, d = rastgele() * h.yaricap * 0.9;
            const x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
            kulBulutu(x, yuzeyYuksekligi(x, z) + 0.04, z, ruz.vx * 0.3, 0.3 + rastgele() * 0.4, ruz.vz * 0.3, 0.22 + 0.2 * rastgele(), 0.1 + 0.1 * rastgele(), 1.6 + 1.4 * rastgele());
          }
          h.tozKaybi += adet * 0.0006; degisti = degisti || adet > 0;
        }

        if (degisti) erozyonGuncelle(h);
      }
      izleriGuncelle(gecen);
      kirinti.guncelle(gecen, kirintiOrtami);
      komur.guncelle(gecen, komurOrtami);
    },
  };
}
