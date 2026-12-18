// isaretler.js — YER İŞARETLERİ (aşama 1.6.4)
// Uzaktan seçilebilen, kaybolmamaya yarayan büyük doğal işaretler:
//   "agac" : bozkırda tek başına yüzyıllık bir karaağaç (kalın gövde, geniş yaprak tacı)
//   "kaya" : iri bir kaya ve çevresine dağılmış küçük kayalar
//   "tepe" : bölgenin en yüksek noktasında, üst üste binmiş yassı kayalardan taç ve ortada dikili bir kaya
// Konumlar dünya konumundan türetilir (sabit tohum): her oyunda aynı yerdedir. Her 300 m'lik hücrede tek işaret vardır.
// Parça parça yükleme: işaret, oyuncu ~285 m yaklaşınca kodla kurulur, 340 m uzaklaşınca silinir.
// Dış model/resim yok: geometri ve renkler koddan üretilir (köşe renkleri), gerçek PBR malzeme.
// Uzaktan seçilebilsin diye işaretler diğer nesnelerden daha seyrek sisle boyanır (en çok %60 sis).
//
// Kullanım (ana.js içinde):
//   const isaretler = isaretlerOlustur(); sahne.add(isaretler.mesh);
//   döngüde: if (isaretler.guncelle(kamera.position)) { çim engellerini yenile }
//            isaretler.engelle(kamera.position, oncekiKonum);
//   isaretler.daireler            -> çim engeli ({ x, z, yaricap, govde })
//   isaretler.yakin(konum, menzil) -> yakındaki daireler (döküntü bunların üstüne düşmesin)
// Dışa açık: isaretBul(x0, z0, x1, z1) -> dikdörtgen içindeki işaretler { x, z, tur, ad } (mini harita için)

import * as THREE from "three";
import { yukseklik, yolAgirligi } from "./harita.js";
import { tohumluUretec, gurultu, orgu, tasGeometrisi, cubuk, renk, v3 } from "./dokuntu.js";

const HUCRE = 300;            // her hücrede tek işaret (m)
const KUR_MENZIL = 285;       // işaretin merkezi oyuncuya bu kadar yaklaşınca kurulur (arazi menzili 300 m)
const SIL_MENZIL = 340;       // bu kadar uzaklaşınca silinir
const OBA_BOSLUGU = 70;       // oba merkezinin çevresi boş kalır
const OYUNCU_PAYI = 0.35;     // oyuncunun gövde yarıçapı (m)
const UST_SIS = 0.6;          // işaretlerin uzakta alabileceği en çok sis oranı

const ADLAR = {
  agac: ["Yalnız Ağaç", "Ulu Ağaç", "Kart Ağaç", "Tek Karaağaç"],
  kaya: ["Ulu Kaya", "Kara Kaya", "Büyük Taş", "Yaslı Kaya"],
  tepe: ["Taçlı Tepe", "Taşlı Tepe", "Dikili Tepe", "Gözcü Tepe"],
};

// ---- Sabit tohumlu işaret tanımı ----
function karistir(i, j, k) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

const tanimlar = new Map();   // "i,j" -> { anahtar, x, z, tur, ad, tohum }

function konumUygunMu(x, z) {
  return Math.hypot(x, z) > OBA_BOSLUGU && yolAgirligi(x, z) < 0.02;
}

