// yasamortak.js — YAŞAM İZLERİ İÇİN ORTAK PARÇALAR (aşama 1.6.7)
// kul.js (kül yığınları) ve tezek.js (tezek yığınları) bu dosyayı kullanır:
//   zemin(x, z)                  -> çizilen arazi üçgeninin yüksekliği (nesneler zemine tam otursun)
//   ruzgarDurumu(x, z, t, hedef) -> ruzgar.js'teki hamleyle aynı rüzgâr: { guc 0-1, hiz m/sn, vx, vz }
//   tozBulutuOlustur(kapasite)   -> yumuşak toz/kül/ufalanma bulutları (rüzgârla sürüklenen, solan parçacıklar)
//   parcaHavuzu({...})           -> tek InstancedMesh üzerinde basit fizikli parçalar (düşer, yuvarlanır, yere konar)
// Dış resim yok; toz yumuşak daire olarak gölgelendiricide çizilir.

import * as THREE from "three";
import { yukseklik } from "./harita.js";
import { pikselOrani } from "./piksel.js";
import { hamle, YON, ruzgarCarpani } from "./ruzgar.js";

const ARAZI_YARI = 150, KARE = 1.875; // harita.js / dunya.js köşe aralığı (kalinti.js ile aynı)

const kose = (i, j) => yukseklik(i * KARE - ARAZI_YARI, j * KARE - ARAZI_YARI);

// Çizilen arazi üçgeninin yüksekliği.
export function zemin(x, z) {
  const gx = (x + ARAZI_YARI) / KARE, gz = (z + ARAZI_YARI) / KARE;
  const ix = Math.floor(gx), iz = Math.floor(gz), u = gx - ix, v = gz - iz;
  const b = kose(ix, iz + 1), d = kose(ix + 1, iz);
  if (u + v <= 1) {
    const a = kose(ix, iz);
    return a + (d - a) * u + (b - a) * v;
  }
  const c = kose(ix + 1, iz + 1);
  return c + (b - c) * (1 - u) + (d - c) * (1 - v);
}

export function duzgun(alt, ust, t) {
  const k = Math.min(1, Math.max(0, (t - alt) / (ust - alt)));
  return k * k * (3 - 2 * k);
}

// Rüzgâr: hamle (0-1) ruzgar.js'teki dalgayla birebir aynıdır; hız esinti + hamle.
export function ruzgarDurumu(x, z, t, hedef) {
  const g = hamle(x, z, t);
  const hiz = (0.5 + 6.0 * g) * ruzgarCarpani();   // 1.8.5.1: fırtınada daha hızlı
  hedef.guc = g;
  hedef.hiz = hiz;
  hedef.vx = YON.x * hiz;
  hedef.vz = YON.y * hiz;
  return hedef;
}

