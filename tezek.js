// tezek.js — KURUTULAN TEZEK YIĞINLARI (aşama 1.6.7)
// Bozkırda yakacak olarak kurutulan hayvan tezeği: yassı keklerden örülmüş, içi dolu koni biçimli yığın.
//   - Her kek ayrı bir nesnedir (InstancedMesh): lifli saman parçacıklı, çatlaklı doku + tümsek haritası, düzensiz kenar.
//   - Çekirdek koni yığının içini doldurur; kekler dış yüzeyde halka halka sıralıdır.
// DAVRANIŞ:
//   - Yürürken/koşarken yığına çarpınca kekler tekmelenip düşer; alttaki kek gidince üstündekiler dökülür.
//   - Düşen kek hızlı çarparsa kırılır: parçalara ve ufak kırıntılara ayrılır, kahverengi toz kalkar.
//   - Yerdeki kekler ve parçalar kuru ve gevrek: koşarken üstüne basılırsa kırılır/ezilir.
//   - Yerde kalan parçalar kalır (en eski parçalar havuz dolunca silinir).
//   - Kekler ağırdır: tekme hafif iter, kısa sıçratır, keki hemen durdurur (sürtünme yüksek, sekme sönük, dönüş yavaş).
//   - Yığının içindeki çekirdek koni, kekler gittikçe alçalıp küçülür ve kekler bitince tamamen kaybolur (çıplak tepecik kalmaz).
// YAĞMUR (1.8.3.3b.4): ıslak tezek yumuşar, ağırlaşır ve birbirine yapışır.
//   - Yığındaki kekler artık yürüyüşle tekmelenmez: ıslaklık arttıkça gereken hız yükselir (tam ıslakken yürüme 5 m/sn yetmez,
//     koşma 11 m/sn yeter); yerdeki gevşek kekler için eşik daha düşüktür. Tekme daha kısa iter.
//   - Islak kek gevrek değildir: çarpınca/tekmelenince çok daha az kırılır, yerdeki parçalar basılınca ezilmez; toz kalkmaz.
//   - Yağmur kekleri yavaş yavaş çökertir (sağanakta ~15 dk'da tam): kekler yayılır (%25), incelir (%45), katmanlar sıkışır
//     (yığın %30 alçalır; çekirdek koni de). Yağmur dinince çökme geri gelmez.
// Kullanım (yasamizi.js): const tezek = tezekSistemiOlustur({ yerler, bulut, dokunmatik, islak, yagmur }); tezek.guncelle(oyuncu, gecen, simdi)
//   islak, yagmur: () => 0-1 veren işlevler (islak.seviye, hava.yagmur); verilmezse yağmur etkisi yok.

import * as THREE from "three";
import { zemin, duzgun, parcaHavuzu, kesekGeometrisi, tilGurultu } from "./yasamortak.js";
import { renk, tohumluUretec } from "./dokuntu.js";

const KATMAN_YUKSEKLIGI = 0.055;
const TOZ_RENGI = renk(0x6f5b3c);
// Yağmur (1.8.3.3b.4)
const ERIME = { sure: 900, yatay: 0.25, kalinlik: 0.45, katman: 0.3 }; // sağanakta tam çökme süresi (sn), yayılma, incelme, katman sıkışması
const ERIME_MENZIL = 120;      // yalnız oyuncuya bu kadar yakın yığınlara çökme uygulanır (uzaktakiler yaklaşınca yetişir)
const YAPISMA_YIGIN = 7.4;     // tam ıslakken yığındaki keki tekmelemek için gereken hız eklentisi (kuruda 0,6 m/sn)
const YAPISMA_YER = 3.4;       // aynısı yerdeki gevşek kekler için

