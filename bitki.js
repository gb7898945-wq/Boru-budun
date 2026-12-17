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

// Renkli üçgenleri biriktirip tek geometri yapar.
function geometriKurucu() {
  const konumlar = [], renkler = [];
  return {
    ucgen(a, b, c, renk) {
      for (const nokta of [a, b, c]) {
        konumlar.push(nokta.x, nokta.y, nokta.z);
        renkler.push(renk.r, renk.g, renk.b);
      }
    },
    bitir() {
      const geometri = new THREE.BufferGeometry();
      geometri.setAttribute("position", new THREE.Float32BufferAttribute(konumlar, 3));
      geometri.setAttribute("color", new THREE.Float32BufferAttribute(renkler, 3));
      geometri.computeVertexNormals();
      return geometri;
    },
  };
}

const vektor = (x, y, z) => new THREE.Vector3(x, y, z);

// İnce dal veya sap: çapraz iki üçgen.
function dalEkle(kurucu, taban, uc, kalinlik, renk) {
  for (const yan of [vektor(kalinlik, 0, 0), vektor(0, 0, kalinlik)]) {
    kurucu.ucgen(taban.clone().sub(yan), taban.clone().add(yan), uc, renk);
  }
}

// Bozkır çalısı: dallar + küçük, gri-yeşil yapraklar (yaklaşık 1 m).
function caliGeometrisi(rastgele) {
  const kurucu = geometriKurucu();
  const dalRengi = new THREE.Color(0x5a4630);
  const taban = vektor(0, 0, 0);
  for (let d = 0; d < 12; d++) {
    const aci = rastgele() * Math.PI * 2;
    const acilma = 0.15 + rastgele() * 0.45;
    const uc = vektor(Math.cos(aci) * acilma, 0.4 + rastgele() * 0.45, Math.sin(aci) * acilma);
    dalEkle(kurucu, taban, uc, 0.02, dalRengi);
    for (let y = 0; y < 14; y++) {
      const merkez = uc.clone().multiplyScalar(0.45 + rastgele() * 0.6);
      merkez.x += (rastgele() - 0.5) * 0.22;
      merkez.y += (rastgele() - 0.5) * 0.18;
      merkez.z += (rastgele() - 0.5) * 0.22;
      const yon = vektor(rastgele() - 0.5, rastgele() * 0.6, rastgele() - 0.5).setLength(0.07);
      const yan = vektor(-yon.z, 0.01, yon.x).setLength(0.028);
      const renk = new THREE.Color(0x6f7d45).offsetHSL((rastgele() - 0.5) * 0.04, 0, (rastgele() - 0.5) * 0.1);
      const ucNokta = merkez.clone().add(yon);
      const dip = merkez.clone().sub(yon);
      kurucu.ucgen(dip, merkez.clone().add(yan), ucNokta, renk);
      kurucu.ucgen(dip, ucNokta, merkez.clone().sub(yan), renk);
    }
  }
  return kurucu.bitir();
}

// Yabani çiçek öbeği: birkaç sap, her ucunda 6 taç yaprak.
function cicekGeometrisi(rastgele, tacRengi) {
  const kurucu = geometriKurucu();
  const sapRengi = new THREE.Color(0x56702f);
  const taclar = new THREE.Color(tacRengi);
  const gobek = new THREE.Color(0xd9a414);
  for (let s = 0; s < 4; s++) {
    const taban = vektor((rastgele() - 0.5) * 0.35, 0, (rastgele() - 0.5) * 0.35);
    const bas = taban.clone().add(vektor((rastgele() - 0.5) * 0.08, 0.45 + rastgele() * 0.25, (rastgele() - 0.5) * 0.08));
    dalEkle(kurucu, taban, bas, 0.009, sapRengi);
    for (let p = 0; p < 6; p++) {
      const aci = (p / 6) * Math.PI * 2;
      const sol = bas.clone().add(vektor(Math.cos(aci - 0.4) * 0.09, 0.03, Math.sin(aci - 0.4) * 0.09));
      const sag = bas.clone().add(vektor(Math.cos(aci + 0.4) * 0.09, 0.03, Math.sin(aci + 0.4) * 0.09));
      kurucu.ucgen(bas, sag, sol, taclar);
      kurucu.ucgen(bas.clone().add(vektor(0, 0.045, 0)), sag.clone().lerp(bas, 0.7), sol.clone().lerp(bas, 0.7), gobek);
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
  const malzeme = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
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
      geometri: cicekGeometrisi(rastgele, renk), malzeme, adet: Math.round(900 * oran), rastgele,
      yariAlan, kumeBoyu: 18, kumeYaricapi: 3, yakinKume: 3, olcekAraligi: [0.8, 1.3],
    });
    cicekler.receiveShadow = true;
    grup.add(cicekler);
  }

  grup.userData.tip = "bitki";
  return { mesh: grup };
}
