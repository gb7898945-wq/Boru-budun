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

const TOPRAK_RENGI = renk(0x5a4630), YAGLI_KAHVE = renk(0x5e4d34);
const KIRIK_UC = [renk(0xb8a888), renk(0xa99a79), renk(0x9b8c6c)];   // kırık kemik ucu (iç kısım)
const SAGLAM_UC = [renk(0xa89c82), renk(0x9d9178), renk(0x92876e)];  // eklem ucu

// Eskimiş kemik rengi: geniş lekeler + ince benekler + (isteğe bağlı) toprak lekesi.
// Konuma bağlı gürültüyle boyanır; doku dosyası yok, köşe renkleriyle yapılır.
function kemikRengi(p, acik = 0xd9cfb6, sik = 1, toprakli = 0) {
  const c = renk(acik);
  const genis = gurultu(p.x * 6 * sik + 3.1, p.y * 6 * sik + 1.7, p.z * 6 * sik + 9.3);
  const ince = gurultu(p.x * 25 * sik, p.y * 25 * sik + 5, p.z * 25 * sik - 2);
  c.multiplyScalar(0.5 + 0.5 * genis + 0.2 * ince);
  c.lerp(YAGLI_KAHVE, Math.max(0, genis - 0.5) * 1.8);
  if (toprakli) c.lerp(TOPRAK_RENGI, toprakli);
  return c;
}

// Artan x değerli [x, değer] tablosundan doğrusal ara değer.
function profil(x, tablo) {
  if (x <= tablo[0][0]) return tablo[0][1];
  for (let i = 1; i < tablo.length; i++) {
    if (x <= tablo[i][0]) {
      const t = (x - tablo[i - 1][0]) / (tablo[i][0] - tablo[i - 1][0]);
      return tablo[i - 1][1] + (tablo[i][1] - tablo[i - 1][1]) * t;
    }
  }
  return tablo[tablo.length - 1][1];
}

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

// Kemik borusu: eliptik kesitli, yumuşak normalli, uçları kapalı.
//   genis[i] / kalin[i]: i. noktadaki kesitin iki yarıçapı (yassı kemik için farklı verilir)
//   yan: kesitin "geniş" ekseninin yönü (verilmezse boru boyunca kendiliğinden taşınır)
//   bukme(p): yüzeyi içeri çeken miktar (göz çukuru gibi); boya(p): köşe rengi
function kemikBorusu(o, noktalar, genis, kalin, boya, { yuz = 8, yan = null, uc = KIRIK_UC, bukme = null } = {}) {
  const N = noktalar.length;
  let tasinan = null;
  const halkalar = noktalar.map((m, i) => {
    const yon = noktalar[Math.min(i + 1, N - 1)].clone().sub(noktalar[Math.max(i - 1, 0)]).normalize();
    let y1 = (yan || tasinan || v3(0, 1, 0)).clone();
    y1.addScaledVector(yon, -y1.dot(yon));
    if (y1.lengthSq() < 1e-4) { y1 = v3(1, 0, 0); y1.addScaledVector(yon, -y1.dot(yon)); }
    y1.normalize();
    if (!yan) tasinan = y1;
    const u1 = yon.clone().cross(y1).normalize();
    return Array.from({ length: yuz }, (_, k) => {
      const a = (k / yuz) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const n = y1.clone().multiplyScalar(ca / genis[i]).addScaledVector(u1, sa / kalin[i]).normalize();
      const p = m.clone().addScaledVector(y1, genis[i] * ca).addScaledVector(u1, kalin[i] * sa);
      const c = boya(p); // renk, çukur açılmadan önceki yüzeyden alınır (göz çukuru tam koyu olsun)
      if (bukme) p.addScaledVector(n, -bukme(p));
      return { n, p, c };
    });
  });
  const ekle = (a, b, c) => o.ucgen([a.p, b.p, c.p], [a.c, b.c, c.c], [a.n, b.n, c.n]);
  for (let i = 0; i + 1 < N; i++) {
    for (let k = 0; k < yuz; k++) {
      const s = (k + 1) % yuz;
      ekle(halkalar[i][k], halkalar[i][s], halkalar[i + 1][k]);
      ekle(halkalar[i][s], halkalar[i + 1][s], halkalar[i + 1][k]);
    }
  }
  for (const [halka, ters] of [[halkalar[0], true], [halkalar[N - 1], false]]) {
    for (let k = 1; k + 1 < yuz; k++) {
      const u = ters ? [halka[0], halka[k + 1], halka[k]] : [halka[0], halka[k], halka[k + 1]];
      o.ucgen(u.map((q) => q.p), uc);
    }
  }
}

