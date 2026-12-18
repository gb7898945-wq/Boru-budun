// kalinti.js — BOZKIR KALINTILARI (aşama 1.4)
// Haritaya seyrek serpilmiş eski izler: terk edilmiş ocak yeri (taş halka, kül, yarı yanmış odun),
// hayvan kafatası (boynuzlu/boynuzsuz) ve yarı gömülü kaburga kemikleri.
// Yerleşim sabit tohumludur: her oyunda aynı yerlerde bulunur. Dış resim/model yok.
// Kullanım: const kalinti = kalintiOlustur(); sahne.add(kalinti.mesh);
//   kalinti.daireler            -> çim engeli ({ x, z, yaricap })
//   kalinti.yakin(konum, menzil) -> yakındaki daireler (döküntü bunların üstüne düşmesin)

import * as THREE from "three";
import { yukseklik, bolgeAgirliklari, yolAgirligi } from "./harita.js";
import { tohumluUretec, gurultu, orgu, tasGeometrisi, cubuk, renk, v3 } from "./dokuntu.js";

const ARAZI_YARI = 150, KARE = 1.875; // harita.js / dunya.js köşe aralığı
const HUCRE = 20;                     // kalıntı ızgarası (m); hücre başına en çok bir kalıntı
const YUKARI = new THREE.Vector3(0, 1, 0);

const kemikRengi = (i, k, acik = 0xe3dac2) => renk(acik).multiplyScalar(0.62 + 0.5 * gurultu(i * 2.3, k * 1.7, 4));

// Yumuşak normalli elipsoit; renk ve çukurlaştırma fonksiyonlarıyla (göz çukuru gibi) biçimlenir.
function elipsoit(o, [cx, cy, cz], [rx, ry, rz], boya, ayrinti = 2, bukme = null) {
  const kaynak = new THREE.IcosahedronGeometry(1, ayrinti).attributes.position;
  const nokta = (i) => {
    const u = v3().fromBufferAttribute(kaynak, i);
    const n = v3(u.x / rx, u.y / ry, u.z / rz).normalize();
    const p = v3(cx + u.x * rx, cy + u.y * ry, cz + u.z * rz);
    if (bukme) p.addScaledVector(n, -bukme(p));
    return { p, n };
  };
  for (let i = 0; i < kaynak.count; i += 3) {
    const d = [nokta(i), nokta(i + 1), nokta(i + 2)];
    o.ucgen(d.map((q) => q.p), d.map((q) => boya(q.p)), d.map((q) => q.n));
  }
}

// Kafatası: kafa kutusu + burun + alt çene; göz çukuru ve burun deliği koyu. İsteğe bağlı kıvrık boynuz.
function kafataciGeometrisi(boynuz) {
  const o = orgu();
  const gozler = [v3(0.3, 0.17, 0.16), v3(0.3, 0.17, -0.16)];
  const burun = [v3(1.0, -0.04, 0.045), v3(1.0, -0.04, -0.045)];
  const koyu = renk(0x120e0a);
  const boya = (p) => {
    const c = kemikRengi(p.x * 4, p.y * 4 + p.z * 3);
    for (const g of gozler) c.lerp(koyu, Math.min(1, Math.max(0, 1.6 - p.distanceTo(g) / 0.11)));
    for (const b of burun) c.lerp(koyu, Math.min(1, Math.max(0, 1.4 - p.distanceTo(b) / 0.05)));
    if (p.y < -0.1) c.multiplyScalar(0.8);
    return c;
  };
  const cukur = (p) => {
    let b = 0;
    for (const g of gozler) b += Math.max(0, 0.15 * (1 - p.distanceTo(g) / 0.2));
    for (const n of burun) b += Math.max(0, 0.06 * (1 - p.distanceTo(n) / 0.08));
    return b;
  };
  elipsoit(o, [0, 0.03, 0], [0.4, 0.3, 0.29], boya, 2, cukur);                    // kafa kutusu
  elipsoit(o, [0.5, -0.02, 0], [0.34, 0.16, 0.115], boya, 2, cukur);             // burun kemiği
  elipsoit(o, [0.88, -0.05, 0], [0.17, 0.115, 0.1], boya, 2, cukur);             // burun ucu
  elipsoit(o, [0.5, -0.22, 0], [0.4, 0.07, 0.1], (p) => boya(p).multiplyScalar(0.9), 1); // alt çene
  if (boynuz) {
    for (const taraf of [1, -1]) {
      const yol = [[0.08, 0.22, 0.17], [-0.08, 0.42, 0.28], [-0.32, 0.5, 0.42], [-0.5, 0.36, 0.52], [-0.46, 0.15, 0.46]]
        .map(([x, y, z]) => v3(x, y, z * taraf));
      cubuk(o, yol, [0.075, 0.062, 0.045, 0.028, 0.012],
        (i, k) => renk(0x9c8d6c).multiplyScalar(0.55 + 0.6 * ((i % 2) * 0.35 + gurultu(i * 3, k, 2) * 0.65)), 6,
        [renk(0x7a6a4c), renk(0x7a6a4c), renk(0x7a6a4c)]);
    }
  }
  return o.bitir();
}