function hucreTanimi(i, j) {
  const anahtar = i + "," + j;
  let t = tanimlar.get(anahtar);
  if (t) return t;
  const r = tohumluUretec(karistir(i, j, 7));
  const u = r();
  const tur = u < 0.4 ? "agac" : u < 0.7 ? "kaya" : "tepe";
  const ad = ADLAR[tur][Math.floor(r() * ADLAR[tur].length)];
  const tohum = karistir(i, j, 99) % 100000;
  const x0 = i * HUCRE, z0 = j * HUCRE, pay = 0.12 * HUCRE;
  let x = 0, z = 0, bulundu = false;

  if (tur === "tepe") {
    // Hücrenin en yüksek noktası (yol ve oba dışında)
    let enYuksek = -Infinity;
    const adim = (HUCRE - 2 * pay) / 12;
    for (let b = 0; b <= 12; b++) for (let a = 0; a <= 12; a++) {
      const px = x0 + pay + a * adim, pz = z0 + pay + b * adim;
      if (!konumUygunMu(px, pz)) continue;
      const y = yukseklik(px, pz);
      if (y > enYuksek) { enYuksek = y; x = px; z = pz; bulundu = true; }
    }
  } else {
    for (let deneme = 0; deneme < 10 && !bulundu; deneme++) {
      x = x0 + pay + r() * (HUCRE - 2 * pay);
      z = z0 + pay + r() * (HUCRE - 2 * pay);
      bulundu = konumUygunMu(x, z);
    }
  }
  t = { anahtar, x, z, tur, ad, tohum, var: bulundu };
  tanimlar.set(anahtar, t);
  return t;
}

// Dikdörtgen içindeki işaretler (mini haritada göstermek için).
export function isaretBul(x0, z0, x1, z1) {
  const liste = [];
  const i0 = Math.floor(x0 / HUCRE), i1 = Math.floor(x1 / HUCRE);
  const j0 = Math.floor(z0 / HUCRE), j1 = Math.floor(z1 / HUCRE);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const t = hucreTanimi(i, j);
    if (t.var && t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1) liste.push({ x: t.x, z: t.z, tur: t.tur, ad: t.ad });
  }
  return liste;
}

// ---- Malzemeler (hepsi işaretler arasında ortak) ----
// Sis: three.js'in sis kodu yerine, uzakta en çok UST_SIS kadar karışan seyrek sis kullanılır.
function seyrekSis(malzeme, anahtar) {
  malzeme.onBeforeCompile = (sader) => {
    sader.fragmentShader = sader.fragmentShader.replace("#include <fog_fragment>", `
      #ifdef USE_FOG
        float isaretSisi = smoothstep( fogNear, fogFar, vFogDepth ) * ${UST_SIS.toFixed(2)};
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, isaretSisi );
      #endif`);
  };
  malzeme.customProgramCacheKey = () => anahtar;
  return malzeme;
}
const sertMalzeme = seyrekSis(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), "isaret-sert");
const yaprakMalzeme = seyrekSis(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }), "isaret-yaprak");

// Ayak izi (taban) çevresindeki en alçak zemin: işaret yamaçta havada kalmasın, yüksek yanı toprağa gömülsün.
function enAlcakZemin(x, z, yaricap) {
  let en = yukseklik(x, z);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    en = Math.min(en, yukseklik(x + Math.cos(a) * yaricap, z + Math.sin(a) * yaricap));
  }
  return en;
}

// ---- Yalnız ağaç ----
function kabukBoyasi(tohum, ana, acik) {
  return (i, k) => ana.clone()
    .lerp(acik, 0.55 * gurultu(k * 1.7 + tohum, i * 0.35, 0.5))              // boyuna çatlak çizgileri
    .multiplyScalar(0.72 + 0.5 * gurultu(k * 2.3, i * 0.8 + tohum, 5.5));
}

