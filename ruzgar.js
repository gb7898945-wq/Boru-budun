// ruzgar.js — RÜZGÂRDA TOZ VE YAPRAK (aşama 1.4)
// Çimdeki rüzgârla aynı yönde eser (cim.js: yön (1, 0.35)). Hamle gelince toz yükselir,
// yerdeki kuru yapraklar kalkıp takla atarak savrulur; hamle dinince tekrar yere konar.
// Dış resim yok: toz yumuşak daire olarak gölgelendiricide çizilir, yaprak geometrisi koddan üretilir.
// Kullanım: const ruzgar = ruzgarOlustur(); sahne.add(ruzgar.mesh);
//           her karede: ruzgar.guncelle(kamera.position, saniye, gecenSure, isikGucu);

import * as THREE from "three";
import { yukseklik, bolgeAgirliklari, yolAgirligi } from "./harita.js";
import { pikselOrani } from "./piksel.js";

export const YON = new THREE.Vector2(1, 0.35).normalize(); // cim.js uRuzgarYonu ile aynı (yasamortak.js de okur)
const YARICAP = 28;                                 // oyuncunun çevresinde etkin alan (m)
const YUKARI = new THREE.Vector3(0, 1, 0);

// Fırtına (1.8.5.1): 0 = normal, 1 = tam fırtına. hava.js'ten `firtinaAyarla` ile her karede yazılır; hamle() ve rüzgâr hızı buna bakar,
// böylece rüzgâra bağlı her şey (toz, yaprak, yağmur eğimi, kar savrulması, kül/tezek, çim) kendiliğinden güçlenir.
let firtina = 0;
export function firtinaAyarla(deger) { firtina = Math.min(1, Math.max(0, deger || 0)); }
export function firtinaSeviye() { return firtina; }
export function ruzgarCarpani() { return 1 + 1.7 * firtina; }   // esinti ve hamle hızlarına çarpan (fırtınada 2,7 kat)

