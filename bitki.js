// bitki.js — BOZKIR BİTKİLERİ: çalılar ve yabani çiçekler (aşama 2/5)
// Dış model/resim yok: geometri ve renkler tamamen koddan üretilir.
// Kullanım: const bitki = bitkiOlustur(); sahne.add(bitki.mesh);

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
    dalEkle(kurucu, taban, uc, 0.015, dalRengi);
    for (let y = 0; y < 8; y++) {
      const merkez = uc.clone().multiplyScalar(0.5 + rastgele() * 0.55);
      merkez.x += (rastgele() - 0.5) * 0.2;
      merkez.y += (rastgele() - 0.5) * 0.16;
      merkez.z += (rastgele() - 0.5) * 0.2;
      const saga = vektor(rastgele() - 0.5, (rastgele() - 0.5) * 0.6, rastgele() - 0.5).setLength(0.11);
      const yukari = vektor(rastgele() - 0.5, 0.8, rastgele() - 0.5).cross(saga).cross(saga).setLength(0.11);
      // Normal dışa ve yukarı bakar: çalı tek bir yumuşak küme gibi aydınlanır.
      const normal = merkez.clone().sub(vektor(0, 0.3, 0)).normalize().add(yukariYon).normalize();
      const renk = new THREE.Color(0x8a9a5b).offsetHSL((rastgele() - 0.5) * 0.04, 0, (merkez.y - 0.5) * 0.15);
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
    const taban = vektor((rastgele() - 0.5) * 0.35, 0, (rastgele() - 0.5) * 0.35);
    const orta = taban.clone().add(vektor((rastgele() - 0.5) * 0.08, 0.2 + rastgele() * 0.1, (rastgele() - 0.5) * 0.08));
    const bas = orta.clone().add(vektor((rastgele() - 0.5) * 0.14, 0.18 + rastgele() * 0.12, (rastgele() - 0.5) * 0.14));
    dalEkle(kurucu, taban, orta, 0.008, sapRengi);
    dalEkle(kurucu, orta, bas, 0.006, sapRengi);
    const egim = vektor((rastgele() - 0.5) * 0.7, 1, (rastgele() - 0.5) * 0.7).normalize();
    const saga = vektor(1, 0, 0).cross(egim).normalize();
    const ileri = egim.clone().cross(saga);
    const boyut = 0.05 + rastgele() * 0.025;
    kurucu.kare(bas, saga.clone().multiplyScalar(boyut), ileri.clone().multiplyScalar(boyut), taclar, yukariYon, 0.5, 0.75);
    const tepe = bas.clone().addScaledVector(egim, 0.02);
    const halka = (k) => bas.clone().addScaledVector(egim, 0.006)
      .addScaledVector(saga, Math.cos(k) * boyut * 0.3).addScaledVector(ileri, Math.sin(k) * boyut * 0.3);
    for (let k = 0; k < 6; k++) {
      kurucu.ucgen([tepe, halka((k / 6) * Math.PI * 2), halka(((k + 1) / 6) * Math.PI * 2)], gobek, yukariYon);
    }
  }
  return kurucu.bitir();
}

// Bitkileri kümeler halinde serper; başlangıç noktasının çevresini boş bırakır.
function serp({ geometri, malzeme, adet, rastgele, yariAlan, kumeBoyu, kumeYaricapi, olcekAraligi, yakinKume = 0 }) {
  const mesh = new THREE.InstancedMesh(geometri, malzeme, adet);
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
    const x = kumeX + (rastgele() - 0.5) * 2 * kumeYaricapi;
    const z = kumeZ + (rastgele() - 0.5) * 2 * kumeYaricapi;
    yardimci.position.set(x, yukseklik(x, z) - 0.04, z);
    yardimci.rotation.y = rastgele() * Math.PI * 2;
    yardimci.scale.setScalar(olcekAraligi[0] + rastgele() * (olcekAraligi[1] - olcekAraligi[0]));
    yardimci.updateMatrix();
    mesh.setMatrixAt(i, yardimci.matrix);
  }
  return mesh;
}

export function bitkiOlustur({ haritaBoyutu = 300 } = {}) {
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const oran = dokunmatik ? 0.5 : 1;
  const rastgele = tohumluUretec(1071);
  const yariAlan = haritaBoyutu / 2 - 8;
  const malzeme = new THREE.MeshStandardMaterial({ map: dokuUret(rastgele), alphaTest: 0.45, vertexColors: true, roughness: 0.9 });
  const grup = new THREE.Group();

  const calilar = serp({
    geometri: caliGeometrisi(rastgele), malzeme, adet: Math.round(360 * oran), rastgele,
    yariAlan, kumeBoyu: 4, kumeYaricapi: 3, olcekAraligi: [0.6, 1.5],
  });
  calilar.castShadow = true;
  calilar.receiveShadow = true;
  grup.add(calilar);

  // Mor, sarı ve beyaz bozkır çiçekleri.
  for (const renk of [0x8a5cc2, 0xe8c52e, 0xe9e6da]) {
    const cicekler = serp({
      geometri: cicekGeometrisi(rastgele, renk), malzeme, adet: Math.round(600 * oran), rastgele,
      yariAlan, kumeBoyu: 18, kumeYaricapi: 3, yakinKume: 3, olcekAraligi: [0.8, 1.3],
    });
    cicekler.receiveShadow = true;
    grup.add(cicekler);
  }

  grup.userData.tip = "bitki";
  return { mesh: grup };
}