function yaprakKumesi(o, merkez, yaricap, tohum, ton) {
  const kaynak = new THREE.IcosahedronGeometry(1, 1).attributes.position;
  const koyu = renk(0x2c381a).multiplyScalar(ton), orta = renk(0x4c5d28).multiplyScalar(ton), acik = renk(0x7b8a3a).multiplyScalar(ton);
  const sararmis = renk(0x9a8f40);
  const asagi = v3(0, 0.45, 0);
  const nokta = (i) => {
    const u = v3().fromBufferAttribute(kaynak, i);
    const d = 0.78 + 0.45 * gurultu(u.x * 1.7 + tohum, u.y * 1.7, u.z * 1.7 + merkez.x) + 0.12 * gurultu(u.x * 5, u.y * 5 + tohum, u.z * 5);
    const p = v3(merkez.x + u.x * yaricap * d, merkez.y + u.y * yaricap * d * 0.72, merkez.z + u.z * yaricap * d);
    const n = u.clone().multiplyScalar(0.7).add(asagi).normalize();   // tepeden aydınlanan, yumuşak taç gölgesi
    const t = u.y * 0.5 + 0.5;
    const c = (t < 0.5 ? koyu.clone().lerp(orta, t * 2) : orta.clone().lerp(acik, (t - 0.5) * 2))
      .multiplyScalar(0.78 + 0.45 * gurultu(p.x * 2.4, p.y * 2.4 + tohum, p.z * 2.4));
    c.lerp(sararmis, Math.max(0, gurultu(p.x * 1.3 + 7, p.y * 1.3, p.z * 1.3) - 0.66) * 1.6);   // yer yer kurumuş yaprak
    return { p, n, c };
  };
  for (let i = 0; i < kaynak.count; i += 3) {
    const d = [nokta(i), nokta(i + 1), nokta(i + 2)];
    o.ucgen(d.map((q) => q.p), d.map((q) => q.c), d.map((q) => q.n));
  }
}

function agacYap(tohum) {
  const r = tohumluUretec(tohum);
  const kabuk = orgu(), yaprak = orgu();
  const kabukRengi = renk(0x4a4034), kabukAcik = renk(0x7a6b55);
  const boya = kabukBoyasi(tohum, kabukRengi, kabukAcik);
  const kapKoyu = [kabukRengi, kabukRengi, kabukRengi];
  const ton = 0.9 + r() * 0.25;
  const yaprakMerkezleri = [];

  // Gövde: hafif eğik, tabanda genişleyen
  const govdeBoyu = 3.6 + r() * 1.2, egim = (r() - 0.5) * 0.5, egimYonu = r() * Math.PI * 2;
  const buyukluk = 0.9 + r() * 0.25;
  const yaricaplar = [0.85, 0.66, 0.58, 0.52, 0.47, 0.42].map((y) => y * buyukluk);
  const govde = [];
  for (let i = 0; i < 6; i++) {
    const t = i / 5, kayma = egim * t * t * govdeBoyu * 0.5, sap = Math.sin(t * 3.1 + tohum) * 0.1;
    govde.push(v3(Math.cos(egimYonu) * kayma + sap, -0.35 + t * (govdeBoyu + 0.35), Math.sin(egimYonu) * kayma));
  }
  cubuk(kabuk, govde, yaricaplar, boya, 8, kapKoyu);

  // Yüzeye çıkan kökler
  const kokSayisi = 5 + Math.floor(r() * 2);
  for (let k = 0; k < kokSayisi; k++) {
    const a = (k / kokSayisi) * Math.PI * 2 + r() * 0.6;
    const c = Math.cos(a), s = Math.sin(a);
    cubuk(kabuk, [v3(c * 0.3, 0.45, s * 0.3), v3(c * 0.95, 0.08, s * 0.95), v3(c * (1.6 + r() * 0.7), -0.3, s * (1.6 + r() * 0.7))],
      [0.3 * buyukluk, 0.17 * buyukluk, 0.05], boya, 5, kapKoyu);
  }

  // Ana kollar ve dallar
  const kolSayisi = 4 + Math.floor(r() * 2);
  for (let k = 0; k < kolSayisi; k++) {
    const aci = (k / kolSayisi) * Math.PI * 2 + (r() - 0.5) * 0.9;
    const kok = govde[4 + (k % 2)].clone();
    const boy = 3.4 + r() * 1.6, yukari = 0.55 + r() * 0.5;
    const nokta = [kok.clone()];
    let p = kok.clone();
    for (let s = 1; s <= 4; s++) {
      const d = v3(Math.cos(aci) + (r() - 0.5) * 0.5, yukari + 0.1 * s, Math.sin(aci) + (r() - 0.5) * 0.5).normalize();
      p = p.clone().addScaledVector(d, boy / 4);
      nokta.push(p);
    }
    const kal = 0.85 + r() * 0.3;
    cubuk(kabuk, nokta, [0.3, 0.24, 0.18, 0.12, 0.07].map((y) => y * kal), boya, 6, kapKoyu);
    yaprakMerkezleri.push([nokta[4].clone().add(v3(0, 0.5, 0)), 2.0 + r() * 0.5]);
    yaprakMerkezleri.push([nokta[3].clone().add(v3(0, 0.7, 0)), 1.6 + r() * 0.4]);

    const dalSayisi = 2 + Math.floor(r() * 2);
    for (let d = 0; d < dalSayisi; d++) {
      const bas = nokta[2 + (d % 2)].clone();
      const a2 = aci + (r() - 0.5) * 1.8, uzun = 1.9 + r() * 1.0;
      const dalNokta = [bas.clone()];
      let q = bas.clone();
      for (let s = 1; s <= 3; s++) {
        q = q.clone().addScaledVector(v3(Math.cos(a2) + (r() - 0.5) * 0.4, 0.5 + r() * 0.4, Math.sin(a2) + (r() - 0.5) * 0.4).normalize(), uzun / 3);
        dalNokta.push(q);
      }
      cubuk(kabuk, dalNokta, [0.11, 0.08, 0.05, 0.025], boya, 5, kapKoyu);
      yaprakMerkezleri.push([dalNokta[3].clone().add(v3(0, 0.4, 0)), 1.3 + r() * 0.5]);
    }
  }
  yaprakMerkezleri.push([govde[5].clone().add(v3(0, 1.7, 0)), 2.3 + r() * 0.4]);   // tepe tacı

  yaprakMerkezleri.forEach(([m, y], sira) => yaprakKumesi(yaprak, m, y, tohum + sira * 13, ton));
  return { kabuk: kabuk.bitir(), yaprak: yaprak.bitir(), govdeYaricapi: yaricaplar[0] };
}