// ---------------------------------------------------------------- TOZ BULUTU
// Yumuşak, kenarı düzensiz toz kabarcıkları: doğar, rüzgârla sürüklenir, büyür, solar.
export function tozBulutuOlustur(kapasite = 200, gorusAcisi = 60) {
  const konum = new Float32Array(kapasite * 3);
  const boyutA = new Float32Array(kapasite);
  const alfaA = new Float32Array(kapasite);
  const renkA = new Float32Array(kapasite * 3);
  const tohumA = new Float32Array(kapasite).map(() => Math.random());
  const hiz = new Float32Array(kapasite * 3);
  const yas = new Float32Array(kapasite), omur = new Float32Array(kapasite);
  const boyut0 = new Float32Array(kapasite), buyume = new Float32Array(kapasite), alfa0 = new Float32Array(kapasite);
  const kaldirma = new Float32Array(kapasite), duyar = new Float32Array(kapasite);

  const geo = new THREE.BufferGeometry();
  const nitelik = (dizi, adet, ad) => {
    const n = new THREE.BufferAttribute(dizi, adet);
    n.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(ad, n);
    return n;
  };
  const konumN = nitelik(konum, 3, "position");
  const boyutN = nitelik(boyutA, 1, "aBoyut");
  const alfaN = nitelik(alfaA, 1, "aAlfa");
  const renkN = nitelik(renkA, 3, "aRenk");
  geo.setAttribute("aTohum", new THREE.BufferAttribute(tohumA, 1));

  const uniformlar = { uOlcek: { value: 600 }, uIsik: { value: 1 } };
  const malzeme = new THREE.ShaderMaterial({
    uniforms: uniformlar, transparent: true, depthWrite: false,
    vertexShader: `
      attribute float aBoyut; attribute float aAlfa; attribute vec3 aRenk; attribute float aTohum;
      uniform float uOlcek;
      varying float vAlfa; varying vec3 vRenk; varying float vTohum;
      void main() {
        vAlfa = aAlfa; vRenk = aRenk; vTohum = aTohum;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = min(220.0, aBoyut * uOlcek / max(0.2, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uIsik; varying float vAlfa; varying vec3 vRenk; varying float vTohum;
      float karma(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float gurultu(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(karma(i), karma(i + vec2(1.0, 0.0)), f.x), mix(karma(i + vec2(0.0, 1.0)), karma(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec2 p = (gl_PointCoord - 0.5) * 2.0;
        float c = cos(vTohum * 6.2832), s = sin(vTohum * 6.2832);
        p = mat2(c, -s, s, c) * p;
        float n = gurultu(p * 2.6 + vTohum * 13.0) * 0.6 + gurultu(p * 6.0 + 5.0) * 0.4;
        float d = length(p) + (n - 0.5) * 0.9;
        float a = 1.0 - smoothstep(0.1, 1.0, d);
        a *= a;
        gl_FragColor = vec4(vRenk * (0.3 + 0.7 * uIsik) * (0.88 + 0.24 * n), a * vAlfa);
        #include <colorspace_fragment>
      }`,
  });
  const noktalar = new THREE.Points(geo, malzeme);
  noktalar.frustumCulled = false;
  noktalar.renderOrder = 4;

  let imlec = 0;
  const ruz = { guc: 0, hiz: 0, vx: 0, vz: 0 };

  return {
    mesh: noktalar,
    // renk: THREE.Color (doğrusal). kaldirmaDeger: yukarı süzülme; duyarlilik: rüzgârın sürükleme payı (0-1).
    yay(x, y, z, vx, vy, vz, boyut, buyumeHizi, alfa, omurSure, renk, kaldirmaDeger = 0.3, duyarlilik = 0.8) {
      const i = imlec;
      imlec = (imlec + 1) % kapasite;
      konum[i * 3] = x; konum[i * 3 + 1] = y; konum[i * 3 + 2] = z;
      hiz[i * 3] = vx; hiz[i * 3 + 1] = vy; hiz[i * 3 + 2] = vz;
      renkA[i * 3] = renk.r; renkA[i * 3 + 1] = renk.g; renkA[i * 3 + 2] = renk.b;
      boyut0[i] = boyut; buyume[i] = buyumeHizi; alfa0[i] = alfa;
      yas[i] = 0; omur[i] = omurSure; kaldirma[i] = kaldirmaDeger; duyar[i] = duyarlilik;
      boyutA[i] = 0; alfaA[i] = 0;
    },
    guncelle(gecen, simdi, isik = 1) {
      uniformlar.uOlcek.value = innerHeight * pikselOrani() * 0.5 / Math.tan((gorusAcisi * Math.PI) / 360);
      uniformlar.uIsik.value = Math.max(0.2, isik);
      for (let i = 0; i < kapasite; i++) {
        if (omur[i] <= 0) continue;
        yas[i] += gecen;
        if (yas[i] >= omur[i]) { omur[i] = 0; alfaA[i] = 0; boyutA[i] = 0; continue; }
        const ix = i * 3;
        ruzgarDurumu(konum[ix], konum[ix + 2], simdi, ruz);
        const k = Math.min(1, 1.8 * gecen);
        hiz[ix] += (ruz.vx * duyar[i] - hiz[ix]) * k;
        hiz[ix + 2] += (ruz.vz * duyar[i] - hiz[ix + 2]) * k;
        hiz[ix + 1] += (kaldirma[i] - hiz[ix + 1]) * Math.min(1, 1.2 * gecen);
        konum[ix] += hiz[ix] * gecen; konum[ix + 1] += hiz[ix + 1] * gecen; konum[ix + 2] += hiz[ix + 2] * gecen;
        const o = yas[i] / omur[i];
        boyutA[i] = boyut0[i] + buyume[i] * yas[i];
        alfaA[i] = alfa0[i] * Math.min(1, yas[i] / 0.12) * Math.pow(1 - o, 1.4);
      }
      konumN.needsUpdate = boyutN.needsUpdate = alfaN.needsUpdate = renkN.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- PARÇA HAVUZU
// Tek InstancedMesh: her parçanın konumu, hızı, dönüşü, ölçeği ve durumu dizilerde tutulur.
// Durumlar: 0 boş, 1 yığında (sabit), 2 uçuyor/yuvarlanıyor, 3 yerde (sabit).
// Sabit parçalar hiç hesaplanmaz; yalnız "uyandırılan" parçalar her karede güncellenir.
//   ortam.hiz(i, dt, V)            -> o parçanın hızını (yerçekimi, rüzgâr...) günceller
//   ortam.yuzey(x, z)              -> o noktada parçanın üstüne konacağı yüzey yüksekliği
//   ortam.carpti(i, hiz, vy)       -> (isteğe bağlı) yüzeye çarpınca; true dönerse parça kaldırılmıştır
//   ortam.yerlesti(i)              -> (isteğe bağlı) durup yere konunca
//   ortam.sekmeEsigi, ortam.surtunme -> sekme sınır hızı (m/sn), yerdeki sürtünme
//   ortam.sekme (0.28), ortam.yatayKorunum (0.55), ortam.duruHizi (0.12) -> (isteğe bağlı) sekme sertliği, sekmede yatay hızın korunan payı, durup konma hızı
export function parcaHavuzu({ geometri, malzeme, kapasite, golge = false }) {
  const mesh = new THREE.InstancedMesh(geometri, malzeme, kapasite);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; // parçalar dağıldıkça sınır küresi bayatlar
  mesh.castShadow = golge;
  mesh.receiveShadow = true;

  const durum = new Uint8Array(kapasite);
  const P = new Float32Array(kapasite * 3), V = new Float32Array(kapasite * 3), W = new Float32Array(kapasite * 3);
  const S = new Float32Array(kapasite * 3), Q = new Float32Array(kapasite * 4);
  const etiket = new Int32Array(kapasite).fill(-1);   // kullanıcının kendi verisi (yığın no vb.)
  const ucanSira = new Int32Array(kapasite).fill(-1);
  const ucanlar = [];

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), dq = new THREE.Quaternion();
  const p = new THREE.Vector3(), s = new THREE.Vector3(), eksen = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  const bos = new THREE.Matrix4().makeScale(0, 0, 0);
  const beyaz = new THREE.Color(1, 1, 1);
  for (let i = 0; i < kapasite; i++) {
    mesh.setMatrixAt(i, bos);
    mesh.setColorAt(i, beyaz);
    Q[i * 4 + 3] = 1;
  }
  let imlec = 0;

  function yaz(i) {
    p.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    q.set(Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]);
    s.set(S[i * 3], S[i * 3 + 1], S[i * 3 + 2]);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
    mesh.instanceMatrix.needsUpdate = true;
  }
  function ucanlaraEkle(i) {
    if (ucanSira[i] >= 0) return;
    ucanSira[i] = ucanlar.length;
    ucanlar.push(i);
  }
  function ucanlardanCikar(i) {
    const k = ucanSira[i];
    if (k < 0) return;
    const son = ucanlar.pop();
    if (son !== i) { ucanlar[k] = son; ucanSira[son] = k; }
    ucanSira[i] = -1;
  }
  function yatayYap(i) {
    q.set(Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]);
    euler.setFromQuaternion(q, "YXZ");
    q.setFromEuler(euler.set(0, euler.y, 0));
    Q[i * 4] = q.x; Q[i * 4 + 1] = q.y; Q[i * 4 + 2] = q.z; Q[i * 4 + 3] = q.w;
  }

  return {
    mesh, durum, P, V, W, S, Q, etiket, kapasite, yaz,
    ucanSayisi: () => ucanlar.length,
    // Parçayı yerleştirir. d: 1 yığında, 3 yerde.
    koy(i, x, y, z, kuat, sx, sy, sz, renk, d = 1) {
      ucanlardanCikar(i);
      durum[i] = d;
      P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
      V[i * 3] = V[i * 3 + 1] = V[i * 3 + 2] = 0;
      W[i * 3] = W[i * 3 + 1] = W[i * 3 + 2] = 0;
      Q[i * 4] = kuat.x; Q[i * 4 + 1] = kuat.y; Q[i * 4 + 2] = kuat.z; Q[i * 4 + 3] = kuat.w;
      S[i * 3] = sx; S[i * 3 + 1] = sy; S[i * 3 + 2] = sz;
      if (renk) { mesh.setColorAt(i, renk); mesh.instanceColor.needsUpdate = true; }
      yaz(i);
    },
    // Halkada sıradaki (en eski) yuvayı verir; havuz doluysa en eski parça yerine geçer.
    yeni() {
      const i = imlec;
      imlec = (imlec + 1) % kapasite;
      ucanlardanCikar(i);
      return i;
    },
    uyandir(i, vx, vy, vz, wx = 0, wy = 0, wz = 0) {
      durum[i] = 2;
      V[i * 3] = vx; V[i * 3 + 1] = vy; V[i * 3 + 2] = vz;
      W[i * 3] = wx; W[i * 3 + 1] = wy; W[i * 3 + 2] = wz;
      ucanlaraEkle(i);
    },
    sil(i) {
      durum[i] = 0;
      ucanlardanCikar(i);
      S[i * 3] = S[i * 3 + 1] = S[i * 3 + 2] = 0;
      mesh.setMatrixAt(i, bos);
      mesh.instanceMatrix.needsUpdate = true;
    },
    guncelle(gecen, ortam) {
      const esik = ortam.sekmeEsigi ?? 0.9, surtunme = ortam.surtunme ?? 6;
      const sekme = ortam.sekme ?? 0.28, yatayKorunum = ortam.yatayKorunum ?? 0.55, duruHizi = ortam.duruHizi ?? 0.12;
      for (let n = ucanlar.length - 1; n >= 0; n--) {
        const i = ucanlar[n], ix = i * 3;
        ortam.hiz(i, gecen, V);
        P[ix] += V[ix] * gecen; P[ix + 1] += V[ix + 1] * gecen; P[ix + 2] += V[ix + 2] * gecen;

        const wx = W[ix], wy = W[ix + 1], wz = W[ix + 2];
        const w = Math.hypot(wx, wy, wz);
        if (w > 1e-4) {
          eksen.set(wx / w, wy / w, wz / w);
          dq.setFromAxisAngle(eksen, w * gecen);
          q.set(Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]).premultiply(dq);
          Q[i * 4] = q.x; Q[i * 4 + 1] = q.y; Q[i * 4 + 2] = q.z; Q[i * 4 + 3] = q.w;
        }

        const yuz = ortam.yuzey(P[ix], P[ix + 2]);
        const alt = S[ix + 1] * 0.5;
        if (P[ix + 1] - alt <= yuz) {
          const vy = V[ix + 1];
          const hizB = Math.hypot(V[ix], vy, V[ix + 2]);
          if (ortam.carpti && ortam.carpti(i, hizB, vy) === true) continue;
          P[ix + 1] = yuz + alt;
          if (-vy > esik) {
            V[ix + 1] = -vy * sekme; V[ix] *= yatayKorunum; V[ix + 2] *= yatayKorunum;
            W[ix] *= 0.5; W[ix + 1] *= 0.5; W[ix + 2] *= 0.5;
          } else {
            V[ix + 1] = 0;
            const sd = Math.max(0, 1 - surtunme * gecen);
            V[ix] *= sd; V[ix + 2] *= sd; W[ix] *= sd; W[ix + 1] *= sd; W[ix + 2] *= sd;
            if (Math.hypot(V[ix], V[ix + 2]) < duruHizi) {
              durum[i] = 3;
              V[ix] = V[ix + 1] = V[ix + 2] = 0; W[ix] = W[ix + 1] = W[ix + 2] = 0;
              yatayYap(i);
              ucanlardanCikar(i);
              yaz(i);
              if (ortam.yerlesti) ortam.yerlesti(i);
              continue;
            }
          }
        }
        yaz(i);
      }
    },
  };
}

