// bocek.js — kelebekler ve cekirgeler (asama 2).
// Kullanim: const bocek = bocekOlustur({ cicekler }); sahne.add(bocek.mesh);
// Bocekler az sayida oldugu icin oyuncunun cevresinde tutulur: uzakta kalan yeniden yerlestirilir.
import * as THREE from "three";
import { yukseklik } from "./harita.js";

const rasgele = (az, cok) => az + Math.random() * (cok - az);

function dokuUret(boyut, ciz) {
  const tuval = document.createElement("canvas");
  tuval.width = tuval.height = boyut;
  ciz(tuval.getContext("2d"), boyut);
  const doku = new THREE.CanvasTexture(tuval);
  doku.colorSpace = THREE.SRGBColorSpace;
  return doku;
}

// Tek kanat: sol kenar govde, sag kenar kanat ucu.
function kanatDokusu(ana, kenar) {
  return dokuUret(128, (ctx) => {
    const leke = (x, y, rx, ry, aci, renk) => {
      ctx.fillStyle = renk;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, aci, 0, Math.PI * 2);
      ctx.fill();
    };
    leke(58, 42, 68, 36, -0.35, kenar);
    leke(45, 92, 46, 30, 0.45, kenar);
    leke(54, 43, 57, 27, -0.35, ana);
    leke(42, 90, 37, 22, 0.45, ana);
    ctx.strokeStyle = kenar;
    ctx.lineWidth = 2;
    for (const [x, y] of [[105, 18], [112, 40], [90, 62], [70, 108], [40, 118]]) {
      ctx.beginPath();
      ctx.moveTo(4, 64);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    leke(92, 32, 7, 7, 0, kenar);
    leke(2, 64, 8, 46, 0, "#1d1610");
  });
}

function kelebekGeometrisi() {
  const g = 0.055, b = 0.045;
  const kose = [], uv = [], sira = [];
  for (const yon of [1, -1]) {
    const ilk = kose.length / 3;
    kose.push(0, 0, -b, yon * g, 0, -b, yon * g, 0, b, 0, 0, b);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    sira.push(ilk, ilk + 2, ilk + 1, ilk, ilk + 3, ilk + 2);
  }
  const geometri = new THREE.BufferGeometry();
  geometri.setAttribute("position", new THREE.Float32BufferAttribute(kose, 3));
  geometri.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometri.setIndex(sira);
  geometri.computeVertexNormals();
  return geometri;
}

// Kanat cirpma golgelendiricide yapilir (golge malzemesi de ayni yamayi alir).
function cirpmaYamasi(malzeme, zamanDegeri) {
  malzeme.onBeforeCompile = (golgelendirici) => {
    golgelendirici.uniforms.uZaman = zamanDegeri;
    golgelendirici.vertexShader = "uniform float uZaman;\nattribute float faz;\n" +
      golgelendirici.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n" +
        "float aci = 0.25 + sin(uZaman * 17.0 + faz) * 0.95;\n" +
        "transformed.y += abs(position.x) * sin(aci);\n" +
        "transformed.x = position.x * cos(aci);");
  };
  malzeme.customProgramCacheKey = () => "kelebek-kanat";
}

function cekirgeGeometrisi() {
  const kose = [], normal = [], uv = [];
  const ekle = (parca, olcek, konum, egim = 0) => {
    parca.scale(...olcek);
    parca.rotateX(egim);
    parca.translate(...konum);
    const duz = parca.toNonIndexed();
    duz.computeVertexNormals();
    kose.push(...duz.attributes.position.array);
    normal.push(...duz.attributes.normal.array);
    uv.push(...duz.attributes.uv.array);
    parca.dispose();
    duz.dispose();
  };
  const kure = () => new THREE.SphereGeometry(1, 6, 4);
  const kutu = () => new THREE.BoxGeometry(1, 1, 1);
  ekle(kure(), [0.012, 0.012, 0.038], [0, 0.022, 0]);
  ekle(kure(), [0.01, 0.011, 0.012], [0, 0.028, 0.038]);
  for (const yan of [-1, 1]) {
    ekle(kutu(), [0.006, 0.008, 0.045], [yan * 0.016, 0.032, -0.012], 0.6);
    ekle(kutu(), [0.003, 0.048, 0.003], [yan * 0.018, 0.022, -0.033], 0.35);
    ekle(kutu(), [0.003, 0.024, 0.003], [yan * 0.012, 0.012, 0.022], -0.4);
  }
  const geometri = new THREE.BufferGeometry();
  geometri.setAttribute("position", new THREE.Float32BufferAttribute(kose, 3));
  geometri.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometri.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return geometri;
}