// ---- Kayalar ----
// Taş parçası: tasGeometrisi + yatayda hedef genişliğe ölçekleme (düzgün ölçek: normaller bozulmaz).
function tasParcasi(tohum, hedefGenislik, yassi, koseli, anaRenk, ayrinti = 2, liken = 0.5) {
  const g = tasGeometrisi({ tohum, ayrinti, yassi, koseli, anaRenk, liken });
  g.computeBoundingBox();
  const b = g.boundingBox;
  const s = hedefGenislik / Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
  g.scale(s, s, s);
  g.computeBoundingBox();
  return g;
}

// Parçayı yerine koyar: tabanı zeminin (en alçak noktasının) batma kadar altında durur.
// yerelX/yerelZ: işaret grubuna göre konum; dunyaX/dunyaZ: gerçek konum.
function tasKoy(grup, g, yerelX, yerelZ, dunyaX, dunyaZ, { batma = 0.15, yukari = 0, don = 0, egikX = 0, egikZ = 0 } = {}) {
  const b = g.boundingBox;
  const genislik = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
  const yuk = b.max.y - b.min.y;
  const zemin = enAlcakZemin(dunyaX, dunyaZ, genislik * 0.4);
  const mesh = new THREE.Mesh(g, sertMalzeme);
  mesh.position.set(yerelX, zemin - b.min.y - batma * yuk + yukari, yerelZ);
  mesh.rotation.set(egikX, don, egikZ);
  mesh.castShadow = mesh.receiveShadow = true;
  grup.add(mesh);
  return genislik / 2;
}

function renkKaydir(taban, r, pay = 0.12) {
  return renk(taban).multiplyScalar(1 - pay + 2 * pay * r());
}

