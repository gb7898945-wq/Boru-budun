// kul.js — KÜL YIĞINLARI (aşama 1.6.7)
// Obadan atılmış ocak külü: toz gibi ince, kabuk bağlamış kırıntılı, içinde kömür parçaları ve yanık dallar olan alçak yığın.
//   - Yığın gövdesi dokulu bir tümsektir (ince kül tanesi dokusu + tümsek haritası); aşındıkça (morph) yassılır.
//   - Üstünde ve çevresinde tek tek kül kırıntıları (yassı, düzensiz parçalar) ve kömür parçaları durur.
// DAVRANIŞ:
//   - Ayakla geçerken kırıntılar fırlar, ayağın etrafında kül bulutu kalkar; yığın yavaş yavaş yassılır ve etrafa yayılır.
//   - Güçlü rüzgâr hamlesinde kırıntılar kalkar, rüzgâr yönünde savrulur, uzağa düşenler toprağa karışıp kaybolur;
//     hamle sırasında yığından ince kül dumanı tüter. Yığın zamanla biraz erir.
// Kullanım (yasamizi.js): const kul = kulSistemiOlustur({ yerler, bulut, dokunmatik }); kul.guncelle(oyuncu, gecen, simdi)

import * as THREE from "three";
import { zemin, duzgun, ruzgarDurumu, parcaHavuzu, kesekGeometrisi, tilGurultu } from "./yasamortak.js";
import { gurultu, renk, tohumluUretec, cubuk, orgu, v3 } from "./dokuntu.js";

