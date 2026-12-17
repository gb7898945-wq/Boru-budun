// ana.js — sahneyi, kamerayı, ışığı ve döngüyü kurar.
// Yeni bir aşama (bitki/hayvan, yerleşim, karakter...) eklendikçe
// burada sadece bir "import" ve bir "sahne.add(...)" satırı büyür.

import * as THREE from "three";
import { araziOlustur, yukseklik } from "./harita.js";
import { kontrolOlustur } from "./kontrol.js";
import { cimOlustur } from "./cim.js";
import { bitkiOlustur } from "./bitki.js";
import { tasOlustur } from "./tas.js";
import { bocekOlustur } from "./bocek.js";

const sahne = new THREE.Scene();
sahne.background = new THREE.Color(0x8fb8d9);
sahne.fog = new THREE.Fog(0x8fb8d9, 60, 420);

const kamera = new THREE.PerspectiveCamera(
  60,
  innerWidth / innerHeight,
  0.1,
  1000
);
// Kameranın başlangıç konumunu ve bakışını kontrol.js belirler (zemine oturmuş birinci şahıs).

const olusturucu = new THREE.WebGLRenderer({ antialias: true });
olusturucu.setPixelRatio(Math.min(devicePixelRatio, 2));
olusturucu.setSize(innerWidth, innerHeight);
olusturucu.shadowMap.enabled = true;
olusturucu.shadowMap.type = THREE.PCFSoftShadowMap;
olusturucu.outputColorSpace = THREE.SRGBColorSpace;
olusturucu.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(olusturucu.domElement);

// Güneş (yönlü ışık) + gökyüzü/toprak dolgu ışığı (gerçekçi dış mekân aydınlatması)
const gunes = new THREE.DirectionalLight(0xfff1d6, 2.2);
gunes.position.set(-60, 90, 40);
gunes.castShadow = true;
gunes.shadow.mapSize.set(2048, 2048);
gunes.shadow.camera.left = -120;
gunes.shadow.camera.right = 120;
gunes.shadow.camera.top = 120;
gunes.shadow.camera.bottom = -120;
gunes.shadow.camera.far = 300;
sahne.add(gunes);

const dolguIsik = new THREE.HemisphereLight(0x9fc6ff, 0x4a3b25, 0.6);
sahne.add(dolguIsik);

const arazi = araziOlustur();
sahne.add(arazi);

const cim = cimOlustur({ gunesIsigi: gunes });
sahne.add(cim.mesh);

const bitki = bitkiOlustur();
sahne.add(bitki.mesh);

const tas = tasOlustur();
sahne.add(tas.mesh);

const bocek = bocekOlustur({ cicekler: bitki.mesh.children.slice(1) });
sahne.add(bocek.mesh);

const kontrol = kontrolOlustur(kamera, olusturucu.domElement, yukseklik);

document.getElementById("yukleniyor").remove();

addEventListener("resize", () => {
  kamera.aspect = innerWidth / innerHeight;
  kamera.updateProjectionMatrix();
  olusturucu.setSize(innerWidth, innerHeight);
});

const saat = new THREE.Clock();
const oncekiKonum = new THREE.Vector3();

function dongu() {
  requestAnimationFrame(dongu);
  const gecen = saat.getDelta();
  oncekiKonum.copy(kamera.position);
  kontrol.guncelle(gecen);
  bitki.engelle(kamera.position, oncekiKonum);
  bitki.guncelle(kamera.position);
  cim.guncelle(kamera.position, saat.elapsedTime);
  bocek.guncelle(kamera.position, saat.elapsedTime);
  olusturucu.render(sahne, kamera);
}
dongu();