function kayaYap(grup, tanim, daireler) {
  const r = tohumluUretec(tanim.tohum + 5);
  const ana = renkKaydir(0x85817a, r).getHex();
  const asil = tasParcasi(tanim.tohum, 6 + r() * 3, 0.82 + r() * 0.2, 7, ana, 2, 0.6);
  const asilYari = tasKoy(grup, asil, 0, 0, tanim.x, tanim.z, { batma: 0.2, don: r() * 6.28 });
  daireler.push({ x: tanim.x, z: tanim.z, yaricap: asilYari * 0.85 + 0.4 });
  const sayi = 3 + Math.floor(r() * 3);
  for (let k = 0; k < sayi; k++) {
    const a = (k / sayi) * Math.PI * 2 + r() * 0.9, uzak = asilYari * (0.95 + r() * 0.7);
    const g = tasParcasi(tanim.tohum + 31 * (k + 1), 1.4 + r() * 2.2, 0.6 + r() * 0.3, 6, renkKaydir(0x85817a, r).getHex(), 1, 0.5);
    const lx = Math.cos(a) * uzak, lz = Math.sin(a) * uzak;
    const yari = tasKoy(grup, g, lx, lz, tanim.x + lx, tanim.z + lz, { batma: 0.25, don: r() * 6.28 });
    daireler.push({ x: tanim.x + lx, z: tanim.z + lz, yaricap: yari * 0.85 + 0.3 });
  }
}

function tepeYap(grup, tanim, daireler) {
  const r = tohumluUretec(tanim.tohum + 9);
  const sicak = 0x9b8f77;
  const halka = 3.0 + r() * 1.2;
  // Alt katman: yere yatan iri yassı kayalar
  const altSayi = 5;
  for (let k = 0; k < altSayi; k++) {
    const a = (k / altSayi) * Math.PI * 2 + r() * 0.5, uzak = halka * (0.85 + r() * 0.3);
    const lx = Math.cos(a) * uzak, lz = Math.sin(a) * uzak;
    const g = tasParcasi(tanim.tohum + 17 * (k + 1), 3.2 + r() * 1.4, 0.5, 5, renkKaydir(sicak, r).getHex(), 1, 0.5);
    tasKoy(grup, g, lx, lz, tanim.x + lx, tanim.z + lz, { batma: 0.3, don: r() * 6.28 });
  }
  // Üst katman: alt katmanın üstüne oturan daha dar yassı kayalar
  const ustSayi = 3;
  for (let k = 0; k < ustSayi; k++) {
    const a = (k / ustSayi) * Math.PI * 2 + r() * 0.8, uzak = halka * (0.4 + r() * 0.25);
    const lx = Math.cos(a) * uzak, lz = Math.sin(a) * uzak;
    const g = tasParcasi(tanim.tohum + 53 * (k + 1), 2.6 + r() * 1.0, 0.45, 5, renkKaydir(sicak, r).getHex(), 1, 0.4);
    tasKoy(grup, g, lx, lz, tanim.x + lx, tanim.z + lz, { batma: 0.1, yukari: 1.0, don: r() * 6.28, egikZ: (r() - 0.5) * 0.12 });
  }
  // Ortada dikili kaya (yukarı doğru uzamış)
  const dikili = tasParcasi(tanim.tohum + 3, 2.4 + r() * 0.6, 2.3 + r() * 0.5, 6, renkKaydir(sicak, r, 0.08).getHex(), 2, 0.35);
  tasKoy(grup, dikili, 0, 0, tanim.x, tanim.z, { batma: 0.04, yukari: 0.9, don: r() * 6.28, egikX: (r() - 0.5) * 0.1, egikZ: (r() - 0.5) * 0.1 });
  daireler.push({ x: tanim.x, z: tanim.z, yaricap: halka + 2.6 });
}