// Kafatası (+x ileri, +y yukarı): kafa kutusu, çıkıntılı göz çukurlu yüz, elmacık kemiği,
// ayrı alt çene, dişler, burun delikleri. İsteğe bağlı kıvrık, halkalı boynuz.
const YUZ_ORTA = [[0.04, 0.07], [0.26, 0.04], [0.5, -0.01], [0.8, -0.04]];
const YUZ_GENIS = [[0.04, 0.16], [0.22, 0.235], [0.4, 0.14], [0.58, 0.095], [0.72, 0.09], [0.8, 0.1]];
const YUZ_YUKSEK = [[0.04, 0.2], [0.24, 0.2], [0.4, 0.15], [0.58, 0.115], [0.8, 0.1]];

function kafataciGeometrisi(boynuz) {
  const o = orgu();
  const rastgele = tohumluUretec(boynuz ? 61 : 37);
  const koyu = renk(0x14100c);
  const gozler = [v3(0.22, 0.05, 0.228), v3(0.22, 0.05, -0.228)];
  const burunlar = [v3(0.82, -0.02, 0.045), v3(0.82, -0.02, -0.045)];
  const yakinlik = (p, liste, yaricap) => Math.max(0, 1 - Math.min(...liste.map((g) => p.distanceTo(g))) / yaricap);

  const boya = (p) => {
    const c = kemikRengi(p, 0xcdc1a2, 1);
    c.lerp(koyu, Math.min(1, yakinlik(p, gozler, 0.12) * 2.4));
    c.lerp(koyu, Math.min(1, yakinlik(p, burunlar, 0.05) * 2));
    return c;
  };
  const oyuk = (p) => {
    let b = 0;
    for (const g of gozler) {
      const d = p.distanceTo(g);
      b += 0.085 * Math.max(0, 1 - d / 0.105) - 0.028 * Math.exp(-(((d - 0.125) / 0.03) ** 2));
    }
    for (const n of burunlar) b += 0.035 * Math.max(0, 1 - p.distanceTo(n) / 0.045);
    return b;
  };

  // kafa kutusu + ense plakası
  elipsoit(o, [-0.05, 0.05, 0], [0.27, 0.23, 0.2], boya, 2);
  elipsoit(o, [-0.27, 0.01, 0], [0.07, 0.16, 0.15], boya, 1);

  // yüz: kafa kutusundan burun ucuna daralan, ucu yuvarlak boru
  const xs = Array.from({ length: 20 }, (_, i) => 0.04 + i * 0.04).concat([0.82, 0.835]);
  const kucul = (x) => (x <= 0.805 ? 1 : x < 0.83 ? 0.72 : 0.38);
  const nok = xs.map((x) => v3(x, profil(x, YUZ_ORTA), 0));
  kemikBorusu(o, nok,
    xs.map((x) => profil(x, YUZ_GENIS) * kucul(x)),
    xs.map((x) => profil(x, YUZ_YUKSEK) * kucul(x)),
    boya, { yuz: 12, yan: v3(0, 0, 1), bukme: oyuk });

  // elmacık kemikleri (göz çukurunun altından kafa kutusuna köprü)
  for (const t of [1, -1]) {
    const yay = new THREE.CatmullRomCurve3([v3(0.24, -0.03, 0.2 * t), v3(0.14, -0.055, 0.26 * t), v3(0.02, -0.04, 0.245 * t), v3(-0.08, 0.0, 0.2 * t)]).getPoints(6);
    kemikBorusu(o, yay, yay.map(() => 0.02), yay.map(() => 0.014), boya, { yuz: 6, yan: v3(0, 1, 0) });
  }

  // alt çene: iki yan gövde + yukarı çıkan dal
  for (const t of [1, -1]) {
    const govde = [[0.72, -0.2, 0.04], [0.56, -0.2, 0.065], [0.38, -0.21, 0.1], [0.2, -0.2, 0.13], [0.04, -0.17, 0.15]];
    kemikBorusu(o, govde.map(([x, y, z]) => v3(x, y, z * t)),
      [0.03, 0.036, 0.044, 0.05, 0.055], [0.016, 0.018, 0.02, 0.02, 0.02],
      (p) => boya(p).multiplyScalar(0.92), { yuz: 8, yan: v3(0, 1, 0) });
    const dal = [v3(0.1, -0.19, 0.15 * t), v3(0.02, -0.11, 0.175 * t), v3(-0.05, -0.04, 0.185 * t)];
    kemikBorusu(o, dal, [0.05, 0.045, 0.04], [0.016, 0.016, 0.016], (p) => boya(p).multiplyScalar(0.92), { yuz: 8, yan: v3(1, 0, 0) });
  }

  // dişler (bazıları dökülmüş)
  const disRengi = (p) => kemikRengi(p, 0xcbbd93, 3);
  for (const t of [1, -1]) {
    for (let k = 0; k < 4; k++) {
      const x = 0.34 + k * 0.075;
      if (rastgele() > 0.2) {
        const y = profil(x, YUZ_ORTA) - profil(x, YUZ_YUKSEK) * 0.82 - 0.012;
        elipsoit(o, [x, y, profil(x, YUZ_GENIS) * 0.62 * t], [0.032, 0.028, 0.02], disRengi, 0);
      }
      if (rastgele() > 0.2) {
        const xa = x - 0.05;
        elipsoit(o, [xa, -0.172, (0.04 + (0.72 - xa) * 0.16) * t], [0.03, 0.026, 0.018], disRengi, 0);
      }
    }
  }

  // boynuz: gövdeden dışa, geriye, sonra aşağı-öne kıvrılır; büyüme halkaları, ucu kırık olabilir
  if (boynuz) {
    for (const t of [1, -1]) {
      const yol = new THREE.CatmullRomCurve3([
        v3(-0.02, 0.2, 0.12 * t), v3(-0.1, 0.3, 0.24 * t), v3(-0.26, 0.34, 0.38 * t), v3(-0.42, 0.25, 0.47 * t),
        v3(-0.47, 0.08, 0.43 * t), v3(-0.38, -0.02, 0.34 * t), v3(-0.25, 0.0, 0.28 * t),
      ]).getPoints(12);
      const r = yol.map((_, i) => 0.05 * (1 - i / 12) + 0.01);
      const halka = (p) => {
        const c = kemikRengi(p, 0xa08f6a, 2.5);
        return c.multiplyScalar(0.78 + 0.28 * Math.sin(p.x * 60 + p.y * 32 + p.z * 44));
      };
      kemikBorusu(o, yol, r, r.map((v) => v * 0.8), halka, { yuz: 6 });
    }
  }
  return o.bitir();
}