// ---------------------------------------------------------------- DOKU
function tezekDokusu() {
  const n = 256;
  const tuval = document.createElement("canvas");
  tuval.width = tuval.height = n;
  const ctx = tuval.getContext("2d");
  const goruntu = ctx.createImageData(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = 0.55 * tilGurultu(x / n * 6, y / n * 6, 6) + 0.3 * tilGurultu(x / n * 24, y / n * 24, 24) + 0.15 * tilGurultu(x / n * 80, y / n * 80, 80);
      const i = (y * n + x) * 4;
      goruntu.data[i] = 118 + 60 * v; goruntu.data[i + 1] = 98 + 52 * v; goruntu.data[i + 2] = 66 + 40 * v; goruntu.data[i + 3] = 255;
    }
  }
  ctx.putImageData(goruntu, 0, 0);
  const r = tohumluUretec(8128);
  // saman lifleri: açık sarı ve koyu kahve
  for (let i = 0; i < 1100; i++) {
    const x = r() * n, y = r() * n, boy = 5 + r() * 18, a = r() * Math.PI * 2;
    ctx.strokeStyle = r() < 0.55 ? `rgba(196,176,114,${0.35 + r() * 0.3})` : `rgba(58,44,28,${0.3 + r() * 0.3})`;
    ctx.lineWidth = 0.7 + r() * 0.9;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * boy, y + Math.sin(a) * boy); ctx.stroke();
  }
  // gözenekler
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = `rgba(30,22,14,${0.3 + r() * 0.3})`;
    ctx.beginPath(); ctx.arc(r() * n, r() * n, 0.8 + r() * 1.3, 0, Math.PI * 2); ctx.fill();
  }
  // kuruma çatlakları
  for (let c = 0; c < 7; c++) {
    let x = r() * n, y = r() * n, a = r() * Math.PI * 2;
    ctx.strokeStyle = "rgba(26,19,11,0.75)"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let k = 0; k < 14; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * (6 + r() * 4); y += Math.sin(a) * (6 + r() * 4); ctx.lineTo(x, y); }
    ctx.stroke();
  }
  const doku = new THREE.CanvasTexture(tuval);
  doku.wrapS = doku.wrapT = THREE.RepeatWrapping;
  doku.colorSpace = THREE.SRGBColorSpace;
  doku.anisotropy = 4;
  return doku;
}