// ---- Bir işaretin kurulumu ----
function isaretKur(tanim) {
  const grup = new THREE.Group();
  grup.position.set(tanim.x, 0, tanim.z);
  const daireler = [];

  if (tanim.tur === "agac") {
    const olcek = 0.95 + (tanim.tohum % 100) / 100 * 0.35;
    const ag = agacYap(tanim.tohum);
    const zemin = enAlcakZemin(tanim.x, tanim.z, 1.2 * olcek);
    const kok = new THREE.Group();
    kok.position.set(0, zemin, 0);
    kok.rotation.y = (tanim.tohum % 628) / 100;
    kok.scale.setScalar(olcek);
    const gov = new THREE.Mesh(ag.kabuk, sertMalzeme), yap = new THREE.Mesh(ag.yaprak, yaprakMalzeme);
    gov.castShadow = gov.receiveShadow = true;
    yap.castShadow = yap.receiveShadow = true;
    kok.add(gov, yap);
    grup.add(kok);
    daireler.push({ x: tanim.x, z: tanim.z, yaricap: 1.3 * olcek, govde: ag.govdeYaricapi * 0.95 * olcek });
  } else if (tanim.tur === "kaya") {
    kayaYap(grup, tanim, daireler);
  } else {
    tepeYap(grup, tanim, daireler);
  }
  for (const d of daireler) {
    if (d.govde === undefined) d.govde = d.yaricap;   // kaya ve tepede çarpışma çemberi çim çemberiyle aynı
    d.govde += OYUNCU_PAYI;
  }
  return { grup, daireler };
}

export function isaretlerOlustur() {
  const grup = new THREE.Group();
  const yuklu = new Map();   // anahtar -> { tanim, grup, daireler }
  const daireler = [];       // yüklü işaretlerin tüm daireleri (çim engeli + çarpışma)

  function daireleriYenile() {
    daireler.length = 0;
    for (const k of yuklu.values()) for (const d of k.daireler) daireler.push(d);
  }

  // Kurulduysa ya da silindiyse true döner (çağıran çim engellerini yeniler).
  // enCok: bu çağrıda en fazla kaç yeni işaret kurulacağı (takılmayı önler).
  function guncelle(konum, enCok = 1) {
    let degisti = false;
    for (const [anahtar, k] of yuklu) {
      if (Math.hypot(k.tanim.x - konum.x, k.tanim.z - konum.z) > SIL_MENZIL) {
        grup.remove(k.grup);
        k.grup.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
        yuklu.delete(anahtar);
        degisti = true;
      }
    }
    const i0 = Math.floor(konum.x / HUCRE), j0 = Math.floor(konum.z / HUCRE);
    const komsu = Math.ceil(KUR_MENZIL / HUCRE);
    const eksikler = [];
    for (let j = j0 - komsu; j <= j0 + komsu; j++) for (let i = i0 - komsu; i <= i0 + komsu; i++) {
      const t = hucreTanimi(i, j);
      if (!t.var || yuklu.has(t.anahtar)) continue;
      const mesafe = Math.hypot(t.x - konum.x, t.z - konum.z);
      if (mesafe <= KUR_MENZIL) eksikler.push({ t, mesafe });
    }
    eksikler.sort((a, b) => a.mesafe - b.mesafe);
    for (const { t } of eksikler.slice(0, enCok)) {
      const k = isaretKur(t);
      yuklu.set(t.anahtar, { tanim: t, grup: k.grup, daireler: k.daireler });
      grup.add(k.grup);
      degisti = true;
    }
    if (degisti) daireleriYenile();
    return degisti;
  }

  return {
    mesh: grup,
    daireler,
    guncelle,
    // Kaya ve gövdenin içine girilmez; kenarından kayılır.
    engelle(oyuncu, onceki) {
      for (const d of daireler) {
        const dx = oyuncu.x - d.x, dz = oyuncu.z - d.z;
        if (dx > d.govde || dx < -d.govde || dz > d.govde || dz < -d.govde) continue;
        const uzaklik = Math.hypot(dx, dz);
        if (uzaklik >= d.govde) continue;
        if (uzaklik > 0.001) {
          oyuncu.x = d.x + (dx / uzaklik) * d.govde;
          oyuncu.z = d.z + (dz / uzaklik) * d.govde;
        } else {
          oyuncu.x = onceki.x;
          oyuncu.z = onceki.z;
        }
      }
    },
    yakin(konum, menzil) {
      return daireler.filter((d) => Math.abs(d.x - konum.x) < menzil && Math.abs(d.z - konum.z) < menzil);
    },
    sayi: () => yuklu.size,
  };
}