// Kaburga kafesi (+x boyunca omurga; dışa-aşağı kıvrılan yassı kaburgalar). Bir kısmı eksik veya kırık.
function kaburgaGeometrisi(tohum) {
  const rastgele = tohumluUretec(tohum);
  const o = orgu();
  const ADET = 8, ARALIK = 0.125, YUKSEKLIK = 0.3, GENISLIK = 0.27, NOKTA = 9;
  const xi = (i) => (i - 3.5) * ARALIK;
  const boy = (i) => 0.62 + 0.38 * Math.sin((Math.PI * (i + 1)) / 9.5);
  const boya = (p) => kemikRengi(p, 0xd4c9ae, 2.2, p.y < 0.08 ? 0.4 : 0);

  // omurga: boncuk gibi omurlar + her birinin üstünde küçük diken
  const omurlar = Array.from({ length: ADET + 2 }, (_, k) => {
    const i = k - 1;
    return v3(xi(i), YUKSEKLIK * boy(i), (rastgele() - 0.5) * 0.02);
  });
  const omurYolu = new THREE.CatmullRomCurve3(omurlar).getPoints((ADET + 2) * 3);
  const omurYaricap = omurYolu.map((_, k) => 0.02 + 0.014 * (0.5 + 0.5 * Math.cos((k / 3) * Math.PI * 2)));
  kemikBorusu(o, omurYolu, omurYaricap, omurYaricap.map((r) => r * 0.9), boya, { yuz: 5 });
  for (const m of omurlar) {
    kemikBorusu(o, [m.clone().add(v3(0, 0.02, 0)), m.clone().add(v3(-0.012, 0.06, 0))], [0.014, 0.007], [0.01, 0.006], boya, { yuz: 5, uc: SAGLAM_UC });
  }

  for (let i = 0; i < ADET; i++) {
    for (const t of [1, -1]) {
      if (rastgele() < 0.14) continue; // eksik kaburga
      const olcek = boy(i) * (0.94 + 0.12 * rastgele());
      const yuk = YUKSEKLIK * olcek, gen = GENISLIK * olcek * (0.92 + 0.16 * rastgele());
      const us = 0.85 + 0.35 * rastgele(), egimX = 0.07 * (0.6 + 0.8 * rastgele());
      let yol = Array.from({ length: NOKTA }, (_, k) => {
        const u = k / (NOKTA - 1), a = Math.pow(u, us) * (Math.PI / 2) * 1.06;
        return v3(xi(i) + egimX * u, yuk * Math.cos(a), t * (0.02 + gen * Math.sin(a) * (1 - 0.2 * u * u * u)));
      });
      // çökme: kaburga omurga ekseni etrafında hafifçe dışa/içe yatar
      const sarkma = (rastgele() - 0.5) * 0.36 * t, pivotY = yol[0].y;
      yol = yol.map((q) => {
        const dy = q.y - pivotY;
        return v3(q.x, pivotY + dy * Math.cos(sarkma) - q.z * Math.sin(sarkma), dy * Math.sin(sarkma) + q.z * Math.cos(sarkma));
      });
      const kirik = rastgele() < 0.28;
      if (kirik) yol = yol.slice(0, Math.max(4, Math.floor(NOKTA * (0.45 + 0.35 * rastgele()))));
      kemikBorusu(o, yol,
        yol.map((_, k) => 0.028 * (1 - 0.4 * (k / (NOKTA - 1))) * (k < 2 ? 1.25 : 1)),
        yol.map((_, k) => 0.012 * (1 - 0.35 * (k / (NOKTA - 1)))),
        boya, { yuz: 5, yan: v3(1, 0, 0), uc: kirik ? KIRIK_UC : SAGLAM_UC });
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