// ---------------------------------------------------------------- KEK GEOMETRİSİ
// Birim yarıçaplı, y -0.5..0.5 arası yassı, kenarı düzensiz, üstü hafif kubbeli kek.
function kekGeometrisi() {
  const SEG = 8, r = tohumluUretec(4242);
  const aci = [], yar = [], yuk = [], ton = [];
  for (let k = 0; k < SEG; k++) { aci.push((r() - 0.5) * 0.35); yar.push(0.9 + 0.2 * r()); yuk.push(0.38 + 0.14 * r()); ton.push(0.9 + 0.2 * r()); }
  const konum = [], normal = [], boya = [], uv = [];
  const norm = (x, y, z) => { const b = Math.hypot(x, y, z); return [x / b, y / b, z / b]; };
  const koy = (p, n, c, u) => { konum.push(...p); normal.push(...n); boya.push(c, c, c); uv.push(...u); };
  const aciDeger = (k) => ((k % SEG) / SEG) * Math.PI * 2 + aci[k % SEG];
  const alt = (k) => { const a = aciDeger(k), kk = k % SEG; return { p: [Math.cos(a) * yar[kk], -0.5, Math.sin(a) * yar[kk]], n: norm(Math.cos(a), -0.1, Math.sin(a)), u: [k / SEG * 2.4, 0.0], c: 0.62 * ton[kk] }; };
  const ust = (k) => { const a = aciDeger(k), kk = k % SEG; return { p: [Math.cos(a) * yar[kk] * 0.84, yuk[kk], Math.sin(a) * yar[kk] * 0.84], n: norm(Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6), u: [k / SEG * 2.4, 0.3], c: 0.95 * ton[kk] }; };
  const ustYuz = (k) => { const a = aciDeger(k), kk = k % SEG; return { p: [Math.cos(a) * yar[kk] * 0.84, yuk[kk], Math.sin(a) * yar[kk] * 0.84], n: norm(Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25), u: [0.5 + Math.cos(a) * 0.42, 0.5 + Math.sin(a) * 0.42], c: 1.0 * ton[kk] }; };
  const tri = (a, b, c) => { for (const v of [a, b, c]) koy(v.p, v.n, v.c, v.u); };
  const tepe = { p: [0, 0.62, 0], n: [0, 1, 0], u: [0.5, 0.5], c: 1.05 };
  for (let k = 0; k < SEG; k++) {
    tri(alt(k), ust(k), alt(k + 1));
    tri(alt(k + 1), ust(k), ust(k + 1));
    tri(tepe, ustYuz(k + 1), ustYuz(k));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(konum, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(boya, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// Yığının içini dolduran koni çekirdek (kekler bunun yamacına yaslanır).
// Çekirdek yığının kalan keklerine göre alçalır ve daralır: olcek 1 tam yığın, 0 hiç (gizli).
const CEKIRDEK_SEVIYE = 4, CEKIRDEK_DILIM = 8;
function cekirdekKur(y, malzeme, golge) {
  const S = CEKIRDEK_SEVIYE, D = CEKIRDEK_DILIM, tepeSira = (S + 1) * D;
  const konum = new Float32Array((tepeSira + 1) * 3);
  const indeks = [];
  for (let i = 0; i < S; i++) {
    for (let k = 0; k < D; k++) {
      const s = (k + 1) % D, a = i * D + k, b = (i + 1) * D + k, c = i * D + s, d = (i + 1) * D + s;
      indeks.push(a, b, c, c, b, d);
    }
  }
  for (let k = 0; k < D; k++) indeks.push(tepeSira, S * D + ((k + 1) % D), S * D + k);
  const geo = new THREE.BufferGeometry();
  const konumN = new THREE.BufferAttribute(konum, 3);
  konumN.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", konumN);
  geo.setIndex(indeks);
  const mesh = new THREE.Mesh(geo, malzeme);
  mesh.receiveShadow = true;
  mesh.castShadow = golge;
  mesh.frustumCulled = false;

  function kur(olcek) {
    const xz = 0.5 + 0.5 * olcek;
    for (let i = 0; i <= S; i++) {
      const t = i / S, yaricap = y.yaricap * 0.9 * (1 - 0.82 * t) * xz;
      for (let k = 0; k < D; k++) {
        const a = (k / D) * Math.PI * 2 + y.yaw;
        const px = y.x + Math.cos(a) * yaricap, pz = y.z + Math.sin(a) * yaricap;
        const v = (i * D + k) * 3;
        konum[v] = px; konum[v + 1] = zemin(px, pz) + y.govdeH * t * olcek - (i === 0 ? 0.03 : 0); konum[v + 2] = pz;
      }
    }
    const v = tepeSira * 3;
    konum[v] = y.x; konum[v + 1] = zemin(y.x, y.z) + y.govdeH * 1.02 * olcek; konum[v + 2] = y.z;
    konumN.needsUpdate = true;
    geo.computeVertexNormals();
    mesh.visible = olcek > 0.04;
  }
  kur(1);
  return { mesh, kur };
}

// ---------------------------------------------------------------- SİSTEM
export function tezekSistemiOlustur({ yerler, bulut, dokunmatik, islak = () => 0, yagmur = () => 0 }) {
  const grup = new THREE.Group();
  grup.userData.tip = "tezek";
  const rastgele = Math.random;
  const doku = tezekDokusu();
  const malzeme = new THREE.MeshStandardMaterial({ map: doku, bumpMap: doku, bumpScale: 1.6, vertexColors: true, roughness: 1, metalness: 0 });

  // ---- yığın yerleşimi (kekler hesaplanır) ----
  const yiginlar = yerler.map((y, idx) => ({ ...y, idx, kekler: [], katman: 0, govdeH: 0, govdeH0: 0, erime: 0, govdeErime: 0, ilkKalan: 0, kalan: 0, kirli: false, cekOlcek: 1, cekHedef: 1, cekirdek: null }));
  let isl = 0, yag = 0; // ıslaklık ve yağmur şiddeti (0-1), her karede okunur
  const tozSoluk = () => 1 - 0.85 * isl; // ıslak tezek toz kaldırmaz
  const liste = [];
  for (const y of yiginlar) {
    const r = tohumluUretec(y.tohum);
    y.katman = 5 + Math.floor(r() * 3);
    y.govdeH = y.katman * KATMAN_YUKSEKLIGI;
    y.govdeH0 = y.govdeH; // çökme (erime) bunun üzerinden hesaplanır
    for (let l = 0; l < y.katman; l++) {
      const t = (l + 0.5) / y.katman;
      const halkaYaricapi = y.yaricap * 0.9 * (1 - 0.82 * t) + 0.05;
      const adet = Math.max(3, Math.round((2 * Math.PI * halkaYaricapi) / 0.2));
      for (let k = 0; k < adet; k++) {
        const a = (k / adet) * Math.PI * 2 + r() * 0.5 + l * 0.6, rr = halkaYaricapi * (0.9 + 0.2 * r());
        const px = y.x + Math.cos(a) * rr, pz = y.z + Math.sin(a) * rr;
        const rad = 0.085 + 0.035 * r(), kal = 0.035 + 0.02 * r(), dis = 0.25 * (1 - t);
        liste.push({ yigin: y.idx, katman: l, x: px, y: zemin(px, pz) + l * KATMAN_YUKSEKLIGI + 0.01 + kal * 0.5, z: pz, yaw: r() * Math.PI * 2,
          tx: Math.sin(a) * dis + (r() - 0.5) * 0.15, tz: -Math.cos(a) * dis + (r() - 0.5) * 0.15, rad, kal, d: 1, ton: 0.75 + 0.4 * r() });
      }
    }
    // Tepede tek kek.
    liste.push({ yigin: y.idx, katman: y.katman, x: y.x, y: zemin(y.x, y.z) + y.govdeH + 0.005 + 0.0225, z: y.z, yaw: r() * Math.PI * 2, tx: 0, tz: 0, rad: 0.1, kal: 0.045, d: 1, ton: 0.8 + 0.3 * r() });
    // Etrafa dağılmış yatık kekler.
    const dagilan = 4 + Math.floor(r() * 4);
    for (let k = 0; k < dagilan; k++) {
      const a = r() * Math.PI * 2, rr = y.yaricap * (1.3 + 0.9 * r());
      const px = y.x + Math.cos(a) * rr, pz = y.z + Math.sin(a) * rr, kal = 0.03 + 0.015 * r();
      liste.push({ yigin: y.idx, katman: -1, x: px, y: zemin(px, pz) + 0.004 + kal * 0.5, z: pz, yaw: r() * Math.PI * 2,
        tx: (r() - 0.5) * 0.2, tz: (r() - 0.5) * 0.2, rad: 0.08 + 0.03 * r(), kal, d: 3, ton: 0.75 + 0.4 * r() });
    }
  }

  // ---- çekirdek (her yığına bir koni; kekler gidince alçalır) ----
  const cekirdekMalzeme = new THREE.MeshStandardMaterial({ color: renk(0x4d3f2a), roughness: 1, metalness: 0 });
  for (const y of yiginlar) {
    y.cekirdek = cekirdekKur(y, cekirdekMalzeme, !dokunmatik);
    grup.add(y.cekirdek.mesh);
  }

  // ---- havuzlar ----
  const kek = parcaHavuzu({ geometri: kekGeometrisi(), malzeme, kapasite: Math.max(1, liste.length), golge: !dokunmatik });
  const parca = parcaHavuzu({
    geometri: kesekGeometrisi({ tohum: 313, yassi: 0.55, acik: renk(0xa08c62), koyu: renk(0x5a4a32), titrek: 0.3 }),
    malzeme, kapasite: dokunmatik ? 240 : 420, golge: false,
  });
  grup.add(kek.mesh, parca.mesh);

  const q = new THREE.Quaternion(), euler = new THREE.Euler(), renkGecici = new THREE.Color();
  const uygErime = new Float32Array(liste.length); // her kekte uygulanmış çökme (0-1)
  liste.forEach((c, i) => {
    c.taban = c.y - Math.max(0, c.katman) * KATMAN_YUKSEKLIGI - c.kal * 0.5; // zemin + küçük pay (çökmede katman ve kalınlık buna eklenir)
    q.setFromEuler(euler.set(c.tx, c.yaw, c.tz, "YXZ"));
    kek.koy(i, c.x, c.y, c.z, q, c.rad, c.kal, c.rad, renkGecici.setRGB(c.ton, c.ton * 0.96, c.ton * 0.9), c.d);
    kek.etiket[i] = c.yigin;
    yiginlar[c.yigin].kekler.push(i);
    if (c.katman >= 0) yiginlar[c.yigin].ilkKalan++;
  });
  for (const y of yiginlar) y.kalan = y.ilkKalan;

  // ---- destek ilişkisi: bir kek giderse üstündekiler desteksiz kalır ----
  const destek = liste.map(() => []);
  const destekSayisi = new Uint8Array(liste.length);
  for (const y of yiginlar) {
    for (const c of y.kekler) {
      const kc = liste[c];
      if (kc.katman < 0) continue;
      for (const d of y.kekler) {
        const kd = liste[d];
        if (kd.katman !== kc.katman + 1) continue;
        if (Math.hypot(kc.x - kd.x, kc.z - kd.z) < (kd.katman === y.katman ? 0.32 : 0.26)) { destek[c].push(d); destekSayisi[d]++; }
      }
    }
  }
  const gecikmeli = []; // {i, t}: desteği giden keklerin birazdan düşmesi için

  // ---- yüzey (yer + çekirdek yamacı) ----
  function yuzeyYuksekligi(x, z) {
    let yuz = zemin(x, z);
    for (const y of yiginlar) {
      if (y.cekOlcek < 0.04) continue;
      const dx = x - y.x, dz = z - y.z, yar = y.yaricap * 0.9 * (0.5 + 0.5 * y.cekOlcek);
      if (dx > yar || dx < -yar || dz > yar || dz < -yar) continue;
      const d = Math.hypot(dx, dz);
      if (d >= yar) continue;
      yuz += y.govdeH * y.cekOlcek * Math.min(1, (1 - d / yar) / 0.82);
    }
    return yuz;
  }

  // ---- kırılma ----
  function kir(i, vx, vy, vz) {
    const ix = i * 3;
    const px = kek.P[ix], py = kek.P[ix + 1], pz = kek.P[ix + 2], rad = kek.S[ix];
    const ic = kek.mesh.instanceColor.array;
    const cr = ic[ix], cg = ic[ix + 1], cb = ic[ix + 2];
    const yigindaydi = kek.durum[i] === 1;
    const yiginNo = kek.etiket[i];
    kek.sil(i);
    if (yigindaydi) { destegiCek(i); yigindanAyrildi(i, yiginNo); }
    const buyukler = 3 + Math.floor(rastgele() * 3), ufaklar = 4 + Math.floor(rastgele() * 4);
    for (let k = 0; k < buyukler + ufaklar; k++) {
      const buyuk = k < buyukler, j = parca.yeni();
      const boy = rad * (buyuk ? 0.36 + 0.3 * rastgele() : 0.1 + 0.1 * rastgele());
      const a = rastgele() * Math.PI * 2, d = rad * 0.5 * rastgele();
      q.setFromEuler(euler.set(rastgele() * 6, rastgele() * 6, rastgele() * 6, "YXZ"));
      const sol = 0.8 + 0.25 * rastgele();
      parca.koy(j, px + Math.cos(a) * d, py + 0.01, pz + Math.sin(a) * d, q, boy, boy * (0.45 + 0.3 * rastgele()), boy, renkGecici.setRGB(cr * sol, cg * sol, cb * sol), 2);
      const dis = (buyuk ? 0.25 : 0.5) + rastgele() * 0.7;
      parca.uyandir(j, vx * 0.3 + Math.cos(a) * dis, vy * 0.2 + 0.35 + rastgele() * 0.6, vz * 0.3 + Math.sin(a) * dis, (rastgele() - 0.5) * 8, (rastgele() - 0.5) * 8, (rastgele() - 0.5) * 8);
    }
    for (let k = 0; k < 5; k++) {
      bulut.yay(px + (rastgele() - 0.5) * 0.2, py + 0.05, pz + (rastgele() - 0.5) * 0.2, (rastgele() - 0.5) * 0.6, 0.3 + rastgele() * 0.4, (rastgele() - 0.5) * 0.6,
        0.16 + 0.1 * rastgele(), 0.4, (0.3 + 0.15 * rastgele()) * tozSoluk(), 0.9 + 0.7 * rastgele(), TOZ_RENGI, 0.15, 0.7);
    }
  }

  function destegiCek(i) {
    for (const d of destek[i]) {
      if (kek.durum[d] !== 1) continue;
      destekSayisi[d]--;
      if (destekSayisi[d] <= 1 || rastgele() < 0.25) gecikmeli.push({ i: d, t: 0.04 + rastgele() * 0.25 });
    }
  }

  // Yığındaki bir kek ayrılınca yığının kalan sayısı düşer; çekirdek buna göre alçalır.
  function yigindanAyrildi(i, yiginNo) {
    if (liste[i].katman < 0) return;
    const y = yiginlar[yiginNo];
    y.kalan--;
    y.kirli = true;
  }

  function birak(i, vx, vy, vz, donus) {
    const yigindaydi = kek.durum[i] === 1;
    const yiginNo = kek.etiket[i];
    kek.uyandir(i, vx, vy, vz, (rastgele() - 0.5) * donus, (rastgele() - 0.5) * donus, (rastgele() - 0.5) * donus);
    if (yigindaydi) { destegiCek(i); yigindanAyrildi(i, yiginNo); }
  }

  // Kek ağırdır: sönük sekme, yüksek sürtünme, hızlı durma.
  const kekOrtami = {
    sekmeEsigi: 0.7, surtunme: 16, sekme: 0.12, yatayKorunum: 0.4, duruHizi: 0.25,
    hiz(i, dt, V) {
      const ix = i * 3, s = Math.max(0, 1 - 0.9 * dt);
      V[ix + 1] -= 9.8 * dt; V[ix] *= s; V[ix + 2] *= s;
    },
    yuzey: yuzeyYuksekligi,
    carpti(i, hizB, vy) {
      if (hizB > 2.6 && -vy > 1.8 && rastgele() < Math.min(0.5, (hizB - 2.2) * 0.25) * (1 - 0.9 * isl)) { // ıslak kek gevrek değil, kırılmaz
        kir(i, kek.V[i * 3], kek.V[i * 3 + 1], kek.V[i * 3 + 2]);
        return true;
      }
      if (hizB > 1.2 && isl < 0.9) {
        bulut.yay(kek.P[i * 3], kek.P[i * 3 + 1], kek.P[i * 3 + 2], 0, 0.2, 0, 0.12, 0.3, 0.2 * tozSoluk(), 0.9, TOZ_RENGI, 0.15, 0.7);
      }
      return false;
    },
  };
  const parcaOrtami = {
    sekmeEsigi: 0.7, surtunme: 16, sekme: 0.12, yatayKorunum: 0.4, duruHizi: 0.25,
    hiz(i, dt, V) {
      const ix = i * 3, s = Math.max(0, 1 - 0.6 * dt);
      V[ix + 1] -= 9.8 * dt; V[ix] *= s; V[ix + 2] *= s;
    },
    yuzey: yuzeyYuksekligi,
  };

  // ---- yağmurda çökme (erime) ----
  // Kek yayılır ve incelir; yığındaki keklerin katmanları sıkışır. Uçuştaki keke dokunulmaz (yere konunca bir sonraki turda yetişir).
  function erimeUygula(i, e) {
    const d = kek.durum[i];
    if (d === 0 || d === 2) return;
    const c = liste[i], ix = i * 3;
    const yatay = c.rad * (1 + ERIME.yatay * e), kal = c.kal * (1 - ERIME.kalinlik * e), eskiKal = kek.S[ix + 1];
    kek.S[ix] = yatay; kek.S[ix + 1] = kal; kek.S[ix + 2] = yatay;
    if (d === 1) kek.P[ix + 1] = c.taban + Math.max(0, c.katman) * KATMAN_YUKSEKLIGI * (1 - ERIME.katman * e) + kal * 0.5;
    else kek.P[ix + 1] += (kal - eskiKal) * 0.5; // yerdeki kek: alt yüzü yerde kalsın
    kek.yaz(i);
    uygErime[i] = e;
  }
  let erimeSayac = 0;

  // ---- her kare ----
  return {
    mesh: grup,
    guncelle(oyuncu, gecen) {
      isl = Math.min(1, Math.max(0, islak()));
      yag = Math.min(1, Math.max(0, yagmur()));
      const yapisma = duzgun(0.15, 0.85, isl);
      const esikYigin = 0.6 + YAPISMA_YIGIN * yapisma, esikYer = 0.6 + YAPISMA_YER * yapisma; // ıslak kekleri tekmelemek için gereken hız (m/sn)

      // Yağmur kekleri çökertir (tüm yığınlarda); görünüm ~1 sn'de bir, yalnız yakındaki yığınlarda yenilenir.
      if (yag > 0.05) for (const y of yiginlar) if (y.erime < 1) y.erime = Math.min(1, y.erime + gecen * yag / ERIME.sure);
      erimeSayac -= gecen;
      if (erimeSayac <= 0) {
        erimeSayac = 1;
        for (const y of yiginlar) {
          if (Math.abs(oyuncu.x - y.x) > ERIME_MENZIL || Math.abs(oyuncu.z - y.z) > ERIME_MENZIL) continue;
          if (Math.abs(y.erime - y.govdeErime) > 0.004) {
            y.govdeErime = y.erime;
            y.govdeH = y.govdeH0 * (1 - ERIME.katman * y.erime); // çekirdek koni ve yüzey yüksekliği de alçalır
            y.cekirdek.kur(y.cekOlcek);
          }
          for (const i of y.kekler) if (Math.abs(y.erime - uygErime[i]) > 0.004) erimeUygula(i, y.erime);
        }
      }

      // Desteği giden kekler düşer.
      for (let n = gecikmeli.length - 1; n >= 0; n--) {
        const g = gecikmeli[n];
        g.t -= gecen;
        if (g.t > 0) continue;
        gecikmeli.splice(n, 1);
        if (kek.durum[g.i] !== 1) continue;
        const y = yiginlar[kek.etiket[g.i]];
        const dx = kek.P[g.i * 3] - y.x, dz = kek.P[g.i * 3 + 2] - y.z, d = Math.hypot(dx, dz) || 1;
        birak(g.i, dx / d * 0.3, 0, dz / d * 0.3, 2);
      }

      let yakinda = false;
      if (oyuncu.hiz > 0.6) {
        const yx = oyuncu.vx / oyuncu.hiz, yz = oyuncu.vz / oyuncu.hiz;
        for (const y of yiginlar) {
          const dxy = oyuncu.x - y.x, dzy = oyuncu.z - y.z;
          const uzak = Math.hypot(dxy, dzy);
          if (uzak < 25) yakinda = true;
          if (uzak > y.yaricap * 2.4 + 0.8) continue;
          for (const i of y.kekler) {
            const d = kek.durum[i];
            if (d !== 1 && d !== 3) continue;
            if (oyuncu.hiz < (d === 1 ? esikYigin : esikYer)) continue; // ıslak kek yapışık: yavaş yürüyüşle oynamaz
            const fx = kek.P[i * 3] - oyuncu.x, fz = kek.P[i * 3 + 2] - oyuncu.z;
            const mesafe = Math.hypot(fx, fz);
            if (mesafe > 0.34 + kek.S[i * 3] * 0.9) continue;
            const ux = fx / (mesafe || 1), uz = fz / (mesafe || 1);
            let yonX = ux * 0.55 + yx * 0.8, yonZ = uz * 0.55 + yz * 0.8;
            const yon = Math.hypot(yonX, yonZ) || 1; yonX /= yon; yonZ /= yon;
            // Yürüme 5 m/sn, koşma 11 m/sn (kontrol.js). Kek ağır: tekme onu kısa sıçratıp iter, uçurmaz.
            const hiz = Math.min(2.6, 0.35 + 0.17 * oyuncu.hiz) * (1 - 0.35 * isl); // ıslak kek daha ağır
            const vx = yonX * hiz, vz = yonZ * hiz;
            const vy = d === 1 ? 0.7 + 0.1 * hiz + rastgele() * 0.5 : 0.25 + 0.08 * hiz + rastgele() * 0.3;
            const kirOlasiligi = (d === 1 ? (oyuncu.hiz > 8 ? 0.1 : oyuncu.hiz > 3.5 ? 0.02 : 0.005) : (oyuncu.hiz > 8 ? 0.15 : oyuncu.hiz > 3.5 ? 0.04 : 0.01)) * (1 - 0.9 * isl); // ıslak kek kırılmaz
            if (rastgele() < kirOlasiligi) kir(i, vx, vy, vz);
            else {
              birak(i, vx, vy, vz, 3.5 * (1 - 0.4 * isl));
              if (rastgele() < 0.5 * (1 - isl)) bulut.yay(kek.P[i * 3], kek.P[i * 3 + 1] + 0.03, kek.P[i * 3 + 2], yonX * 0.3, 0.3, yonZ * 0.3, 0.12, 0.3, 0.18, 0.9, TOZ_RENGI, 0.15, 0.7);
            }
          }
        }
        // Yerdeki kuru parçalar basılınca ezilir.
        if (yakinda && oyuncu.hiz > 1.5) {
          for (let j = 0; j < parca.kapasite; j++) {
            if (parca.durum[j] !== 3) continue;
            const fx = parca.P[j * 3] - oyuncu.x, fz = parca.P[j * 3 + 2] - oyuncu.z;
            if (fx * fx + fz * fz > 0.04 || rastgele() > 0.6 * (1 - 0.8 * isl)) continue; // ıslak parça gevrek değil, ezilmez
            bulut.yay(parca.P[j * 3], parca.P[j * 3 + 1] + 0.03, parca.P[j * 3 + 2], (rastgele() - 0.5) * 0.4, 0.25, (rastgele() - 0.5) * 0.4, 0.12, 0.35, 0.24 * tozSoluk(), 0.9, TOZ_RENGI, 0.15, 0.7);
            parca.sil(j);
          }
        }
      }
      // Çekirdek: yığında kalan keklerin en üst katmanına ve sayısına göre alçalır/küçülür, kekler bitince kaybolur.
      for (const y of yiginlar) {
        if (y.kirli) {
          y.kirli = false;
          let enUst = -1;
          for (const i of y.kekler) if (kek.durum[i] === 1 && liste[i].katman > enUst) enUst = liste[i].katman;
          const oran = y.ilkKalan > 0 ? y.kalan / y.ilkKalan : 0;
          y.cekHedef = enUst < 0 ? 0 : Math.min(1, (enUst + 1) / y.katman, duzgun(0.4, 0.8, oran));
        }
        if (y.cekOlcek !== y.cekHedef) {
          y.cekOlcek += (y.cekHedef - y.cekOlcek) * Math.min(1, 3 * gecen);
          if (Math.abs(y.cekHedef - y.cekOlcek) < 0.004) y.cekOlcek = y.cekHedef;
          y.cekirdek.kur(y.cekOlcek);
        }
      }
      kek.guncelle(gecen, kekOrtami);
      parca.guncelle(gecen, parcaOrtami);
    },
  };
}
