// gokyuzu.js — gökyüzü ve gün döngüsü (1.3): güneş/ay, yıldızlar, ışık ve sis rengi.
import * as THREE from "three";
import { SIS_ISLEVI, ufukGoruntuRengi } from "./sis.js";

const GUN_SURESI = 720; // bir tam gün (saniye). Büyütürsen gün uzar.

// saat, gök tepe rengi, ufuk rengi, ışık rengi, ışık gücü, dolgu gücü
const ANAHTARLAR = [
  [0,    0x050a18, 0x121c30, 0x9fb6e8, 0.35, 0.22],
  [4.5,  0x0a1228, 0x1d2942, 0x9fb6e8, 0.25, 0.22],
  [6,    0x45679c, 0xe79a6b, 0xffb070, 0.8,  0.35],
  [8,    0x5b93cf, 0xb5cfe0, 0xffe4bd, 1.8,  0.55],
  [12,   0x4a86cc, 0x9fc2dc, 0xfff4e0, 2.4,  0.65],
  [17,   0x5489c4, 0xc3cbd0, 0xffdfae, 1.9,  0.55],
  [19,   0x3a4f86, 0xe8875a, 0xff9552, 0.8,  0.35],
  [20.5, 0x0a1228, 0x1d2942, 0x9fb6e8, 0.25, 0.22],
  [24,   0x050a18, 0x121c30, 0x9fb6e8, 0.35, 0.22],
];

export function gokyuzuOlustur({ sahne, gunes, dolguIsik, gunesYonu, gunesUzakligi }) {
  let saat = 10;
  const tepe = new THREE.Color(), ufuk = new THREE.Color(), gecici = new THREE.Color();
  const sisGoruntu = new THREE.Color(); // sis/ufuk rengi, ekranda görünen (sRGB) değerle; sis.js ile aynı hesap
  const isikYonu = new THREE.Vector3();
  const u = {
    uTepe: { value: tepe }, uUfuk: { value: ufuk },
    uDisk: { value: new THREE.Color() }, uYon: { value: isikYonu }, uYildiz: { value: 0 }, uSis: { value: sisGoruntu },
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(500, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `
        varying vec3 vYon;
        void main() {
          vYon = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uTepe, uUfuk, uDisk, uYon, uSis;
        uniform float uYildiz;
        varying vec3 vYon;
        ${SIS_ISLEVI}
        void main() {
          vec3 d = normalize(vYon);
          float yukselis = pow(clamp(d.y, 0.0, 1.0), 0.6);
          vec3 renk = mix(uUfuk, uTepe, yukselis);
          float a = max(dot(d, uYon), 0.0);
          renk += uDisk * (smoothstep(0.9994, 0.9997, a) * 3.0 + pow(a, 64.0) * 0.25);
          vec3 h = floor(d * 220.0);
          float r = fract(sin(dot(h, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          renk += vec3(step(0.997, r) * uYildiz * smoothstep(0.02, 0.25, d.y));
          gl_FragColor = vec4(renk, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          // Ufuk bandinda sis ile ayni sicak/soguk carpan ve gunes parlamasi (dikissiz gecis); yukari cikinca soner.
          gl_FragColor.rgb = gl_FragColor.rgb * mix(sisCarpani(d, uYon.xz, uSis), vec3(1.0), yukselis)
            + sisParlama(d, uYon, uSis) * (1.0 - yukselis);
        }`,
    })
  );
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;

  // Deneme düğmesi: saati 3 saat ileri alır.
  const dugme = document.createElement("button");
  dugme.style.cssText = "position:fixed;right:12px;top:calc(12px + env(safe-area-inset-top,0px));z-index:12;" +
    "padding:8px 12px;border:0;border-radius:10px;background:rgba(0,0,0,.45);color:#fff;font:14px system-ui,sans-serif";
  dugme.addEventListener("click", () => { saat = (saat + 3) % 24; });
  document.body.appendChild(dugme);

  function guncelle(konum, gecen) {
    saat = (saat + Math.min(gecen, 0.1) * 24 / GUN_SURESI) % 24;
    let i = 0;
    while (saat >= ANAHTARLAR[i + 1][0]) i++;
    const a = ANAHTARLAR[i], b = ANAHTARLAR[i + 1];
    const t = (saat - a[0]) / (b[0] - a[0]);
    const sayi = (k) => a[k] + (b[k] - a[k]) * t;
    const renk = (hedef, k) => hedef.setHex(a[k]).lerp(gecici.setHex(b[k]), t);

    renk(tepe, 1);
    renk(ufuk, 2);
    renk(gunes.color, 3);
    gunes.intensity = sayi(4);
    dolguIsik.intensity = sayi(5);
    dolguIsik.color.copy(tepe).lerp(gecici.setHex(0xffffff), 0.45);
    // Sis rengi = gökyüzü ufkunun ekranda görünen rengi (ton eşlemeden sonra uygulandığı için bu hesap gerekli).
    ufukGoruntuRengi(ufuk, sahne.fog.color);
    sisGoruntu.copy(sahne.fog.color).convertLinearToSRGB();
    sahne.background.copy(ufuk);

    // Güneş 06:00'da doğar, 18:00'i biraz geçe batar; gece aynı ışık ay olur.
    const gunduz = saat >= 5.5 && saat < 19.5;
    const aci = gunduz ? ((saat - 5.5) / 14) * Math.PI : (((saat - 19.5 + 24) % 24) / 10) * Math.PI;
    gunesYonu.set(Math.cos(aci), Math.max(0.12, Math.sin(aci) * 0.9), 0.35).normalize();
    // Güneşin yatay yönü sis shader'ına near/far üzerinden gider (bkz. sis.js dosya başı).
    sahne.fog.near = gunesYonu.x;
    sahne.fog.far = gunesYonu.z;
    // Doğuş/batışta ışık kısılır: güneş-ay değişimi sıçramasın.
    gunes.intensity *= Math.min(1, 0.15 + Math.sin(aci) * 3);
    gunesUzakligi.copy(gunesYonu).multiplyScalar(115);
    isikYonu.copy(gunesYonu);
    u.uDisk.value.copy(gunes.color).multiplyScalar(gunduz ? 1 : 0.6);
    u.uYildiz.value = THREE.MathUtils.clamp((0.6 - gunes.intensity) * 3, 0, 1) * (gunduz ? 0 : 1);
    mesh.position.copy(konum);
    dugme.textContent = "🕒 " + String(Math.floor(saat)).padStart(2, "0") + ":" +
      String(Math.floor((saat % 1) * 60)).padStart(2, "0");
  }

  return { mesh, guncelle, isikGucu: () => (saat >= 5.5 && saat < 19.5 ? Math.min(1, gunes.intensity / 2) : 0) };
}
