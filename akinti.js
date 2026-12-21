// akinti.js — KURUMUŞ DERE YATAĞINDA GEÇİCİ AKINTI (aşama 1.10.3, dere-6)
// Yağmur uzun sürüp su birikintileri tamamen dolunca (birikinti.js seviyesi yüksek) yatak boyunca çamurlu bir su akar;
// yağmur dinince akıntı çekilir, geriye birikintiler (onlar da kendi hızıyla çekilir) ve kuruyunca çatlayan çamur kalır (catlak.js).
//   Seviye (akis, 0-1): birikinti seviyesi `esikBas`..`esikSon` arasındayken hedef 0'dan 1'e çıkar. Dolma `dolmaSuresi` sn, çekilme
//     `cekilmeSuresi` sn (güneşte ~2 kat hızlı, gecede yavaş). Eriyen kar birikintiyi en çok 0,5'e kadar doldurduğu için akıntı DOĞURMAZ.
//   Görünüm: yatak kesitlerinden (dere.js `dereKesitleri`) kurulan düz bir şerit; her kesitte su yüzeyi taban yüksekliği + derinlik,
//     yüzey yukarı doğru yükselir (ağıza doğru alçalır). Şerit, arazinin su düzlemini kestiği yerin ötesine taşar; kıyı çizgisini derinlik testi çizer.
//     Çamurlu kahverengi, yarı saydam; akış yönünde (başın aşağı, ağıza doğru) kayan çizgili normal haritası; kenarda gökyüzü yansıması.
//   Şerit yalnız menzil içindeki yataklar için, seviye değiştikçe (1/60 kademe) yeniden yazılır; akıntı yokken hiçbir şey çizilmez/çalışmaz.
//   suKatsayisi(x,z) (0-1): oyuncunun sudaki payı; yuzey.js yürüme hızını buna göre düşürür.
// Sınama: adrese ?akinti=0 ... 1 eklenirse seviye o değerde sabit kalır (yağmur gerekmez).
// Kullanım: const akinti = akintiOlustur({ birikinti: birikinti.seviye, isikGucu }); sahne.add(akinti.mesh);
//           her karede birikinti.guncelle'den SONRA akinti.guncelle(kamera.position, gecen).

import * as THREE from "three";
import { yukseklik } from "./harita.js";
import { dereDeger, dereKesitleri } from "./dere.js";

export const AKINTI_AYAR = {
  esikBas: 0.72,         // birikinti seviyesi bunun altındayken akıntı hedefi 0
  esikSon: 0.95,         // bunun üstünde hedef 1
  dolmaSuresi: 90,       // hedef 1 iken boştan doluya (sn)
  cekilmeSuresi: 420,    // hedef düşünce doludan boşa (sn); güneşte ~2 kat hızlı, gecede ~2 kat yavaş
  enCokDerinlik: 0.3,    // tam akıntıda su derinliği üst sınırı (m)
  derinlikOrani: 0.38,   // ... ve yatak derinliğinin bu kadarı (baş tarafta sığ yatakta su da sığ)
  menzil: 320,           // bu mesafedeki yataklar çizilir (m)
  akisHizi: 0.32,        // doku kayma hızı (doku tekrarı/sn); akıntı seviyesiyle birlikte artar
  yurumeYavaslama: 0.32, // tam akıntıda sudaki yürüme hızı kaybı (oran)
  kademe: 60,            // seviyenin şeride yazılma kademesi
};

const SU_RENGI = new THREE.Color(0x5a4a35);   // çamurlu kahverengi
const SU_OPAKLIK = 0.88;

