// karyigin.js - (1.8.4.5e) kazilan kar cukurun yaninda yigin olur.
// kazma.js, ilk kazida zemindeki kar kalinligini (m) hacme cevirip `ekle(...)` ile bildirir; burada o hacim, kazanin SAG yaninda
// yumusak, hafif duzensiz bir kar tumsegi olur (yan yana kazilirsa ayni yigina eklenir, yigin buyur). Kar eridikce yigin kuculur.
// Yigin gercek 3B: kutupsal agdan (halka x dilim) uretilen, zemine oturan, kenari duzensiz tumsek. Fizik yok (ustune basilirsa icinden gecilir).
import * as THREE from "three";

export const KAR_YIGIN_AYAR = {
  sisme: 1.35,        // kazilan kar gevsek yigilinca hacmi bu kadar katina cikar
  boyOrani: 0.5,      // yigin yuksekligi / yaricapi
  yaricapEnCok: 1.7,  // m
  enCokYigin: 10,     // ayni anda en cok yigin; fazlasinda en eskisi gider
  yanUzaklik: 0.35,   // kazi daire kenarindan yigin kenarina bosluk (m)
  birlesme: 1.15,     // merkezler arasi uzaklik < birlesme x (r1 + r2) ise tek yigin
  eriyikSure: 700,    // sn: erime hizi 1 iken hacmin e'ye bolunme suresi (zemin kari ~900 sn'de erir, yigin kalin oldugu icin biraz yavas)
  enAzHacim: 0.01,    // m3: altina inen yigin kaybolur
  halka: 12,          // yaricap yonunde bolme
  dilim: 28,          // cevre yonunde bolme
  yenileAralik: 1.0,  // sn: erirken geometriyi en sik bu aralikla yenile
};

const KAR_RENK = [0.72, 0.76, 0.82];   // karortusu.js'teki zemin kari rengi (dogrusal) ile ayni
const karma = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };

