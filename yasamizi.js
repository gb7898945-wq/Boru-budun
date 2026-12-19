// yasamizi.js — YAŞAM İZLERİ: KÜL VE TEZEK YIĞINLARI (aşama 1.6.7)
// Yerleşimi yasam.js belirler; burada gerçek 3B olarak çizilir. Dış model/resim yok:
// geometri ve renkler koddan üretilir (köşe renkleri), malzeme MeshStandardMaterial.
//   - Kül yığını: düzensiz kenarlı, alçak, yumuşak tümsek; gri kül, yer yer kömür karası, kenarda toprağa karışır.
//   - Tezek yığını: kuruması için üst üste dizilmiş yassı tezek kekleri (içi dolu koni çekirdek + dış halkalar),
//     etrafında birkaç dağınık kek; kekler saman parçacıklı, kuru kahverengi.
// Çizim iki tek parça mesh'tir (kül, tezek): mobil FPS için az çizim çağrısı.
// Kullanım (ana.js): const yasamIzi = yasamIziOlustur(); sahne.add(yasamIzi.mesh);
//   dokuntu.guncelle(..., yasamIzi.yakin(kamera.position, 70)) ile döküntüler yığınların üstüne binmez.

import * as THREE from "three";
import { yukseklik } from "./harita.js";
import { orgu, renk, v3, gurultu, tohumluUretec } from "./dokuntu.js";
import { yasamYerleri } from "./yasam.js";

const ARAZI_YARI = 150, KARE = 1.875; // harita.js / dunya.js köşe aralığı (kalinti.js ile aynı)

const kose = (i, j) => yukseklik(i * KARE - ARAZI_YARI, j * KARE - ARAZI_YARI);

// Çizilen arazi üçgeninin yüksekliği: yığınlar zeminin içine gömülü/havada kalmasın.
function zemin(x, z) {
  const gx = (x + ARAZI_YARI) / KARE, gz = (z + ARAZI_YARI) / KARE;
  const ix = Math.floor(gx), iz = Math.floor(gz), u = gx - ix, v = gz - iz;
  const b = kose(ix, iz + 1), d = kose(ix + 1, iz);
  if (u + v <= 1) {
    const a = kose(ix, iz);
    return a + (d - a) * u + (b - a) * v;
  }
  const c = kose(ix + 1, iz + 1);
  return c + (b - c) * (1 - u) + (d - c) * (1 - v);
}

function duzgun(alt, ust, t) {
  const k = Math.min(1, Math.max(0, (t - alt) / (ust - alt)));
  return k * k * (3 - 2 * k);
}

// ---------------------------------------------------------------- KÜL YIĞINI
const KUL_RENGI = renk(0x9d998f);
const KOMUR_RENGI = renk(0x2a2623);
const KUL_TOPRAK = renk(0x6e5c42); // kenarda çevre zemine karışan renk
const KUL_HALKA = 5, KUL_DILIM = 16;

function kulYigini(o, y) {
  const r = tohumluUretec(y.tohum);
  const tohum = y.tohum % 997;
  const tepe = 0.11 + r() * 0.12;

  // (f: 0 merkez - 1 kenar, a: açı) -> zemine oturmuş nokta
  const nokta = (f, a) => {
    f = Math.min(1, Math.max(0, f));
    const kenar = y.yaricap * (0.78 + 0.34 * gurultu(Math.cos(a) * 1.3 + tohum, Math.sin(a) * 1.3, 0.7));
    const yaricap = kenar * f;
    const px = y.x + Math.cos(a + y.yaw) * yaricap, pz = y.z + Math.sin(a + y.yaw) * yaricap;
    const profil = Math.pow(Math.max(0, 1 - f * f), 1.2);
    const tumsek = (gurultu(px * 4, pz * 4, tohum) - 0.5) * 0.06 * (1 - f);
    // kenar zeminin hafif altında biter: arazi ile üst üste binip titremez
    const h = tepe * profil + tumsek - 0.02 * duzgun(0.8, 1, f);
    return v3(px, zemin(px, pz) + h, pz);
  };

  const boya = (f, p) => {
    const c = KUL_RENGI.clone().multiplyScalar(0.72 + 0.5 * gurultu(p.x * 6, p.z * 6, tohum + 3) + 0.2 * gurultu(p.x * 17, p.z * 17, tohum));
    const kara = Math.max(0, gurultu(p.x * 5 + 9, p.z * 5, tohum + 7) - 0.52) * 2.6 * (1 - 0.5 * f);
    c.lerp(KOMUR_RENGI, Math.min(0.85, kara));
    c.lerp(KUL_TOPRAK, duzgun(0.7, 1, f));
    return c;
  };

  const kose2 = (i, k) => {
    const f = i / KUL_HALKA, a = (k / KUL_DILIM) * Math.PI * 2;
    const p = nokta(f, a);
    let n = v3(0, 1, 0);
    if (i > 0) {
      const pf = nokta(f + 0.05, a).sub(nokta(f - 0.05, a));
      const pa = nokta(f, a + 0.2).sub(nokta(f, a - 0.2));
      n = pa.cross(pf).normalize();
      if (n.y < 0) n.negate();
    }
    return { p, n, c: boya(f, p) };
  };

  const izgara = [];
  for (let i = 0; i <= KUL_HALKA; i++) {
    izgara.push([]);
    for (let k = 0; k < KUL_DILIM; k++) izgara[i].push(kose2(i, k));
  }
  const ekle = (a, b, c) => o.ucgen([a.p, b.p, c.p], [a.c, b.c, c.c], [a.n, b.n, c.n]);
  for (let k = 0; k < KUL_DILIM; k++) {
    const s = (k + 1) % KUL_DILIM;
    ekle(izgara[0][k], izgara[1][s], izgara[1][k]); // merkez yelpazesi
    for (let i = 1; i < KUL_HALKA; i++) {
      ekle(izgara[i][k], izgara[i][s], izgara[i + 1][k]);
      ekle(izgara[i][s], izgara[i + 1][s], izgara[i + 1][k]);
    }
  }
}