function adimli(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

// Hamle şiddeti 0..1: rüzgâr yönünde ilerleyen, ona dik uzanan geniş dalgalar (cim.js'teki hamleyle benzer ritim).
export function hamle(x, z, t) {
  const a = ((x * YON.x + z * YON.y) - t * 3.2) * 0.11;
  const b = (-x * YON.y + z * YON.x) * 0.045;
  const n = 0.5 + 0.25 * Math.sin(a + Math.sin(b * 3 + 1.3) * 1.6) + 0.25 * Math.sin(a * 0.47 + b * 1.9 + 2.0);
  return adimli(0.38 - 0.24 * firtina, 0.72 - 0.30 * firtina, n);   // fırtınada eşikler iner: hamle daha sık, daha geniş ve neredeyse sürekli
}

// Kuru yaprak: sivri uçlu oval, orta damarı çukur, kenarı kalkık (yaklaşık 1 birim boy).
function yaprakGeometrisi() {
  const konum = [], boya = [];
  const damar = [-1, -0.45, 0.15, 0.65, 1].map((t) => [t * 0.5, 0.02 * Math.abs(t)]);
  const genislik = [0, 0.38, 0.48, 0.28, 0];
  const ekle = (p, c) => { konum.push(...p); boya.push(c, c, c); };
  for (const taraf of [1, -1]) {
    for (let k = 0; k < 4; k++) {
      const nokta = (i, kenar) => [damar[i][0], damar[i][1] + (kenar ? 0.09 * genislik[i] : 0), kenar ? taraf * genislik[i] * 0.5 : 0];
      if (k > 0) { ekle(nokta(k, false), 0.6); ekle(nokta(k, true), 1); ekle(nokta(k + 1, false), 0.6); }
      if (k < 3) { ekle(nokta(k + 1, false), 0.6); ekle(nokta(k, true), 1); ekle(nokta(k + 1, true), 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(konum, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(boya, 3));
  g.computeVertexNormals();
  return g;
}

export function ruzgarOlustur() {
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const grup = new THREE.Group();
  grup.userData.tip = "ruzgar";

  // ---------- TOZ ----------
  const tozSayisi = dokunmatik ? 130 : 240;
  const tozKonum = new Float32Array(tozSayisi * 3);
  const tozAlfa = new Float32Array(tozSayisi);
  const tozBoyut = new Float32Array(tozSayisi);
  const tozTohum = new Float32Array(tozSayisi).map(() => Math.random());
  const tozHiz = new Float32Array(tozSayisi * 2);
  const tozBolge = new Float32Array(tozSayisi); // doğduğu yerin toprak oranı (çimde toz az)
  const tozGeo = new THREE.BufferGeometry();
  tozGeo.setAttribute("position", new THREE.BufferAttribute(tozKonum, 3));
  tozGeo.setAttribute("aAlfa", new THREE.BufferAttribute(tozAlfa, 1));
  tozGeo.setAttribute("aBoyut", new THREE.BufferAttribute(tozBoyut, 1));
  tozGeo.setAttribute("aTohum", new THREE.BufferAttribute(tozTohum, 1));
  const tozUniform = { uOlcek: { value: 400 }, uIsik: { value: 1 }, uYaricap: { value: YARICAP } };
  const tozMalzeme = new THREE.ShaderMaterial({
    uniforms: tozUniform, transparent: true, depthWrite: false,
    vertexShader: `
      attribute float aAlfa; attribute float aBoyut; attribute float aTohum;
      uniform float uOlcek; uniform float uYaricap;
      varying float vAlfa; varying float vTohum;
      void main() {
        vTohum = aTohum;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float uzak = length(mv.xyz);
        vAlfa = aAlfa * (1.0 - smoothstep(uYaricap * 0.65, uYaricap, uzak)) * smoothstep(0.6, 2.0, uzak);
        gl_PointSize = min(170.0, aBoyut * uOlcek / max(0.1, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uIsik; varying float vAlfa; varying float vTohum;
      float karma(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float gurultu(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(karma(i), karma(i + vec2(1.0, 0.0)), f.x), mix(karma(i + vec2(0.0, 1.0)), karma(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec2 p = (gl_PointCoord - 0.5) * 2.0;
        float c = cos(vTohum * 6.2832), s = sin(vTohum * 6.2832);
        p = mat2(c, -s, s, c) * p;
        p.y *= 1.35; // hafif yassı: rüzgârla uzayan bulut
        float n = gurultu(p * 2.3 + vTohum * 17.0) * 0.6 + gurultu(p * 5.0 + 3.0) * 0.4;
        float d = length(p) + (n - 0.5) * 1.0;
        float a = 1.0 - smoothstep(0.15, 1.0, d);
        a *= a;
        vec3 renk = vec3(0.6, 0.5, 0.38) * (0.3 + 0.7 * uIsik) * (0.85 + 0.3 * n);
        gl_FragColor = vec4(renk, a * vAlfa);
      }`,
  });
  const toz = new THREE.Points(tozGeo, tozMalzeme);
  toz.frustumCulled = false;
  toz.renderOrder = 3;
  grup.add(toz);

  const bolge = {};
  function tozDogur(i, oyuncu, ilk) {
    for (let deneme = 0; deneme < 6; deneme++) {
      // Rüzgârın estiği yöne göre oyuncunun gerisinde doğar, böylece çevresinden akıp geçer.
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * YARICAP * (ilk ? 1 : 0.95);
      let x = oyuncu.x + Math.cos(a) * r, z = oyuncu.z + Math.sin(a) * r;
      if (!ilk) { x -= YON.x * YARICAP * 0.6; z -= YON.y * YARICAP * 0.6; }
      bolgeAgirliklari(x, z, bolge);
      const toprak = Math.min(1, bolge.ciplak + 0.75 * bolge.kuru + 0.6 * yolAgirligi(x, z) + 0.12);
      if (deneme < 5 && Math.random() > toprak) continue;
      tozKonum[i * 3] = x;
      tozKonum[i * 3 + 1] = yukseklik(x, z) + 0.1 + Math.random() * Math.random() * 1.3;
      tozKonum[i * 3 + 2] = z;
      tozBolge[i] = toprak;
      tozBoyut[i] = 0.9 + Math.random() * 1.6;
      tozHiz[i * 2] = (Math.random() - 0.5) * 0.4;
      tozHiz[i * 2 + 1] = (Math.random() - 0.5) * 0.4;
      return;
    }
  }

  // ---------- YAPRAKLAR ----------
  const yaprakSayisi = dokunmatik ? 22 : 38;
  const yaprakMalzeme = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  yaprakMalzeme.defines.KAR_YOK = 1; // karla kaplanmaz (karortusu.js)
  yaprakMalzeme.onBeforeCompile = (g) => {
    g.fragmentShader = g.fragmentShader.replace("#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\nnormal = normalize(vNormal);"); // arka yüz karanlık kalmasın
  };
  yaprakMalzeme.customProgramCacheKey = () => "ruzgar-yaprak";
  const yaprakMesh = new THREE.InstancedMesh(yaprakGeometrisi(), yaprakMalzeme, yaprakSayisi);
  yaprakMesh.setColorAt(0, new THREE.Color(1, 1, 1));
  yaprakMesh.frustumCulled = false;
  yaprakMesh.receiveShadow = true;
  grup.add(yaprakMesh);

  const tonlar = [0x8f6f3c, 0xa88c4e, 0x77603a, 0xb7a064, 0x6e4a2a].map((c) => new THREE.Color(c));
  const yapraklar = Array.from({ length: yaprakSayisi }, () => ({
    konum: new THREE.Vector3(), hiz: new THREE.Vector3(), donus: new THREE.Quaternion(),
    donusEkseni: new THREE.Vector3(), donusHizi: 0, ucus: 0, boy: 0.1,
  }));

  function yaprakDogur(y, oyuncu, ilk) {
    const a = Math.random() * Math.PI * 2, r = (ilk ? 3 : 14) + Math.random() * (YARICAP - (ilk ? 6 : 16));
    let x = oyuncu.x + Math.cos(a) * r, z = oyuncu.z + Math.sin(a) * r;
    if (!ilk) { x -= YON.x * 10; z -= YON.y * 10; }
    y.konum.set(x, yukseklik(x, z) + 0.03, z);
    y.hiz.set(0, 0, 0);
    y.donus.setFromAxisAngle(YUKARI, Math.random() * Math.PI * 2);
    y.ucus = 0;
    y.boy = 0.08 + Math.random() * 0.07;
    yaprakMesh.setColorAt(yapraklar.indexOf(y), tonlar[Math.floor(Math.random() * tonlar.length)].clone().multiplyScalar(0.85 + Math.random() * 0.3));
  }

  const m = new THREE.Matrix4(), olcek = new THREE.Vector3(), dq = new THREE.Quaternion();
  let hazir = false;

  return {
    mesh: grup,
    // islak (isteğe bağlı, 0-1; islak.js seviyesi): ıslak toprak toz kaldırmaz (1.8.5.1: fırtına yağmurla gelir, havada toz bulutu olmasın)
    guncelle(oyuncu, simdi, gecen, isik = 1, islak = 0) {
      gecen = Math.min(gecen || 0.016, 0.05);
      if (!hazir) {
        for (let i = 0; i < tozSayisi; i++) tozDogur(i, oyuncu, true);
        for (const y of yapraklar) yaprakDogur(y, oyuncu, true);
        yaprakMesh.instanceColor.needsUpdate = true;
        hazir = true;
      }
      tozUniform.uOlcek.value = innerHeight * pikselOrani() * 0.5;
      tozUniform.uIsik.value = Math.max(0.2, isik);
      const kuruluk = 1 - adimli(0.08, 0.5, islak);

      // Toz: temel esinti + hamlede güçlü sürüklenme, hafif yükselme.
      for (let i = 0; i < tozSayisi; i++) {
        const x = tozKonum[i * 3], z = tozKonum[i * 3 + 2];
        const tdx = x - oyuncu.x, tdz = z - oyuncu.z; // fps-6: Math.hypot yerine sqrt (aynı sonuç, her parçacık için çok daha hızlı)
        if (Math.sqrt(tdx * tdx + tdz * tdz) > YARICAP) { tozDogur(i, oyuncu, false); continue; }
        const h = hamle(x, z, simdi);
        const hiz = (0.5 + h * 5.2) * ruzgarCarpani();
        tozKonum[i * 3] += (YON.x * hiz + tozHiz[i * 2]) * gecen;
        tozKonum[i * 3 + 2] += (YON.y * hiz + tozHiz[i * 2 + 1]) * gecen;
        const zemin = yukseklik(x, z) + 0.1;
        tozKonum[i * 3 + 1] += ((h * 0.6 - 0.12) + Math.sin(simdi * 1.3 + i) * 0.15) * gecen;
        if (tozKonum[i * 3 + 1] < zemin) tozKonum[i * 3 + 1] = zemin;
        if (tozKonum[i * 3 + 1] > zemin + 1.8) tozKonum[i * 3 + 1] -= 0.5 * gecen;
        tozAlfa[i] = tozBolge[i] * (0.12 + 0.7 * h) * kuruluk;
      }
      tozGeo.attributes.position.needsUpdate = true;
      tozGeo.attributes.aAlfa.needsUpdate = true;
      tozGeo.attributes.aBoyut.needsUpdate = true;

      // Yapraklar: hamlede kalkar, takla atarak savrulur, sönünce konar.
      yapraklar.forEach((y, i) => {
        const p = y.konum;
        const ydx = p.x - oyuncu.x, ydz = p.z - oyuncu.z;
        if (Math.sqrt(ydx * ydx + ydz * ydz) > YARICAP) {
          yaprakDogur(y, oyuncu, false);
          yaprakMesh.instanceColor.needsUpdate = true;
        }
        const h = hamle(p.x, p.z, simdi);
        const zemin = yukseklik(p.x, p.z) + 0.03;
        if (y.ucus <= 0) {
          if (h > 0.7 && Math.random() < gecen * 1.2 * (1 + 1.5 * firtina)) {
            y.ucus = 1.2 + Math.random() * 3;
            y.hiz.set(YON.x * 2, 1.4 + Math.random() * 1.6, YON.y * 2);
            y.donusEkseni.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
            y.donusHizi = 4 + Math.random() * 8;
          }
        } else {
          y.ucus -= gecen;
          const hedef = (1.5 + h * 7.5) * ruzgarCarpani();
          y.hiz.x += (YON.x * hedef - y.hiz.x) * Math.min(1, gecen * 2.2);
          y.hiz.z += (YON.y * hedef - y.hiz.z) * Math.min(1, gecen * 2.2);
          y.hiz.y -= 5.5 * gecen;
          p.addScaledVector(y.hiz, gecen);
          dq.setFromAxisAngle(y.donusEkseni, y.donusHizi * gecen);
          y.donus.premultiply(dq);
          if (p.y <= zemin) {
            p.y = zemin;
            if (y.ucus > 0 && h > 0.35) y.hiz.y = 1.0 + Math.random() * 1.6; // zıplayarak devam
            else {
              // Konar: yan yatık bırakmadan yere yayılır.
              y.ucus = 0; y.hiz.set(0, 0, 0);
              const yon = new THREE.Vector3(1, 0, 0).applyQuaternion(y.donus); yon.y = 0;
              y.donus.setFromAxisAngle(YUKARI, Math.atan2(-yon.z, yon.x));
            }
          }
        }
        if (y.ucus <= 0) p.y = zemin + 0.005;
        m.compose(p, y.donus, olcek.setScalar(y.boy));
        yaprakMesh.setMatrixAt(i, m);
      });
      yaprakMesh.instanceMatrix.needsUpdate = true;
    },
  };
}