// Dikiş yeri olmayan (tekrarlanabilir) uzun çizgili normal haritası: değer gürültüsü, akış yönünde (v) uzatılmış.
function akisDokusu() {
  const N = 128, tuval = document.createElement("canvas");
  tuval.width = tuval.height = N;
  const g = tuval.getContext("2d"), veri = g.createImageData(N, N);
  const karma = (x, y, seed) => {
    let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  // periyotlu değer gürültüsü: px, py hücre sayısı (N'i bölmeli)
  const gurultu = (x, y, px, py, seed) => {
    const fx = (x / N) * px, fy = (y / N) * py;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    let tx = fx - ix, ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const a = karma(ix % px, iy % py, seed), b = karma((ix + 1) % px, iy % py, seed);
    const c = karma(ix % px, (iy + 1) % py, seed), d = karma((ix + 1) % px, (iy + 1) % py, seed);
    return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
  };
  const yukseklikH = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    yukseklikH[y * N + x] = 0.55 * gurultu(x, y, 16, 4, 1) + 0.3 * gurultu(x, y, 32, 8, 2) + 0.15 * gurultu(x, y, 64, 16, 3);
  }
  const al = (x, y) => yukseklikH[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (al(x + 1, y) - al(x - 1, y)) * 3.2, dy = (al(x, y + 1) - al(x, y - 1)) * 3.2;
    const l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
    veri.data[i] = Math.round((-dx / l * 0.5 + 0.5) * 255);
    veri.data[i + 1] = Math.round((-dy / l * 0.5 + 0.5) * 255);
    veri.data[i + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
    veri.data[i + 3] = 255;
  }
  g.putImageData(veri, 0, 0);
  const doku = new THREE.CanvasTexture(tuval);
  doku.wrapS = doku.wrapT = THREE.RepeatWrapping;
  doku.anisotropy = 4;
  return doku;
}

const duzgun = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Su yüzeyinin yamacı kestiği yatay uzaklığı bulur: yamaç profili derinlik * duzgun(k); oran = su derinliği / yatak derinliği.
function yamacOrani(oran) {
  let alt = 0, ust = 1;
  for (let i = 0; i < 7; i++) {
    const k = (alt + ust) / 2;
    if (k * k * (3 - 2 * k) < oran) alt = k; else ust = k;
  }
  return (alt + ust) / 2;
}

export function akintiOlustur({ birikinti, isikGucu = () => 1 }) {
  const a = AKINTI_AYAR;
  const adres = parseFloat(new URLSearchParams(location.search).get("akinti"));
  const sabit = Number.isFinite(adres) ? Math.min(1, Math.max(0, adres)) : null;
  let akis = sabit !== null ? sabit : 0;

  const grup = new THREE.Group();
  grup.visible = false;
  const doku = akisDokusu();
  const malzeme = new THREE.MeshStandardMaterial({
    color: 0xffffff, vertexColors: true, transparent: true, opacity: SU_OPAKLIK,
    roughness: 0.14, metalness: 0, normalMap: doku, normalScale: new THREE.Vector2(0.7, 0.7), depthWrite: false,
  });
  malzeme.onBeforeCompile = (golgelendirici) => {
    // Kenarda ve düz bakışta gökyüzü yansıması (birikinti.js ile aynı fikir: sis rengi, gökyüzü ufkunun rengidir)
    golgelendirici.fragmentShader = golgelendirici.fragmentShader.replace("#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n#ifdef USE_FOG\n{\n  float akCos = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);\n" +
      "  float akFres = 0.08 + 0.92 * pow(1.0 - akCos, 4.0);\n  totalEmissiveRadiance += fogColor * 0.4 * akFres;\n}\n#endif");
  };
  malzeme.customProgramCacheKey = () => "akinti1";

  const yataklar = new Map();   // dereKesitleri nesnesi -> { mesh, kademe, zemin }
  let sayac = 0, sonKademe = -1;

  function seritKur(yatak) {
    const n = yatak.kesitler.length;
    const geo = new THREE.BufferGeometry();
    const konum = new Float32Array(n * 2 * 3), renk = new Float32Array(n * 2 * 4), uv = new Float32Array(n * 2 * 2), normal = new Float32Array(n * 2 * 3);
    for (let i = 0; i < n * 2; i++) { normal[i * 3 + 1] = 1; renk[i * 4] = SU_RENGI.r; renk[i * 4 + 1] = SU_RENGI.g; renk[i * 4 + 2] = SU_RENGI.b; renk[i * 4 + 3] = 0; }
    const indeks = [];
    for (let i = 0; i < n - 1; i++) {
      const l = i * 2, r = i * 2 + 1, ln = (i + 1) * 2, rn = (i + 1) * 2 + 1;
      indeks.push(l, ln, r, r, ln, rn);   // yukarı bakan yüz
    }
    geo.setAttribute("position", new THREE.BufferAttribute(konum, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(renk, 4));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(indeks);
    const mesh = new THREE.Mesh(geo, malzeme);
    mesh.frustumCulled = false;   // sınır küresi her seviye değişiminde yeniden hesaplanmaz; menzil zaten sınırlı
    mesh.renderOrder = 2;
    grup.add(mesh);

    // Taban yüksekliği (yatak ekseni, bir kez). Su yüzeyi için tabanın ALT zarfı alınıp yumuşatılır (yüzey tümseklerden değil, çukurlardan beslenir),
    // derinlik de yumuşatılır; böylece yüzey eğimi pürüzsüz kalır, tümsekli yerde su kendiliğinden çekilir (arazi şeridi örter).
    const ham = new Float32Array(n), alt = new Float32Array(n), derin = new Float32Array(n);
    for (let i = 0; i < n; i++) ham[i] = yukseklik(yatak.kesitler[i].x, yatak.kesitler[i].z);
    const pencere = (dizi, i, r) => { let top = 0, say = 0; for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) { top += dizi[j]; say++; } return top / say; };
    const zarf = new Float32Array(n);
    for (let i = 0; i < n; i++) { let en = Infinity; for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) en = Math.min(en, ham[j]); zarf[i] = en; }
    for (let i = 0; i < n; i++) alt[i] = pencere(zarf, i, 6);
    const dh = Float32Array.from(yatak.kesitler, (k) => k.derinlik);
    for (let i = 0; i < n; i++) derin[i] = pencere(dh, i, 4);
    const kayit = { mesh, kademe: -1, ham, alt, derin, yatak };
    yataklar.set(yatak, kayit);
    return kayit;
  }

  function seritYaz(kayit, seviye) {
    const { mesh, ham, alt, derin, yatak } = kayit, n = yatak.kesitler.length;
    const konum = mesh.geometry.attributes.position.array, renk = mesh.geometry.attributes.color.array, uv = mesh.geometry.attributes.uv.array;
    // Su yüzeyi: yumuşak alt zarf + nominal derinlik, ama eksenin üstünde en az `asgari` kalacak (akıntı kopuk gölcüklere bölünmesin);
    // pencereyle yumuşatılır, sonra ağızdan başa azalmayan hale getirilir (su yokuş çıkmaz).
    const hedefY = kayit.hedefY || (kayit.hedefY = new Float32Array(n)), yumusak = kayit.yumusak || (kayit.yumusak = new Float32Array(n));
    for (let i = 0; i < n; i++) {
      const nominal = seviye * Math.min(a.enCokDerinlik, a.derinlikOrani * derin[i]);
      hedefY[i] = Math.max(alt[i] + nominal, ham[i] + 0.4 * nominal);
    }
    for (let i = 0; i < n; i++) { let top = 0, say = 0; for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) { top += hedefY[j]; say++; } yumusak[i] = top / say; }
    let onceki = -Infinity;
    for (let i = 0; i < n; i++) {
      const k = yatak.kesitler[i];
      let y = yumusak[i] - 0.005;
      if (y < onceki) y = onceki; else onceki = y;
      const dep = Math.max(0, y - ham[i]);   // bu kesitte yatak ekseninin üstündeki gerçek su derinliği
      // su yatağın üst kenarına (derinliğin ~%75'i) varırsa görünmez (baş tarafta sığ yatakta su çayıra taşıp havada kalmasın)
      const gorunur = duzgun(0.02, 0.08, dep) * (1 - duzgun(0.6, 0.85, dep / Math.max(k.derinlik, 0.02)));
      const oran = k.derinlik > 0.01 ? Math.min(0.97, (dep + 0.12) / k.derinlik) : 0;   // +0,12 m: arazi pürüzüne karşı güvenlik payı
      const yamacEn = Math.max(0.82 * k.genislik, 1.9 * k.derinlik);   // iç kıvrımın uzun yamacı (üst sınır): şerit kıyı çizgisinin ötesine taşar
      const yarim = k.tabanYari + yamacEn * yamacOrani(oran) + 0.7;
      const sol = i * 2, sag = i * 2 + 1;
      konum[sol * 3] = k.x + k.nx * yarim; konum[sol * 3 + 1] = y; konum[sol * 3 + 2] = k.z + k.nz * yarim;
      konum[sag * 3] = k.x - k.nx * yarim; konum[sag * 3 + 1] = y; konum[sag * 3 + 2] = k.z - k.nz * yarim;
      renk[sol * 4 + 3] = renk[sag * 4 + 3] = gorunur;
      // doku: yanal metre / 1,6 ve akış boyunca metre / 2,4 (dikişsiz tekrar)
      uv[sol * 2] = yarim / 1.6; uv[sag * 2] = -yarim / 1.6;
      uv[sol * 2 + 1] = uv[sag * 2 + 1] = k.s / 2.4;
    }
    mesh.geometry.attributes.position.needsUpdate = true;
    mesh.geometry.attributes.color.needsUpdate = true;
    mesh.geometry.attributes.uv.needsUpdate = true;
    kayit.kademe = Math.round(seviye * a.kademe);
  }

  function guncelle(konum, gecen) {
    const dt = Math.min(gecen, 0.1);
    if (sabit === null) {
      const bir = birikinti();
      const hedef = duzgun(a.esikBas, a.esikSon, bir);
      if (hedef > akis) akis = Math.min(hedef, akis + dt / a.dolmaSuresi);
      else if (hedef < akis) akis = Math.max(hedef, akis - (dt / a.cekilmeSuresi) * (0.5 + 1.5 * isikGucu()));
    }
    const kademe = Math.round(akis * a.kademe);
    if (kademe <= 0) { grup.visible = false; sonKademe = 0; return; }
    grup.visible = true;
    doku.offset.y += dt * a.akisHizi * (0.4 + 0.6 * akis);   // doku koordinatı artınca desen ağıza (v azalan yön) kayar

    sayac -= dt;
    if (sayac > 0 && kademe === sonKademe) return;
    sayac = 0.5; sonKademe = kademe;
    const yakin = new Set(dereKesitleri(konum.x, konum.z, a.menzil));
    for (const [yatak, kayit] of yataklar) kayit.mesh.visible = yakin.has(yatak);
    const seviye = kademe / a.kademe;
    for (const yatak of yakin) {
      const kayit = yataklar.get(yatak) || seritKur(yatak);
      kayit.mesh.visible = true;
      if (kayit.kademe !== kademe) seritYaz(kayit, seviye);
    }
  }

  // Oyuncunun sudaki payı (0-1): yatak tabanının su altında kalan kısmı (profil ağırlığı >= 1 - suyun derinlik oranı)
  const olcum = { oyuk: 0, agirlik: 0, dis: 0 };
  function suKatsayisi(x, z) {
    if (akis < 0.05) return 0;
    dereDeger(x, z, olcum);
    if (olcum.agirlik <= 0) return 0;
    return akis * duzgun(1 - 0.35 * akis, 1 - 0.25 * akis, olcum.agirlik);
  }

  return { mesh: grup, guncelle, seviye: () => akis, suKatsayisi };
}