// ---------------------------------------------------------------- TEZEK YIĞINI
const KEK_ACIK = renk(0x8d7b56);
const KEK_KOYU = renk(0x5a4a32);
const SAMAN = renk(0xb8a56e);
const CEKIRDEK_RENGI = renk(0x4d3f2a);
const KEK_DILIM = 6;
const KATMAN_YUKSEKLIGI = 0.055;

// Tek bir yassı, kuru tezek keki: üstü hafif kubbeli, kenarı düzensiz, altı kapalı değil (görünmez).
function tezekKeki(o, merkez, yaricap, kalinlik, yaw, egimX, egimZ, rastgele) {
  const donus = new THREE.Quaternion().setFromEuler(new THREE.Euler(egimX, yaw, egimZ, "YXZ"));
  const taban = 0.2 + 0.7 * rastgele();
  const gecici = (x, y, z) => v3(x, y, z).applyQuaternion(donus).add(merkez);
  const alt = [], ust = [], altRenk = [], ustRenk = [];
  for (let k = 0; k < KEK_DILIM; k++) {
    const a = (k / KEK_DILIM) * Math.PI * 2 + (rastgele() - 0.5) * 0.5;
    const rr = yaricap * (0.8 + 0.4 * rastgele());
    alt.push(gecici(Math.cos(a) * rr, 0, Math.sin(a) * rr));
    ust.push(gecici(Math.cos(a) * rr * 0.88, kalinlik * (0.85 + 0.3 * rastgele()), Math.sin(a) * rr * 0.88));
    const c = KEK_KOYU.clone().lerp(KEK_ACIK, taban);
    altRenk.push(c.clone().multiplyScalar(0.72 + 0.1 * rastgele()));
    ustRenk.push(c.clone().multiplyScalar(0.98 + 0.2 * rastgele()).lerp(SAMAN, 0.14 * rastgele()));
  }
  const tepeNokta = gecici(0, kalinlik * 1.15, 0);
  const tepeRenk = KEK_KOYU.clone().lerp(KEK_ACIK, taban).multiplyScalar(1.05);
  for (let k = 0; k < KEK_DILIM; k++) {
    const s = (k + 1) % KEK_DILIM;
    o.ucgen([tepeNokta, ust[s], ust[k]], [tepeRenk, ustRenk[s], ustRenk[k]]);
    o.ucgen([alt[k], ust[k], alt[s]], [altRenk[k], ustRenk[k], altRenk[s]]);
    o.ucgen([alt[s], ust[k], ust[s]], [altRenk[s], ustRenk[k], ustRenk[s]]);
  }
}

// Yığının içi dolu koni çekirdeği: dış halkadaki kekler havada kalmasın.
function tezekCekirdegi(o, y, govdeYuksekligi) {
  const SEVIYE = 4, DILIM = 8;
  const halkalar = [];
  for (let i = 0; i <= SEVIYE; i++) {
    const t = i / SEVIYE;
    const yaricap = y.yaricap * 0.9 * (1 - 0.82 * t);
    const halka = [];
    for (let k = 0; k < DILIM; k++) {
      const a = (k / DILIM) * Math.PI * 2 + y.yaw;
      const px = y.x + Math.cos(a) * yaricap, pz = y.z + Math.sin(a) * yaricap;
      halka.push(v3(px, zemin(px, pz) + govdeYuksekligi * t - (i === 0 ? 0.03 : 0), pz));
    }
    halkalar.push(halka);
  }
  const c = CEKIRDEK_RENGI;
  for (let i = 0; i < SEVIYE; i++) {
    for (let k = 0; k < DILIM; k++) {
      const s = (k + 1) % DILIM;
      o.ucgen([halkalar[i][k], halkalar[i + 1][k], halkalar[i][s]], [c, c, c]);
      o.ucgen([halkalar[i][s], halkalar[i + 1][k], halkalar[i + 1][s]], [c, c, c]);
    }
  }
  const ustMerkez = v3(y.x, zemin(y.x, y.z) + govdeYuksekligi * 1.02, y.z);
  for (let k = 0; k < DILIM; k++) {
    const s = (k + 1) % DILIM;
    o.ucgen([ustMerkez, halkalar[SEVIYE][s], halkalar[SEVIYE][k]], [c, c, c]);
  }
}