// Kaburga: omurga ve iki yana kavisli kaburgalar; bir kısmı kırık/eksik.
function kaburgaGeometrisi(tohum) {
  const rastgele = tohumluUretec(tohum);
  const o = orgu();
  const omurga = Array.from({ length: 7 }, (_, i) => v3(-0.85 + i * 0.28, 0.04, (rastgele() - 0.5) * 0.06));
  cubuk(o, omurga, omurga.map(() => 0.045), (i, k) => kemikRengi(i, k, 0xd2c8ae), 6);
  for (let i = 0; i < 6; i++) {
    const x = -0.7 + i * 0.28;
    for (const taraf of [1, -1]) {
      if (rastgele() < 0.22) continue; // eksik kaburga
      const boy = 5 - (rastgele() < 0.25 ? 2 : 0); // kırık olanlar kısa
      const yol = Array.from({ length: boy }, (_, t) => {
        const a = (t / 5) * Math.PI * 0.95 + 0.1;
        return v3(x + t * 0.012, 0.05 + 0.5 * Math.sin(a) * (1 - 0.15 * i / 5), taraf * (0.45 * Math.sin((t / 5) * 1.5) + 0.02));
      });
      cubuk(o, yol, yol.map((_, t) => 0.04 - 0.0055 * t), (a, k) => kemikRengi(a + i, k + taraf), 5);
    }
  }
  return o.bitir();
}

// Yarı yanmış, kömürleşmiş odun parçaları (yıldız düzeninde).
function komurGeometrisi() {
  const rastgele = tohumluUretec(404);
  const o = orgu();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + rastgele() * 0.8, boy = 0.35 + rastgele() * 0.3;
    const yol = [0, 0.5, 1].map((t) => v3(Math.cos(a) * boy * t * 0.9, 0.025 + 0.012 * rastgele(), Math.sin(a) * boy * t * 0.9));
    cubuk(o, yol, [0.035, 0.03, 0.022], (n, k) => renk(0x1b1815).multiplyScalar(0.7 + 0.9 * gurultu(n * 2 + i, k, 1)), 5,
      [renk(0x3a3028), renk(0x2a231d), renk(0x1e1914)]);
  }
  return o.bitir();
}