const HALKA = 7, DILIM = 28;
const MAKS_EROZYON = 0.88;      // yığın en çok bu kadar yassılır
const UCUS_MENZIL = 9;          // yığından bu kadar uzağa düşen kırıntı toprağa karışıp kaybolur (m)
const KUL_BULUT_RENGI = renk(0xaaa69c);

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
export function kulSistemiOlustur({ yerler, bulut, dokunmatik }) {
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
      n: 0, ilk: 0, komurIlk: 0, komurN: 0, evde: 0, evde0: 1, kaybolan: 0, tozKaybi: 0, erozyon: 0, gosterilen: 0,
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

  // ---- fizik ortamı ----
  let simdiT = 0;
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
      const k = Math.min(1, 1.6 * dt);
      V[ix] += (ruz.vx * 0.9 - V[ix]) * k;
      V[ix + 2] += (ruz.vz * 0.9 - V[ix + 2]) * k;
      const kaldir = ruz.guc > 0.65 ? (ruz.guc - 0.65) * 2.4 * (0.5 + 0.5 * Math.sin(simdiT * 3.1 + i)) : 0;
      V[ix + 1] += ((-0.55 + kaldir) - V[ix + 1]) * Math.min(1, 2.8 * dt);
    },
    yuzey: yuzeyYuksekligi,
    yerlesti(i) {
      const h = yiginlar[kirinti.etiket[i]];
      if (Math.hypot(kirinti.P[i * 3] - h.x, kirinti.P[i * 3 + 2] - h.z) > UCUS_MENZIL) kirinti.sil(i); // uzağa düştü: toprağa karıştı
    },
  };
  const komurOrtami = {
    hiz(i, dt, V) { V[i * 3 + 1] -= 9.8 * dt; },
    yuzey: yuzeyYuksekligi,
  };

  // ---- yardımcılar ----
  function erozyonGuncelle(h) {
    const e = Math.min(MAKS_EROZYON, 0.8 * (h.kaybolan / h.evde0) + h.tozKaybi);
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

  // ---- her kare ----
  return {
    mesh: grup,
    guncelle(oyuncu, gecen, simdi) {
      simdiT = simdi;
      for (const h of yiginlar) {
        const dx = oyuncu.x - h.x, dz = oyuncu.z - h.z, d2 = dx * dx + dz * dz;
        if (d2 > 90 * 90) continue; // uzaktaki yığınlar donuk kalır
        let degisti = false;

        // Rüzgâr: güçlü hamlede kırıntılar kalkar, yığından ince kül tüter.
        ruzgarDurumu(h.x, h.z, simdi, ruz);
        if (ruz.guc > 0.8 && h.erozyon < MAKS_EROZYON) {
          const siddet = (ruz.guc - 0.8) / 0.2;
          let adet = Math.floor(siddet * 0.035 * h.n * gecen + rastgele());
          for (let deneme = 0; adet > 0 && deneme < adet * 4; deneme++) {
            const i = h.ilk + Math.floor(rastgele() * h.n);
            const d = kirinti.durum[i];
            if (d !== 1 && d !== 3) continue;
            ucur(kirinti, h, i, ruz.vx * 0.5, 0.8 + rastgele() * 1.6, ruz.vz * 0.5, 16);
            adet--; degisti = true;
          }
        }
        if (ruz.guc > 0.6 && h.erozyon < MAKS_EROZYON) {
          const adet = Math.floor((ruz.guc - 0.6) / 0.4 * 9 * h.yaricap * gecen + rastgele());
          for (let k = 0; k < adet; k++) {
            const a = rastgele() * Math.PI * 2, d = rastgele() * h.yaricap * 0.9;
            const x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
            kulBulutu(x, yuzeyYuksekligi(x, z) + 0.04, z, ruz.vx * 0.3, 0.3 + rastgele() * 0.4, ruz.vz * 0.3, 0.22 + 0.2 * rastgele(), 0.1 + 0.1 * rastgele(), 1.6 + 1.4 * rastgele());
          }
          h.tozKaybi += adet * 0.0006; degisti = degisti || adet > 0;
        }

        // Oyuncu: yığının içinden yürürse kırıntılar fırlar, ayak çevresinde kül kalkar.
        const mesafe = Math.sqrt(d2), erisim = h.yaricap + 0.65;
        if (oyuncu.hiz > 0.6 && mesafe < erisim) {
          const temas = Math.max(0, 1 - mesafe / erisim) * (1 - 0.75 * h.erozyon);
          const yx = oyuncu.hiz > 0 ? oyuncu.vx / oyuncu.hiz : 0, yz = oyuncu.hiz > 0 ? oyuncu.vz / oyuncu.hiz : 0;
          const bulutSayisi = Math.floor(oyuncu.hiz * gecen * 6 * temas + rastgele());
          for (let k = 0; k < bulutSayisi; k++) {
            const x = oyuncu.x + (rastgele() - 0.5) * 0.4, z = oyuncu.z + (rastgele() - 0.5) * 0.4;
            kulBulutu(x, yuzeyYuksekligi(x, z) + 0.05, z, oyuncu.vx * 0.25 + (rastgele() - 0.5) * 0.6, 0.5 + rastgele() * 0.9, oyuncu.vz * 0.25 + (rastgele() - 0.5) * 0.6, 0.3 + 0.3 * rastgele(), 0.2 + 0.16 * rastgele(), 1.4 + 1.4 * rastgele());
          }
          if (bulutSayisi > 0) { h.tozKaybi += bulutSayisi * 0.0012; degisti = true; }

          const menzil = 0.5, erisimKare = menzil * menzil;
          for (let k = 0; k < h.n; k++) {
            const i = h.ilk + k, d = kirinti.durum[i];
            if (d !== 1 && d !== 3) continue;
            const fx = kirinti.P[i * 3] - oyuncu.x, fz = kirinti.P[i * 3 + 2] - oyuncu.z, uz2 = fx * fx + fz * fz;
            if (uz2 > erisimKare || rastgele() > Math.min(1, oyuncu.hiz * gecen * 7)) continue;
            const uz = Math.sqrt(uz2) || 1;
            const hiz = Math.min(4.5, 0.5 + 0.4 * oyuncu.hiz);
            ucur(kirinti, h, i, (fx / uz * 0.6 + yx * 0.6) * hiz, 0.7 + rastgele() * 0.8 + 0.2 * oyuncu.hiz, (fz / uz * 0.6 + yz * 0.6) * hiz, 14);
            degisti = true;
          }
          // Kömür parçaları ağır: ayakla tekmelenir ama savrulmaz.
          for (let k = 0; k < h.komurN; k++) {
            const i = h.komurIlk + k, d = komur.durum[i];
            if (d !== 1 && d !== 3) continue;
            const fx = komur.P[i * 3] - oyuncu.x, fz = komur.P[i * 3 + 2] - oyuncu.z, uz2 = fx * fx + fz * fz;
            if (uz2 > 0.16) continue;
            const uz = Math.sqrt(uz2) || 1, hiz = Math.min(5, 0.7 + 0.45 * oyuncu.hiz);
            ucur(komur, h, i, (fx / uz * 0.6 + yx * 0.6) * hiz, 0.9 + rastgele() * 0.8, (fz / uz * 0.6 + yz * 0.6) * hiz, 10);
          }
        }
        if (degisti) erozyonGuncelle(h);
      }
      kirinti.guncelle(gecen, kirintiOrtami);
      komur.guncelle(gecen, komurOrtami);
    },
  };
}