function tezekYigini(o, y) {
  const r = tohumluUretec(y.tohum);
  const katman = 5 + Math.floor(r() * 3);
  const toplamYukseklik = katman * KATMAN_YUKSEKLIGI;
  tezekCekirdegi(o, y, toplamYukseklik);

  // Dış halkalar: her katman bir öncekinden biraz içeride, kekler çekirdeğin yamacına yaslanır.
  for (let l = 0; l < katman; l++) {
    const t = (l + 0.5) / katman;
    const halkaYaricapi = y.yaricap * 0.9 * (1 - 0.82 * t) + 0.05;
    const adet = Math.max(3, Math.round((2 * Math.PI * halkaYaricapi) / 0.2));
    for (let k = 0; k < adet; k++) {
      const a = (k / adet) * Math.PI * 2 + r() * 0.5 + l * 0.6;
      const rr = halkaYaricapi * (0.9 + 0.2 * r());
      const px = y.x + Math.cos(a) * rr, pz = y.z + Math.sin(a) * rr;
      const kekYaricap = 0.085 + 0.035 * r();
      const kalinlik = 0.035 + 0.02 * r();
      const merkez = v3(px, zemin(px, pz) + l * KATMAN_YUKSEKLIGI + 0.01, pz);
      // dışa doğru hafif yatık (yamaca yaslanmış)
      const dis = 0.25 * (1 - t);
      tezekKeki(o, merkez, kekYaricap, kalinlik, r() * Math.PI * 2,
        Math.sin(a) * dis + (r() - 0.5) * 0.15, -Math.cos(a) * dis + (r() - 0.5) * 0.15, r);
    }
  }
  // Tepede tek kek.
  const tepeMerkez = v3(y.x, zemin(y.x, y.z) + toplamYukseklik + 0.005, y.z);
  tezekKeki(o, tepeMerkez, 0.1, 0.045, r() * Math.PI * 2, 0, 0, r);

  // Etrafa dağılmış yatık kekler.
  const dagilan = 4 + Math.floor(r() * 4);
  for (let k = 0; k < dagilan; k++) {
    const a = r() * Math.PI * 2, rr = y.yaricap * (1.3 + 0.9 * r());
    const px = y.x + Math.cos(a) * rr, pz = y.z + Math.sin(a) * rr;
    tezekKeki(o, v3(px, zemin(px, pz) + 0.004, pz), 0.08 + 0.03 * r(), 0.03 + 0.015 * r(),
      r() * Math.PI * 2, (r() - 0.5) * 0.2, (r() - 0.5) * 0.2, r);
  }
}

// ---------------------------------------------------------------- DIŞA AÇIK
export function yasamIziOlustur() {
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const grup = new THREE.Group();
  grup.userData.tip = "yasamizi";

  const yerler = yasamYerleri();
  const daireler = [...yerler.kul, ...yerler.tezek].map((y) => ({ x: y.x, z: y.z, yaricap: y.daireYaricapi }));

  const kulOrgusu = orgu(), tezekOrgusu = orgu();
  for (const y of yerler.kul) kulYigini(kulOrgusu, y);
  for (const y of yerler.tezek) tezekYigini(tezekOrgusu, y);

  const kulMalzeme = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const tezekMalzeme = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });

  if (yerler.kul.length) {
    const kul = new THREE.Mesh(kulOrgusu.bitir(), kulMalzeme);
    kul.receiveShadow = true;
    kul.castShadow = !dokunmatik;
    grup.add(kul);
  }
  if (yerler.tezek.length) {
    const tezek = new THREE.Mesh(tezekOrgusu.bitir(), tezekMalzeme);
    tezek.receiveShadow = true;
    tezek.castShadow = !dokunmatik;
    grup.add(tezek);
  }

  return {
    mesh: grup,
    daireler,
    yakin(konum, menzil) {
      return daireler.filter((d) => Math.abs(d.x - konum.x) < menzil && Math.abs(d.z - konum.z) < menzil);
    },
  };
}