// Kül/kömür lekesi: kenarı düzensiz, merkezi koyu yassı daire (saydamlıkla yumuşar).
function kulGeometrisi() {
  const rastgele = tohumluUretec(505);
  const dilim = 20;
  const yaricap = Array.from({ length: dilim }, () => 0.8 + rastgele() * 0.35);
  const konum = [], boya = [];
  const ekle = (x, z, a, koyu) => { konum.push(x, 0, z); boya.push(koyu, koyu * 0.95, koyu * 0.9, a); };
  for (let k = 0; k < dilim; k++) {
    const a0 = (k / dilim) * Math.PI * 2, a1 = ((k + 1) / dilim) * Math.PI * 2;
    const r0 = yaricap[k], r1 = yaricap[(k + 1) % dilim];
    const p = (a, r, s) => [Math.cos(a) * r * s, Math.sin(a) * r * s];
    ekle(0, 0, 0.92, 0.05);
    ekle(...p(a0, r0, 0.62), 0.8, 0.07); ekle(...p(a1, r1, 0.62), 0.8, 0.07);
    ekle(...p(a0, r0, 0.62), 0.8, 0.07); ekle(...p(a0, r0, 1), 0, 0.13); ekle(...p(a1, r1, 1), 0, 0.13);
    ekle(...p(a0, r0, 0.62), 0.8, 0.07); ekle(...p(a1, r1, 1), 0, 0.13); ekle(...p(a1, r1, 0.62), 0.8, 0.07);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(konum, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(boya, 4));
  return g;
}

export function kalintiOlustur() {
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const grup = new THREE.Group();
  grup.userData.tip = "kalinti";
  const daireler = [];

  // ---- Zemin: çizilen arazi üçgeninin yüksekliği ve normali ----
  const normal = v3();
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

  // ---- Yerleşim listesi ----
  const turler = {
    tasA: { geo: tasGeometrisi({ tohum: 211, ayrinti: 1, yassi: 0.75, koseli: 5, anaRenk: 0x6a665f }), liste: [] },
    tasB: { geo: tasGeometrisi({ tohum: 223, ayrinti: 1, yassi: 0.6, koseli: 7, anaRenk: 0x7d776b }), liste: [] },
    komur: { geo: komurGeometrisi(), liste: [] },
    kafatasi: { geo: kafataciGeometrisi(false), liste: [] },
    koc: { geo: kafataciGeometrisi(true), liste: [] },
    kaburgaA: { geo: kaburgaGeometrisi(7), liste: [] },
    kaburgaB: { geo: kaburgaGeometrisi(19), liste: [] },
  };
  const kul = [];
  const don = new THREE.Quaternion(), egim = new THREE.Quaternion();

  const koy = (tur, x, y, z, yaw, olcek, hizala = true, renkCarpan = 1, yatay = null) => {
    don.setFromAxisAngle(YUKARI, yaw);
    if (hizala) don.premultiply(egim);
    if (yatay) don.multiply(yatay);
    turler[tur].liste.push({ m: new THREE.Matrix4().compose(v3(x, y, z), don.clone(), v3(olcek, olcek, olcek)), c: renkCarpan });
  };

  // Tek bir kalıntıyı (x,z) noktasına kurar. tur: 0..0.4 ocak, ..0.78 kafatası, gerisi kaburga.
  function kur(x, z, tur, yaw, rastgele) {
    const y = zemin(x, z);
    egim.setFromUnitVectors(YUKARI, normal);
    const duz = normal.y > 0.95;

    if (tur < 0.4 && duz) {
      // Eski ocak: taş halka (birkaç taş eksik/kaymış), kül lekesi, yarı yanmış odun.
      const yaricap = 0.5 + rastgele() * 0.12, adet = 8 + Math.floor(rastgele() * 4);
      for (let k = 0; k < adet; k++) {
        if (rastgele() < 0.18) continue;
        const a = (k / adet) * Math.PI * 2 + (rastgele() - 0.5) * 0.35, r = yaricap * (0.9 + rastgele() * 0.3);
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        const olcek = 0.09 + rastgele() * 0.08;
        koy(rastgele() < 0.5 ? "tasA" : "tasB", px, zemin(px, pz) + olcek * 0.0, pz, rastgele() * 6.28, olcek, true, 0.85 + rastgele() * 0.3);
      }
      const kulOlcek = yaricap * (1.0 + rastgele() * 0.15);
      egim.setFromUnitVectors(YUKARI, normal);
      kul.push(new THREE.Matrix4().compose(v3(x, y + 0.015, z), egim.clone().multiply(new THREE.Quaternion().setFromAxisAngle(YUKARI, yaw)), v3(kulOlcek, 1, kulOlcek)));
      koy("komur", x, y, z, yaw, 0.6 + rastgele() * 0.3, true);
      daireler.push({ x, z, yaricap: yaricap + 0.5 });
    } else if (tur < 0.78) {
      // Kafatası: yüzeye yarı gömülü, yan yatmış; bazısı boynuzlu.
      const boynuzlu = rastgele() < 0.5, olcek = 0.28 + rastgele() * 0.14;
      const yatis = new THREE.Quaternion().setFromAxisAngle(v3(1, 0, 0), (rastgele() - 0.5) * 0.9 + (rastgele() < 0.3 ? Math.PI * 0.5 : 0));
      koy(boynuzlu ? "koc" : "kafatasi", x, y + olcek * 0.16, z, yaw, olcek, true, 1, yatis);
      daireler.push({ x, z, yaricap: 0.5 });
    } else {
      const olcek = 0.7 + rastgele() * 0.3;
      koy(rastgele() < 0.5 ? "kaburgaA" : "kaburgaB", x, y - 0.03, z, yaw, olcek, true, 1);
      daireler.push({ x, z, yaricap: 0.75 });
    }
  }

  // Başlangıç noktasına yakın birkaç kalıntı her zaman bulunur (keşfetmek kolay olsun).
  const zorunlu = [[16, 8, 0.1], [-11, 15, 0.5], [9, -17, 0.62], [-17, -9, 0.9], [-26, 18, 0.2], [24, -14, 0.45]];
  zorunlu.forEach(([x, z, tur], k) => kur(x, z, tur, k * 1.7, tohumluUretec(900 + k)));

  for (let j = -7; j < 7; j++) {
    for (let i = -7; i < 7; i++) {
      const rastgele = tohumluUretec(Math.imul(i + 11, 73856093) ^ Math.imul(j + 17, 19349663) ^ 0x51ed);
      const x = (i + 0.2 + rastgele() * 0.6) * HUCRE, z = (j + 0.2 + rastgele() * 0.6) * HUCRE;
      const sans = rastgele(), tur = rastgele(), yaw = rastgele() * Math.PI * 2;
      if (Math.hypot(x, z) < 30 || Math.abs(x) > 138 || Math.abs(z) > 138) continue;
      const b = bolgeAgirliklari(x, z, {});
      const agirlik = 0.35 + 0.7 * b.kuru + 0.5 * b.ciplak + 0.25 * b.cakil + 0.5 * yolAgirligi(x, z);
      if (sans > 0.7 * agirlik) continue;
      kur(x, z, tur, yaw, rastgele);
    }
  }

  // ---- Çizim: tür başına bir InstancedMesh ----
  const renkSabit = new THREE.Color(1, 1, 1), tmp = new THREE.Color();
  for (const [ad, tur] of Object.entries(turler)) {
    if (!tur.liste.length) continue;
    const malzeme = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: ad.startsWith("kaburga") || ad === "komur" ? THREE.FrontSide : THREE.FrontSide });
    const mesh = new THREE.InstancedMesh(tur.geo, malzeme, tur.liste.length);
    tur.liste.forEach((oge, k) => {
      mesh.setMatrixAt(k, oge.m);
      mesh.setColorAt(k, tmp.copy(renkSabit).multiplyScalar(oge.c));
    });
    mesh.receiveShadow = true;
    mesh.castShadow = !dokunmatik;
    grup.add(mesh);
  }
  if (kul.length) {
    const kulMalzeme = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const kulMesh = new THREE.InstancedMesh(kulGeometrisi(), kulMalzeme, kul.length);
    kul.forEach((m, k) => kulMesh.setMatrixAt(k, m));
    grup.add(kulMesh);
  }

  return {
    mesh: grup,
    daireler,
    yakin(konum, menzil) {
      return daireler.filter((d) => Math.abs(d.x - konum.x) < menzil && Math.abs(d.z - konum.z) < menzil);
    },
    sayi: () => daireler.length,
  };
}
