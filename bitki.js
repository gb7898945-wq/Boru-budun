// bitki.js — BOZKIR BİTKİLERİ: çalılar ve yabani çiçekler (aşama 2/5)
// Dış model/resim yok: geometri ve renkler tamamen koddan üretilir.
// Kullanım: const bitki = bitkiOlustur(); sahne.add(bitki.mesh);
// Açık dünya: merkez 300x300 dışında bitkiler 50 m'lik hücreler halinde parça parça üretilir
// (hücre başına sabit tohum: dönünce aynı yerde), uzaklaşınca silinir; ezilen çiçek ezik kalır.

import * as THREE from "three";
import { yukseklik } from "./harita.js";

// Tekrarlanabilir rastgele sayı (her açılışta aynı dağılım).
function tohumluUretec(tohum) {
  let durum = tohum >>> 0;
  return () => {
    durum = (durum + 0x6d2b79f5) >>> 0;
    let t = Math.imul(durum ^ (durum >>> 15), durum | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Doku atlası (512x256): sol yarı yaprak demeti, sonra çiçek başı, en sağ düz beyaz (dal/sap).
function dokuUret(rastgele) {
  const tuval = document.createElement("canvas");
  tuval.width = 512;
  tuval.height = 256;
  const ctx = tuval.getContext("2d");
  const oval = (x, y, boy, en, aci, renk) => {
    ctx.fillStyle = renk;
    ctx.beginPath();
    ctx.ellipse(x, y, boy, en, aci, 0, Math.PI * 2);
    ctx.fill();
  };
  // Küçük, yuvarlak uçlu yapraklar
  for (let i = 0; i < 70; i++) {
    const aci = rastgele() * Math.PI * 2;
    const uzaklik = Math.sqrt(rastgele()) * 100;
    const x = 128 + Math.cos(aci) * uzaklik, y = 128 + Math.sin(aci) * uzaklik;
    const yon = aci + (rastgele() - 0.5);
    const ton = 200 + Math.floor(rastgele() * 55);
    oval(x, y, 22, 9, yon, `rgb(${ton},${ton},${ton})`);
    ctx.strokeStyle = "rgb(165,165,150)";
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(yon) * 20, y - Math.sin(yon) * 20);
    ctx.lineTo(x + Math.cos(yon) * 20, y + Math.sin(yon) * 20);
    ctx.stroke();
  }
  // Taç yapraklar
  for (let p = 0; p < 9; p++) {
    const aci = (p / 9) * Math.PI * 2;
    oval(320 + Math.cos(aci) * 34, 128 + Math.sin(aci) * 34, 29, 13, aci, p % 2 ? "#fff" : "#e6e6e6");
  }
  ctx.fillStyle = "#fff";
  ctx.fillRect(384, 0, 128, 256);
  const doku = new THREE.CanvasTexture(tuval);
  doku.colorSpace = THREE.SRGBColorSpace;
  doku.anisotropy = 4;
  return doku;
}

// Üçgenleri biriktirir. Her yüz iki taraftan aynı normalle eklenir: arka yüzler siyah kalmaz.
function geometriKurucu() {
  const konumlar = [], normaller = [], renkler = [], uvler = [];
  const duz = [0.875, 0.5];
  return {
    ucgen(noktalar, renk, normal, uv = [duz, duz, duz]) {
      for (const sira of [[0, 1, 2], [0, 2, 1]]) {
        for (const i of sira) {
          konumlar.push(noktalar[i].x, noktalar[i].y, noktalar[i].z);
          normaller.push(normal.x, normal.y, normal.z);
          renkler.push(renk.r, renk.g, renk.b);
          uvler.push(uv[i][0], uv[i][1]);
        }
      }
    },
    // Dokulu kare: u0..u1 atlasın kullanılacak dilimi.
    kare(merkez, saga, yukari, renk, normal, u0, u1) {
      const a = merkez.clone().sub(saga).sub(yukari), b = merkez.clone().add(saga).sub(yukari);
      const c = merkez.clone().add(saga).add(yukari), d = merkez.clone().sub(saga).add(yukari);
      this.ucgen([a, b, c], renk, normal, [[u0, 0], [u1, 0], [u1, 1]]);
      this.ucgen([a, c, d], renk, normal, [[u0, 0], [u1, 1], [u0, 1]]);
    },
    bitir() {
      const geometri = new THREE.BufferGeometry();
      geometri.setAttribute("position", new THREE.Float32BufferAttribute(konumlar, 3));
      geometri.setAttribute("normal", new THREE.Float32BufferAttribute(normaller, 3));
      geometri.setAttribute("color", new THREE.Float32BufferAttribute(renkler, 3));
      geometri.setAttribute("uv", new THREE.Float32BufferAttribute(uvler, 2));
      return geometri;
    },
  };
}

const vektor = (x, y, z) => new THREE.Vector3(x, y, z);
const yukariYon = vektor(0, 1, 0);

// İnce dal veya sap: çapraz iki üçgen.
function dalEkle(kurucu, taban, uc, kalinlik, renk) {
  for (const yan of [vektor(kalinlik, 0, 0), vektor(0, 0, kalinlik)]) {
    kurucu.ucgen([taban.clone().sub(yan), taban.clone().add(yan), uc], renk, yukariYon);
  }
}

// Bozkır çalısı: dallar + yaprak demeti dokulu küçük kareler (yaklaşık 1 m).
function caliGeometrisi(rastgele) {
  const kurucu = geometriKurucu();
  const dalRengi = new THREE.Color(0x6b563c);
  const taban = vektor(0, 0, 0);
  for (let d = 0; d < 12; d++) {
    const aci = rastgele() * Math.PI * 2;
    const acilma = 0.15 + rastgele() * 0.4;
    const uc = vektor(Math.cos(aci) * acilma, 0.35 + rastgele() * 0.4, Math.sin(aci) * acilma);
    const dirsek = uc.clone().multiplyScalar(0.55).add(vektor((rastgele() - 0.5) * 0.12, 0.05, (rastgele() - 0.5) * 0.12));
    dalEkle(kurucu, taban, dirsek, 0.02, dalRengi);
    dalEkle(kurucu, dirsek, uc, 0.01, dalRengi);
    for (let y = 0; y < 9; y++) {
      const merkez = uc.clone().multiplyScalar(0.5 + rastgele() * 0.55);
      merkez.x += (rastgele() - 0.5) * 0.2;
      merkez.y += (rastgele() - 0.5) * 0.16;
      merkez.z += (rastgele() - 0.5) * 0.2;
      const saga = vektor(rastgele() - 0.5, (rastgele() - 0.5) * 0.6, rastgele() - 0.5).setLength(0.07 + rastgele() * 0.035);
      const yukari = vektor(rastgele() - 0.5, 0.8, rastgele() - 0.5).cross(saga).cross(saga).setLength(saga.length());
      // Normal dışa ve yukarı bakar: çalı tek bir yumuşak küme gibi aydınlanır.
      const normal = merkez.clone().sub(vektor(0, 0.3, 0)).normalize().add(yukariYon).normalize();
      const renk = new THREE.Color(0x8a9a5b).offsetHSL((rastgele() - 0.5) * 0.04, 0, (merkez.y - 0.5) * 0.3 + (Math.hypot(merkez.x, merkez.z) - 0.3) * 0.25);
      kurucu.kare(merkez, saga, yukari, renk, normal, 0, 0.5);
    }
  }
  return kurucu.bitir();
}

// Yabani çiçek öbeği: hafif eğik saplar, yuvarlak taçlı başlar.
function cicekGeometrisi(rastgele, tacRengi) {
  const kurucu = geometriKurucu();
  const sapRengi = new THREE.Color(0x6a8a3c);
  const taclar = new THREE.Color(tacRengi);
  const gobek = new THREE.Color(0xc98f12);
  for (let s = 0; s < 4; s++) {
    const taban = vektor((rastgele() - 0.5) * 0.28, 0, (rastgele() - 0.5) * 0.28);
    // Bozkır çiçeği kısa boyludur: sap toplam ~17-26 cm (çimin biraz üstünde).
    const orta = taban.clone().add(vektor((rastgele() - 0.5) * 0.05, 0.09 + rastgele() * 0.04, (rastgele() - 0.5) * 0.05));
    const bas = orta.clone().add(vektor((rastgele() - 0.5) * 0.08, 0.08 + rastgele() * 0.05, (rastgele() - 0.5) * 0.08));
    dalEkle(kurucu, taban, orta, 0.003, sapRengi);
    dalEkle(kurucu, orta, bas, 0.002, sapRengi);
    const egim = vektor((rastgele() - 0.5) * 0.7, 1, (rastgele() - 0.5) * 0.7).normalize();
    const saga = vektor(1, 0, 0).cross(egim).normalize();
    const ileri = egim.clone().cross(saga);
    const boyut = 0.026 + rastgele() * 0.014; // çiçek başı ~5-8 cm
    kurucu.kare(bas, saga.clone().multiplyScalar(boyut), ileri.clone().multiplyScalar(boyut), taclar, yukariYon, 0.5, 0.75);
    const capraz = saga.clone().add(ileri).multiplyScalar(boyut * 0.6);
    const capraz2 = ileri.clone().sub(saga).multiplyScalar(boyut * 0.6);
    kurucu.kare(bas.clone().addScaledVector(egim, -0.005), capraz, capraz2, taclar.clone().multiplyScalar(0.75), yukariYon, 0.5, 0.75);
    // Sap yapragi
    const yaprakYonu = vektor(rastgele() - 0.5, 0.4, rastgele() - 0.5).setLength(0.035);
    const yaprakEni = vektor(-yaprakYonu.z, 0, yaprakYonu.x).setLength(0.007);
    const yaprakOrta = orta.clone().add(yaprakYonu);
    const yaprakUcu = yaprakOrta.clone().add(yaprakYonu);
    kurucu.ucgen([orta, yaprakOrta.clone().add(yaprakEni), yaprakUcu], sapRengi, yukariYon);
    kurucu.ucgen([orta, yaprakUcu, yaprakOrta.clone().sub(yaprakEni)], sapRengi, yukariYon);
    const tepe = bas.clone().addScaledVector(egim, 0.012);
    const halka = (k) => bas.clone().addScaledVector(egim, 0.004)
      .addScaledVector(saga, Math.cos(k) * boyut * 0.3).addScaledVector(ileri, Math.sin(k) * boyut * 0.3);
    for (let k = 0; k < 6; k++) {
      kurucu.ucgen([tepe, halka((k / 6) * Math.PI * 2), halka(((k + 1) / 6) * Math.PI * 2)], gobek, yukariYon);
    }
  }
  return kurucu.bitir();
}

// Bitkileri kümeler halinde serper; başlangıç noktasının çevresini boş bırakır.
// Taşın kapladığı alana denk gelen bitki, taşın kenarının dışına kaydırılır.
function tastanCikar(x, z, engeller, pay) {
  for (let tur = 0; tur < 6; tur++) {
    let tasindi = false;
    for (const engel of engeller) {
      const sinir = engel.yaricap + pay;
      const dx = x - engel.x, dz = z - engel.z;
      const uzaklik = Math.hypot(dx, dz);
      if (uzaklik >= sinir) continue;
      const aci = uzaklik > 0.001 ? Math.atan2(dz, dx) : tur;
      x = engel.x + Math.cos(aci) * (sinir + 0.005);
      z = engel.z + Math.sin(aci) * (sinir + 0.005);
      tasindi = true;
    }
    if (!tasindi) break;
  }
  return [x, z];
}

function serp({ geometri, malzeme, adet, kapasite = adet, rastgele, yariAlan, kumeBoyu, kumeYaricapi, olcekAraligi, yakinKume = 0, engeller = [], pay = 0.05 }) {
  // kapasite > adet: acik dunyada cevreden gelen bitkiler icin yer ayrilir; ilk 'adet' merkezdedir.
  const mesh = new THREE.InstancedMesh(geometri, malzeme, kapasite);
  const yardimci = new THREE.Object3D();
  let kumeX = 0, kumeZ = 0;
  for (let i = 0; i < adet; i++) {
    if (i % kumeBoyu === 0) {
      // İlk öbekler başlangıçta görülsün diye oyuncunun 7-20 m yakınına konur.
      if (i / kumeBoyu < yakinKume) {
        const aci = rastgele() * Math.PI * 2;
        const uzaklik = 7 + rastgele() * 13;
        kumeX = Math.cos(aci) * uzaklik;
        kumeZ = Math.sin(aci) * uzaklik;
      } else do {
        kumeX = (rastgele() * 2 - 1) * yariAlan;
        kumeZ = (rastgele() * 2 - 1) * yariAlan;
      } while (Math.hypot(kumeX, kumeZ) < kumeYaricapi + 4);
    }
    const [x, z] = tastanCikar(
      kumeX + (rastgele() - 0.5) * 2 * kumeYaricapi,
      kumeZ + (rastgele() - 0.5) * 2 * kumeYaricapi,
      engeller, pay
    );
    yardimci.position.set(x, yukseklik(x, z) - 0.04, z);
    yardimci.rotation.y = rastgele() * Math.PI * 2;
    yardimci.scale.setScalar(olcekAraligi[0] + rastgele() * (olcekAraligi[1] - olcekAraligi[0]));
    yardimci.updateMatrix();
    mesh.setMatrixAt(i, yardimci.matrix);
    // Her bitkiye hafif farkli ton (kuru - taze).
    mesh.setColorAt(i, new THREE.Color().setHSL(0.13, 0.5, 0.78 + rastgele() * 0.2));
  }
  mesh.count = adet;
  return mesh;
}

// ---- Acik dunya: merkez (haritaBoyutu x haritaBoyutu) disindaki bitkiler hucre hucre uretilir ----
const HUCRE = 50; // hucre kenari (m); merkez karenin kenarlariyla hizali

// (i,j) hucresinin tek bir turdeki bitkileri. Tohum yalniz hucreye ve ture baglidir:
// hucre silinip yeniden kurulunca bitkiler ayni yerde, ayni boyda cikar.
function hucreOgeleri({ i, j, tur, ayar, yari, yariAlan, anahtar }) {
  const tohum = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(tur + 1, 83492791) ^ 1071) >>> 0;
  const rastgele = tohumluUretec(tohum);
  const x0 = -yari + i * HUCRE, z0 = -yari + j * HUCRE;
  const kumeSayisi = Math.floor(ayar.beklenenKume + rastgele());
  const ogeler = [];
  for (let k = 0; k < kumeSayisi; k++) {
    const kumeX = x0 + rastgele() * HUCRE, kumeZ = z0 + rastgele() * HUCRE;
    for (let n = 0; n < ayar.kumeBoyu; n++) {
      // Rastgele sayilar her zaman ayni sirada cekilir; merkeze dusen atlanir (sira degismez).
      const x = kumeX + (rastgele() - 0.5) * 2 * ayar.kumeYaricapi;
      const z = kumeZ + (rastgele() - 0.5) * 2 * ayar.kumeYaricapi;
      const don = rastgele() * Math.PI * 2;
      const buyukluk = ayar.olcek[0] + rastgele() * (ayar.olcek[1] - ayar.olcek[0]);
      const aciklik = 0.78 + rastgele() * 0.2;
      if (Math.abs(x) < yariAlan && Math.abs(z) < yariAlan) continue; // merkezin kendi bitkileri var
      const konum = new THREE.Vector3(x, yukseklik(x, z) - 0.04, z);
      const donus = new THREE.Quaternion().setFromAxisAngle(yukariYon, don);
      const olcek = new THREE.Vector3().setScalar(buyukluk);
      const ilk = new THREE.Matrix4().compose(konum, donus, olcek);
      const renk = new THREE.Color().setHSL(0.13, 0.5, aciklik);
      ogeler.push({ konum, donus, olcek, renk, ilk, matris: ilk.clone(), ezik: false, yuva: -1, hucre: anahtar, sira: ogeler.length });
    }
  }
  return ogeler;
}

export function bitkiOlustur({ haritaBoyutu = 300, tasDaireleri = [] } = {}) {
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const oran = dokunmatik ? 0.5 : 1;
  const rastgele = tohumluUretec(1071);
  const yariAlan = haritaBoyutu / 2 - 8;
  const yari = haritaBoyutu / 2;
  const malzeme = new THREE.MeshStandardMaterial({ map: dokuUret(rastgele), alphaTest: 0.45, vertexColors: true, roughness: 0.9 });
  malzeme.defines.KAR_YOK = 1; // yaprak kartlari karla kaplanmaz (karortusu.js)
  const grup = new THREE.Group();

  // Cizim menzilleri (m): calilar uzaktan da secildigi icin daha genis.
  const menziller = [dokunmatik ? 100 : 140, dokunmatik ? 50 : 70];
  const kumeYaricapi = 3;
  const enGenisMenzil = menziller[0] + kumeYaricapi;

  // Tur ayarlari: merkezdeki yogunluk acik dunyada da ayni tutulur.
  const alanBasina = (adet) => adet / ((2 * yariAlan) ** 2);
  const ayarOlustur = (adet, kumeBoyu, olcek) => ({
    adet, kumeBoyu, olcek, kumeYaricapi,
    beklenenKume: (alanBasina(adet) * HUCRE * HUCRE) / kumeBoyu,
  });
  const ayarCali = ayarOlustur(Math.round(360 * oran), 4, [0.6, 1.5]);
  const ayarCicek = ayarOlustur(Math.round(480 * oran), 18, [0.8, 1.3]);
  const ayarlar = [ayarCali, ayarCicek, ayarCicek, ayarCicek];

  // Menzildeki en cok bitki sayisi icin yer (merkezdeki sayidan az olamaz).
  const kapasiteBul = (ayar, menzil) =>
    Math.max(ayar.adet, Math.ceil(Math.PI * (menzil + kumeYaricapi) ** 2 * alanBasina(ayar.adet) * 1.8));

  const calilar = serp({
    geometri: caliGeometrisi(rastgele), malzeme, adet: ayarCali.adet, kapasite: kapasiteBul(ayarCali, menziller[0]), rastgele,
    yariAlan, kumeBoyu: 4, kumeYaricapi: 3, olcekAraligi: [0.6, 1.5], engeller: tasDaireleri, pay: 0.2,
  });
  calilar.castShadow = true;
  calilar.receiveShadow = true;
  grup.add(calilar);

  // Mor, sarı ve beyaz bozkır çiçekleri.
  for (const renk of [0x8a5cc2, 0xe8c52e, 0xe9e6da]) {
    const cicekler = serp({
      geometri: cicekGeometrisi(rastgele, renk), malzeme, adet: ayarCicek.adet, kapasite: kapasiteBul(ayarCicek, menziller[1]), rastgele,
      yariAlan, kumeBoyu: 18, kumeYaricapi: 3, yakinKume: 3, olcekAraligi: [0.8, 1.3], engeller: tasDaireleri,
    });
    cicekler.receiveShadow = true;
    grup.add(cicekler);
  }

  grup.userData.tip = "bitki";

  // Parca parca yukleme: acilista her bitkinin yalnizca tarifi tutulur,
  // cizime sadece oyuncunun cevresindekiler konur. Ezilme tarifte saklanir.
  // merkezOgeler: merkezdekiler (hic silinmez). ogeler: merkez + o an yuklu hucrelerdekiler.
  const turler = grup.children.map((mesh, sira) => {
    const ogeler = [];
    for (let i = 0; i < mesh.count; i++) {
      const ilk = new THREE.Matrix4();
      mesh.getMatrixAt(i, ilk);
      const renk = new THREE.Color();
      mesh.getColorAt(i, renk);
      const konum = new THREE.Vector3(), donus = new THREE.Quaternion(), olcek = new THREE.Vector3();
      ilk.decompose(konum, donus, olcek);
      ogeler.push({ konum, donus, olcek, renk, ilk, matris: ilk.clone(), ezik: false, yuva: -1, hucre: null, sira: i });
    }
    return { mesh, merkezOgeler: ogeler, ogeler: ogeler.slice(), menzil: menziller[sira === 0 ? 0 : 1] };
  });
  const cicekler = turler.slice(1);
  const sonYer = new THREE.Vector2(1e9, 1e9);

  function yerlestir(oyuncu) {
    sonYer.set(oyuncu.x, oyuncu.z);
    for (const { mesh, ogeler, menzil } of turler) {
      const kapasite = mesh.instanceMatrix.count;
      let sayi = 0;
      for (const oge of ogeler) {
        const dx = oge.konum.x - oyuncu.x, dz = oge.konum.z - oyuncu.z;
        oge.yuva = -1;
        if (dx * dx + dz * dz > menzil * menzil) continue;
        if (sayi >= kapasite) continue;
        oge.yuva = sayi;
        mesh.setMatrixAt(sayi, oge.matris);
        mesh.setColorAt(sayi, oge.renk);
        sayi++;
      }
      mesh.count = sayi;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
  const matris = new THREE.Matrix4(), devrilme = new THREE.Quaternion(), olcek = new THREE.Vector3(), eksen = new THREE.Vector3();

  // Calilar: engel olarak konum ve boyutlari saklanir.
  const engelOlustur = (x, z, boyut) => ({ x, z, dal: 0.65 * boyut, govde: 0.28 * boyut });
  const merkezEngeller = [];
  const calilarAgi = grup.children[0];
  for (let i = 0; i < calilarAgi.count; i++) {
    calilarAgi.getMatrixAt(i, matris);
    const boyut = new THREE.Vector3().setFromMatrixScale(matris).x;
    merkezEngeller.push(engelOlustur(matris.elements[12], matris.elements[14], boyut));
  }
  let engeller = merkezEngeller;

  // Basilan cicegi yatirir (matris tarifte saklanir; cizimde varsa hemen guncellenir).
  function ezikUygula(oge, mesh, dx, dz) {
    if (Math.abs(dx) < 1e-4 && Math.abs(dz) < 1e-4) dx = 1e-3;
    oge.ezik = true;
    devrilme.setFromAxisAngle(eksen.set(dz, 0, -dx).normalize(), 1.25).multiply(oge.donus);
    olcek.copy(oge.olcek);
    olcek.y *= 0.5;
    oge.matris.compose(oge.konum, devrilme, olcek);
    if (mesh && oge.yuva >= 0) {
      mesh.setMatrixAt(oge.yuva, oge.matris);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ---- Hucreler ----
  const hucreler = new Map();   // "i,j" -> { i, j, turler: [4 liste], engeller }
  const ezikKayit = new Map();  // "i,j" -> [{ tur, sira, dx, dz }]: hucre silinse de ezik kalir
  const hucreSayisi = Math.round(haritaBoyutu / HUCRE);
  const merkezHucresi = (i, j) => i >= 0 && i < hucreSayisi && j >= 0 && j < hucreSayisi;

  function hucreUzakligi(i, j, oyuncu) {
    const x0 = -yari + i * HUCRE, z0 = -yari + j * HUCRE;
    const dx = Math.max(x0 - oyuncu.x, 0, oyuncu.x - x0 - HUCRE);
    const dz = Math.max(z0 - oyuncu.z, 0, oyuncu.z - z0 - HUCRE);
    return Math.hypot(dx, dz);
  }

  function hucreKur(i, j) {
    const anahtar = i + "," + j;
    const turListeleri = ayarlar.map((ayar, tur) => hucreOgeleri({ i, j, tur, ayar, yari, yariAlan, anahtar }));
    const hucreEngelleri = turListeleri[0].map((oge) => engelOlustur(oge.konum.x, oge.konum.z, oge.olcek.x));
    for (const kayit of ezikKayit.get(anahtar) || []) {
      const oge = turListeleri[kayit.tur][kayit.sira];
      if (oge) ezikUygula(oge, null, kayit.dx, kayit.dz);
    }
    hucreler.set(anahtar, { i, j, turler: turListeleri, engeller: hucreEngelleri });
  }

  function birlestir() {
    turler.forEach((tur, sira) => {
      const liste = tur.merkezOgeler.slice();
      for (const hucre of hucreler.values()) for (const oge of hucre.turler[sira]) liste.push(oge);
      tur.ogeler = liste;
    });
    const liste = merkezEngeller.slice();
    for (const hucre of hucreler.values()) for (const engel of hucre.engeller) liste.push(engel);
    engeller = liste;
  }

  // Menzildeki hucreleri kurar, uzaktakileri siler. Donus: kurulmasi kalan hucre var mi.
  function hucreleriGuncelle(oyuncu) {
    let degisti = false;
    for (const [anahtar, hucre] of hucreler) {
      if (hucreUzakligi(hucre.i, hucre.j, oyuncu) > enGenisMenzil + HUCRE) {
        hucreler.delete(anahtar);
        degisti = true;
      }
    }
    const ortaI = Math.floor((oyuncu.x + yari) / HUCRE), ortaJ = Math.floor((oyuncu.z + yari) / HUCRE);
    const cap = Math.ceil(enGenisMenzil / HUCRE);
    const eksikler = [];
    for (let j = ortaJ - cap; j <= ortaJ + cap; j++) {
      for (let i = ortaI - cap; i <= ortaI + cap; i++) {
        if (merkezHucresi(i, j) || hucreler.has(i + "," + j)) continue;
        const mesafe = hucreUzakligi(i, j, oyuncu);
        if (mesafe <= enGenisMenzil) eksikler.push({ i, j, mesafe });
      }
    }
    eksikler.sort((a, b) => a.mesafe - b.mesafe);
    for (const { i, j } of eksikler.slice(0, 8)) { // karede en cok 8 hucre: takilma olmasin
      hucreKur(i, j);
      degisti = true;
    }
    if (degisti) birlestir();
    return eksikler.length > 8;
  }

  return {
    mesh: grup,
    // Dallarin arasinda yavaslatir, sik govdenin icine sokmaz (kenarindan kayilir).
    engelle(oyuncu, onceki) {
      for (const { x, z, dal, govde } of engeller) {
        let dx = oyuncu.x - x, dz = oyuncu.z - z;
        if (dx > dal || dx < -dal || dz > dal || dz < -dal) continue;
        let uzaklik = Math.hypot(dx, dz);
        if (uzaklik >= dal) continue;
        oyuncu.x = onceki.x + (oyuncu.x - onceki.x) * 0.4;
        oyuncu.z = onceki.z + (oyuncu.z - onceki.z) * 0.4;
        dx = oyuncu.x - x;
        dz = oyuncu.z - z;
        uzaklik = Math.hypot(dx, dz);
        if (uzaklik < govde && uzaklik > 0.001) {
          oyuncu.x = x + (dx / uzaklik) * govde;
          oyuncu.z = z + (dz / uzaklik) * govde;
        }
      }
    },
    // Mevsim dongusu icin: butun cicekleri ilk haline dondurur.
    mevsimYenile() {
      ezikKayit.clear();
      for (const tur of cicekler) {
        for (const oge of tur.merkezOgeler) { oge.ezik = false; oge.matris.copy(oge.ilk); }
      }
      for (const hucre of hucreler.values()) {
        for (let s = 1; s < hucre.turler.length; s++) {
          for (const oge of hucre.turler[s]) { oge.ezik = false; oge.matris.copy(oge.ilk); }
        }
      }
      sonYer.set(1e9, 1e9); // sonraki karede yeniden yerlestir
    },
    // Her karede: 5 m yurundukce hucreler ve cevre yenilenir; basilan cicek devrilir.
    guncelle(oyuncu) {
      if (Math.hypot(oyuncu.x - sonYer.x, oyuncu.z - sonYer.y) > 5) {
        const kalan = hucreleriGuncelle(oyuncu);
        yerlestir(oyuncu);
        if (kalan) sonYer.set(1e9, 1e9); // kalan hucreler sonraki karelerde kurulur
      }
      for (let s = 1; s < turler.length; s++) {
        const { mesh, ogeler } = turler[s];
        for (const oge of ogeler) {
          const dx = oge.konum.x - oyuncu.x, dz = oge.konum.z - oyuncu.z;
          if (oge.ezik || dx * dx + dz * dz >= 0.5) continue;
          ezikUygula(oge, mesh, dx, dz);
          if (oge.hucre) {
            if (!ezikKayit.has(oge.hucre)) ezikKayit.set(oge.hucre, []);
            ezikKayit.get(oge.hucre).push({ tur: s, sira: oge.sira, dx, dz });
          }
        }
      }
    },
  };
}