function ornekMesh(geometri, malzeme, adet) {
  const mesh = new THREE.InstancedMesh(geometri, malzeme, adet);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function bocekOlustur({ haritaBoyutu = 300, cicekler = [] } = {}) {
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const sinir = haritaBoyutu / 2 - 2;
  const kirp = (deger) => Math.max(-sinir, Math.min(sinir, deger));
  const grup = new THREE.Group();
  const zamanDegeri = { value: 0 };
  const yardimci = new THREE.Object3D();

  const cicekKonumlari = [];
  const matris = new THREE.Matrix4();
  for (const mesh of cicekler) {
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matris);
      cicekKonumlari.push(new THREE.Vector3().setFromMatrixPosition(matris));
    }
  }

  // Oyuncunun cevresindeki halkada bir nokta.
  const halkada = (merkez, az, cok) => {
    const aci = rasgele(0, Math.PI * 2), uzaklik = rasgele(az, cok);
    return { x: kirp(merkez.x + Math.cos(aci) * uzaklik), z: kirp(merkez.z + Math.sin(aci) * uzaklik) };
  };
  // Kelebek icin mumkunse halkadaki bir cicek secilir.
  const cicekSec = (merkez, az, cok) => {
    for (let deneme = 0; deneme < 60 && cicekKonumlari.length; deneme++) {
      const aday = cicekKonumlari[Math.floor(Math.random() * cicekKonumlari.length)];
      const uzaklik = Math.hypot(aday.x - merkez.x, aday.z - merkez.z);
      if (uzaklik >= az && uzaklik <= cok) return { x: aday.x, z: aday.z };
    }
    return halkada(merkez, az, cok);
  };

  // Kelebekler: 3 renk, renk basina bir cizim cagrisi.
  const renkBasina = dokunmatik ? 5 : 10;
  const suruler = [["#e8912d", "#3a1f0c"], ["#f2eedc", "#55504a"], ["#6f95d6", "#1c2747"]].map(([ana, kenar]) => {
    const harita = kanatDokusu(ana, kenar);
    const geometri = kelebekGeometrisi();
    const faz = new THREE.InstancedBufferAttribute(new Float32Array(renkBasina), 1);
    for (let i = 0; i < renkBasina; i++) faz.setX(i, rasgele(0, Math.PI * 2));
    geometri.setAttribute("faz", faz);
    const malzeme = new THREE.MeshStandardMaterial({ map: harita, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 });
    malzeme.defines.KAR_YOK = 1; // karla kaplanmaz (karortusu.js)
    cirpmaYamasi(malzeme, zamanDegeri);
    const mesh = ornekMesh(geometri, malzeme, renkBasina);
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking, map: harita, alphaTest: 0.5, side: THREE.DoubleSide,
    });
    cirpmaYamasi(mesh.customDepthMaterial, zamanDegeri);
    grup.add(mesh);
    const ogeler = Array.from({ length: renkBasina }, () => ({ yuva: null, evre: rasgele(0, 100), hiz: rasgele(0.7, 1.2) }));
    return { mesh, ogeler };
  });

  // Cekirgeler
  const cekirgeDokusu = dokuUret(64, (ctx, boyut) => {
    ctx.fillStyle = "#77793a";
    ctx.fillRect(0, 0, boyut, boyut);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = ["#4f5426", "#9a9150", "#6b5a2e"][i % 3];
      ctx.fillRect(rasgele(0, boyut), rasgele(0, boyut), 2, 3);
    }
  });
  const cekirgeler = Array.from({ length: dokunmatik ? 12 : 25 }, () => ({ konum: null }));
  const cekirgeMesh = ornekMesh(cekirgeGeometrisi(),
    (() => { const m = new THREE.MeshStandardMaterial({ map: cekirgeDokusu, roughness: 0.75 }); m.defines.KAR_YOK = 1; return m; })(), cekirgeler.length);
  grup.add(cekirgeMesh);

  let oncekiZaman = 0;

  // Kelebegin t anindaki yatay konumu: iki sinusun toplami.
  const rota = (oge, t) => ({
    x: oge.yuva.x + Math.sin(t * 0.55) * 1.5 + Math.sin(t * 1.3 + 2) * 0.5,
    z: oge.yuva.z + Math.cos(t * 0.43) * 1.5 + Math.sin(t * 1.7) * 0.5,
  });

  function guncelle(oyuncuKonumu, zaman) {
    const gecen = Math.min(zaman - oncekiZaman, 0.05);
    oncekiZaman = zaman;
    zamanDegeri.value = zaman;

    for (const { mesh, ogeler } of suruler) {
      ogeler.forEach((oge, i) => {
        if (!oge.yuva) oge.yuva = cicekSec(oyuncuKonumu, 3, 30);
        else if (Math.hypot(oge.yuva.x - oyuncuKonumu.x, oge.yuva.z - oyuncuKonumu.z) > 40) {
          oge.yuva = cicekSec(oyuncuKonumu, 15, 35);
        }
        const t = zaman * oge.hiz + oge.evre;
        const simdi = rota(oge, t), sonra = rota(oge, t + 0.05);
        const boy = 0.9 + Math.sin(t * 0.9) * 0.35 + Math.sin(t * 7) * 0.04;
        yardimci.position.set(simdi.x, yukseklik(simdi.x, simdi.z) + boy, simdi.z);
        yardimci.rotation.set(0, Math.atan2(sonra.x - simdi.x, sonra.z - simdi.z), 0);
        yardimci.updateMatrix();
        mesh.setMatrixAt(i, yardimci.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }

    cekirgeler.forEach((cekirge, i) => {
      const uzak = cekirge.konum &&
        Math.hypot(cekirge.konum.x - oyuncuKonumu.x, cekirge.konum.z - oyuncuKonumu.z) > 22;
      if (!cekirge.konum || uzak) {
        cekirge.konum = halkada(oyuncuKonumu, uzak ? 12 : 2, 20);
        cekirge.yon = rasgele(0, Math.PI * 2);
        cekirge.ziplama = null;
        cekirge.bekle = 0;
      }
      cekirge.bekle -= gecen;
      const dx = cekirge.konum.x - oyuncuKonumu.x, dz = cekirge.konum.z - oyuncuKonumu.z;
      if (!cekirge.ziplama && cekirge.bekle <= 0 && dx * dx + dz * dz < 9) {
        cekirge.yon = Math.atan2(dx, dz) + rasgele(-0.7, 0.7);
        const mesafe = rasgele(0.8, 1.6);
        cekirge.ziplama = {
          bas: cekirge.konum,
          son: { x: kirp(cekirge.konum.x + Math.sin(cekirge.yon) * mesafe), z: kirp(cekirge.konum.z + Math.cos(cekirge.yon) * mesafe) },
          oran: 0,
        };
      }
      let havada = 0, egim = 0;
      const z = cekirge.ziplama;
      if (z) {
        z.oran = Math.min(1, z.oran + gecen / 0.45);
        cekirge.konum = { x: z.bas.x + (z.son.x - z.bas.x) * z.oran, z: z.bas.z + (z.son.z - z.bas.z) * z.oran };
        havada = Math.sin(z.oran * Math.PI) * 0.4;
        egim = -Math.cos(z.oran * Math.PI) * 0.6;
        if (z.oran >= 1) {
          cekirge.ziplama = null;
          cekirge.bekle = rasgele(0.2, 0.8);
        }
      }
      yardimci.position.set(cekirge.konum.x, yukseklik(cekirge.konum.x, cekirge.konum.z) + havada, cekirge.konum.z);
      yardimci.rotation.set(egim, cekirge.yon, 0, "YXZ");
      yardimci.updateMatrix();
      cekirgeMesh.setMatrixAt(i, yardimci.matrix);
      yardimci.rotation.order = "XYZ";
    });
    cekirgeMesh.instanceMatrix.needsUpdate = true;
  }

  return { mesh: grup, guncelle };
}