export function karYiginOlustur({ zemin, erime = () => 0 }) {
  const a = KAR_YIGIN_AYAR;
  const grup = new THREE.Group();
  const daireler = [];              // cim ve dokuntu maskesi icin { x, z, yaricap }
  const yiginlar = [];
  const dilimler = a.dilim + 1, tepe = (a.halka + 1) * dilimler;
  const malzeme = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, metalness: 0 });

  // Ortak indis (her yigin ayni agi kullanir); yukari bakan yuz
  const indisler = [];
  for (let k = 0; k < a.halka; k++) {
    for (let s = 0; s < a.dilim; s++) {
      const p = k * dilimler + s, q = p + dilimler;
      indisler.push(p, p + 1, q, q, p + 1, q + 1);
    }
  }

  const yaricapHesapla = (hacim) => Math.min(a.yaricapEnCok, Math.cbrt(hacim / (0.5 * Math.PI * a.boyOrani)));

  function olustur(x, z, hacim) {
    const geometri = new THREE.BufferGeometry();
    geometri.setAttribute("position", new THREE.BufferAttribute(new Float32Array(tepe * 3), 3));
    geometri.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(tepe * 3), 3));
    geometri.setAttribute("color", new THREE.BufferAttribute(new Float32Array(tepe * 3), 3));
    geometri.setIndex(indisler);
    const mesh = new THREE.Mesh(geometri, malzeme);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    grup.add(mesh);
    const t = karma(x * 0.77, z * 1.31);
    const yigin = { x, z, hacim, yapilan: 0, mesh, geometri, t1: t * 6.28, t2: karma(t, 3.1) * 6.28, t3: karma(t, 7.7) * 6.28, t4: karma(t, 11.3) * 6.28, yas: 0 };
    yiginlar.push(yigin);
    return yigin;
  }

  function kaldir(yigin) {
    const sira = yiginlar.indexOf(yigin);
    if (sira >= 0) yiginlar.splice(sira, 1);
    grup.remove(yigin.mesh);
    yigin.geometri.dispose();
  }

  function insaEt(y) {
    const r = yaricapHesapla(y.hacim), h = a.boyOrani * r * (y.hacim / (0.5 * Math.PI * a.boyOrani * r * r * r));   // yaricap sinirlandiysa yukseklik hacmi tasir
    const konum = y.geometri.attributes.position.array, renk = y.geometri.attributes.color.array;
    for (let k = 0; k <= a.halka; k++) {
      const rho = k / a.halka;
      for (let s = 0; s <= a.dilim; s++) {
        const th = (s % a.dilim) / a.dilim * Math.PI * 2;
        const kenar = 1 + 0.14 * Math.sin(2 * th + y.t1) + 0.09 * Math.sin(4 * th + y.t2) + 0.05 * Math.sin(7 * th + y.t3);
        const wx = y.x + Math.cos(th) * r * kenar * rho, wz = y.z + Math.sin(th) * r * kenar * rho;
        const profil = Math.pow(Math.max(0, 1 - rho * rho), 1.15);
        const dalga = 1 + 0.16 * Math.sin(2 * th + y.t2) + 0.10 * Math.sin(3 * th + y.t3);
        const tumsek = 1 + 0.18 * Math.sin(5 * th + rho * 8 + y.t4) * Math.sin(rho * 6 + y.t1);
        const yerel = h * profil * dalga * tumsek;
        const i = (k * dilimler + s) * 3;
        konum[i] = wx;
        konum[i + 1] = zemin(wx, wz) + yerel - 0.05 * rho * rho * rho * rho;   // kenar zemine hafif gomulur: kaba arazi agi ile ince fark bosluk acmasin
        konum[i + 2] = wz;
        const acik = 0.93 + 0.07 * karma(Math.round(wx * 37), Math.round(wz * 37));   // zemin karindaki 0,93-1,00 degisim ile ayni
        const dip = Math.min(1, Math.max(0, (rho - 0.7) / 0.3));                       // dipte hafif mavi golge
        renk[i] = KAR_RENK[0] * acik * (1 - 0.1 * dip);
        renk[i + 1] = KAR_RENK[1] * acik * (1 - 0.07 * dip);
        renk[i + 2] = KAR_RENK[2] * acik * (1 - 0.02 * dip);
      }
    }
    y.geometri.attributes.position.needsUpdate = true;
    y.geometri.attributes.color.needsUpdate = true;
    y.geometri.computeVertexNormals();
    // Dikis (ilk ve son dilim) ve orta nokta icin normalleri ortala: cizgi/kirik olmasin
    const n = y.geometri.attributes.normal.array;
    for (let k = 0; k <= a.halka; k++) {
      const i0 = k * dilimler * 3, i1 = (k * dilimler + a.dilim) * 3;
      for (let c = 0; c < 3; c++) { const o = (n[i0 + c] + n[i1 + c]) * 0.5; n[i0 + c] = o; n[i1 + c] = o; }
    }
    let sx = 0, sy = 0, sz = 0;
    for (let s = 0; s <= a.dilim; s++) { sx += n[s * 3]; sy += n[s * 3 + 1]; sz += n[s * 3 + 2]; }
    const bo = Math.hypot(sx, sy, sz) || 1;
    for (let s = 0; s <= a.dilim; s++) { n[s * 3] = sx / bo; n[s * 3 + 1] = sy / bo; n[s * 3 + 2] = sz / bo; }
    y.geometri.attributes.normal.needsUpdate = true;
    y.geometri.computeBoundingSphere();
    y.yapilan = y.hacim;
    y.yaricap = r * 1.12;
  }

  function daireleriYenile() {
    daireler.length = 0;
    for (const y of yiginlar) daireler.push({ x: y.x, z: y.z, yaricap: y.yaricap * 0.9 });
  }

  // x,z: kazi noktasi; hacim: kazilan kar (m3, gevsemeden once); (dx,dz): oyuncunun bakis yonu (birim). hacim 0 ise yalniz yakin yiginlari
  // yeniden zemine oturtur (altlari kazilmis olabilir).
  function ekle(x, z, hacim = 0, dx = 0, dz = -1, yaricapKazi = 0.7) {
    if (hacim > 0) {
      const v = hacim * a.sisme, r = yaricapHesapla(v);
      const sx = -dz, sz = dx;   // bakisin sagi (kamera -z'ye bakinca sag = +x)
      const jitter = (karma(x * 3.3, z * 1.7) - 0.5) * 0.3;
      const mx = x + sx * (yaricapKazi + a.yanUzaklik + r * 0.8) + dx * jitter, mz = z + sz * (yaricapKazi + a.yanUzaklik + r * 0.8) + dz * jitter;
      let hedef = null, enYakin = Infinity;
      for (const y of yiginlar) {
        const d = Math.hypot(y.x - mx, y.z - mz);
        if (d < a.birlesme * (y.yaricap + r) * 0.8 && d < enYakin) { hedef = y; enYakin = d; }
      }
      if (hedef) {
        const toplam = hedef.hacim + v;
        hedef.x = (hedef.x * hedef.hacim + mx * v) / toplam;
        hedef.z = (hedef.z * hedef.hacim + mz * v) / toplam;
        hedef.hacim = toplam;
      } else {
        if (yiginlar.length >= a.enCokYigin) kaldir(yiginlar[0]);
        hedef = olustur(mx, mz, v);
      }
      insaEt(hedef);
    }
    for (const y of yiginlar) {
      if (Math.hypot(y.x - x, y.z - z) < y.yaricap + 3) insaEt(y);
    }
    daireleriYenile();
  }

  let sayac = 0;
  function guncelle(gecen) {
    if (!yiginlar.length) return;
    const e = erime();
    if (e <= 0.001) return;
    const dt = Math.min(gecen, 0.1);
    const carpan = Math.exp(-e * dt / a.eriyikSure);
    for (const y of yiginlar) y.hacim *= carpan;
    sayac += dt;
    if (sayac < a.yenileAralik) return;
    sayac = 0;
    let degisti = false;
    for (const y of yiginlar.slice()) {
      if (y.hacim < a.enAzHacim) { kaldir(y); degisti = true; continue; }
      if (Math.abs(y.hacim - y.yapilan) > 0.03 * y.yapilan) { insaEt(y); degisti = true; }
    }
    if (degisti) daireleriYenile();
  }

  return { mesh: grup, daireler, ekle, guncelle, sayi: () => yiginlar.length };
}