// ---------------------------------------------------------------- KESEK GEOMETRİSİ
// Düzensiz, köşeli, yassı parça (kırık tezek, kömür parçası): bozulmuş 20 yüzlü, her yüz kendi rengiyle.
// Birim yarıçap; ölçek örnek (instance) başına verilir.
export function kesekGeometrisi({ tohum, yassi = 0.6, acik, koyu, titrek = 0.28 }) {
  const g = new THREE.IcosahedronGeometry(1, 0);
  const konum = g.attributes.position;
  const karma = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + tohum) * 43758.5453; return n - Math.floor(n); };
  for (let i = 0; i < konum.count; i++) {
    const x = konum.getX(i), y = konum.getY(i), z = konum.getZ(i);
    const k = 1 + (karma(x, y, z) - 0.5) * 2 * titrek;
    konum.setXYZ(i, x * k, y * k * yassi, z * k);
  }
  g.computeVertexNormals(); // indekssiz olduğu için yüz normalleri (köşeli görünüm)
  const boya = new Float32Array(konum.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < konum.count; i += 3) {
    c.copy(acik).lerp(koyu, karma(i, tohum, 3.3));
    for (let k = 0; k < 3; k++) { boya[(i + k) * 3] = c.r; boya[(i + k) * 3 + 1] = c.g; boya[(i + k) * 3 + 2] = c.b; }
  }
  g.setAttribute("color", new THREE.BufferAttribute(boya, 3));
  return g;
}

// Döngüye girebilen (kenarları birbirine uyan) değer gürültüsü: doku üretiminde.
export function tilGurultu(x, y, per) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const ux = x - x0, uy = y - y0;
  const sx = ux * ux * (3 - 2 * ux), sy = uy * uy * (3 - 2 * uy);
  const h = (i, j) => {
    const a = ((i % per) + per) % per, b = ((j % per) + per) % per;
    const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const a = h(x0, y0), b = h(x0 + 1, y0), c = h(x0, y0 + 1), d = h(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
