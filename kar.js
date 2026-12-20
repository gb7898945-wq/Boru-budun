// kar.js — KAR YAĞIŞI (aşama 1.8.4.1)
// Oyuncunun çevresinde (32 x 32 m, 14 m yükseklikte) kendini tekrar eden bir kutu içinde yavaşça düşen kar taneleri.
// Yağmurdan farkları: tane küçük yumuşak bir yuvarlaktır (şerit değil); yavaş düşer (~1 m/sn); her tane kendi fazıyla
// yanlara savrulur (sin/cos), rüzgârda (ruzgar.js `YON`, `hamle`) toplu olarak sürüklenir; hızları ve boyları birbirinden farklıdır.
// Taneler sahnedeki katı nesnelerin ve arazinin ARKASINDA kalır (derinlik sınaması). Zemine birikme 1.8.4.2'de yapılır.
// Yağış şiddeti hava.js'ten gelir (`hava.kar()`, 0-1): şiddet arttıkça gösterilen tane sayısı artar (her tanenin kendi eşiği vardır).
// Rastgelelik: her tane kutunun tepesinden yeniden başladığında yeni bir yatay konum seçer (aynı çizgide tekrar tekrar düşmez, bkz. yagmur.js).
// Renk: sis rengi ile beyaz arası (kar gündüz parlak, gece sönük).
// Dikkat: shader içine ASCII dışı karakter (Türkçe harf) yazılmaz, yorumlar bile ASCII olmalıdır.
// Kullanım: const kar = karOlustur({ olusturucu, kamera, hava, sisRengi, isikGucu }); sahne.add(kar.mesh);
//           her karede (gokyuzu.guncelle'den SONRA): kar.guncelle(kamera.position, saniye, gecenSure);

import * as THREE from "three";
import { YON, hamle, ruzgarCarpani } from "./ruzgar.js";

// Ayarlar (telefonda denerken buradan oynanır)
export const KAR_AYAR = {
  tane: 3600, // masaüstü: kutudaki en çok tane
  taneDokunmatik: 2200, // dokunmatik cihaz
  kutuYatay: 32, // kutunun yatay kenarı (m); oyuncu ortada
  kutuDikey: 14, // kutunun yüksekliği (m)
  yukseltme: 2, // kutunun merkezi kameradan bu kadar yukarıda (m)
  dusmeHizi: 1.15, // m/sn (gerçek kar 0,5-1,5)
  boy: 0.024, // tane çapı (m); ortalama, her tane 0,6-1,4 katı
  enAzPiksel: 1.7, // tanenin ekranda en az çapı (piksel): uzakta kaybolmaz, incelip silikleşir
  alfa: 0.9, // en yakın tanelerin en çok opaklığı
  savrulma: 0.32, // tanenin yanlara savrulma genliği (m)
  ruzgarEn: 0.45, // yatay sürüklenme (m/sn): hamle yokken
  ruzgarEnCok: 2.6, // ... hamle en güçlüyken
  aciklik: 0.6, // renk, sis rengi ile beyaz arasında bu oranda açılır
};

const BEYAZ = new THREE.Color(1, 1, 1);

const KOSE_SHADER = /* glsl */ `
uniform vec3 uKamera;
uniform vec3 uKutu;
uniform float uDusme, uZaman, uBoy, uPiksel, uYogunluk, uAlfa, uYukseltme, uSavrulma;
uniform vec2 uSurukle;
attribute vec3 aBaz;
attribute vec2 aRast;
varying float vAlfa;
varying vec2 vUV;
void main() {
  vUV = position.xy;
  vAlfa = 0.0;
  // Bu tanenin kendi esigi: yagis siddeti dusukse bir kismi hic gorunmez
  if (aRast.y > uYogunluk) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float hizK = 0.7 + 0.6 * aRast.x;
  vec3 p = aBaz * uKutu;
  p.y -= uDusme * hizK;
  p.xz += uSurukle;
  // Her tane kutunun tepesinden yeniden basladiginda yeni bir yatay konum secer; tur sayisi mod() sarmasiyla ayni sinirdan sayilir.
  float tur = floor((p.y - uKamera.y) / uKutu.y);
  vec2 turTohum = vec2(tur + aRast.x * 53.0, aBaz.x * 127.1 + aBaz.z * 311.7);
  vec2 turRast = fract(sin(vec2(dot(turTohum, vec2(12.9898, 78.233)), dot(turTohum, vec2(39.3460, 11.135)))) * 43758.5453);
  p.xz += turRast * uKutu.xz;
  // Yanlara savrulma: her tanenin kendi fazi ve hizi
  float faz = uZaman * (0.6 + 0.8 * aRast.x) + aRast.y * 40.0 + aBaz.x * 20.0;
  p.x += sin(faz) * uSavrulma;
  p.z += cos(faz * 0.83 + 1.3) * uSavrulma;
  // Kutu dunyada sabit ve kendini tekrar eder; kameranin cevresinde ortalanir
  vec3 gor = mod(p - uKamera, uKutu) - 0.5 * uKutu;
  float yatay = length(gor.xz) / (0.5 * uKutu.x);
  vec3 merkez = uKamera + gor + vec3(0.0, uYukseltme, 0.0);
  vec4 vm = viewMatrix * vec4(merkez, 1.0);
  float derin = max(-vm.z, 0.01);
  float boy = uBoy * (0.6 + 0.8 * aRast.x);
  float w = max(boy, derin * uPiksel);
  vm.xy += position.xy * (w * 0.5);
  gl_Position = projectionMatrix * vm;
  float solma = 1.0 - smoothstep(0.5, 1.0, yatay);
  float dikey = 1.0 - smoothstep(0.7, 1.0, abs(gor.y) / (0.5 * uKutu.y));
  float yakin = smoothstep(0.3, 1.0, derin);
  float incelik = clamp(boy / w, 0.25, 1.0);
  vAlfa = uAlfa * solma * dikey * yakin * incelik * (0.75 + 0.25 * aRast.x);
}`;

const PARCA_SHADER = /* glsl */ `
uniform vec3 uRenk;
varying float vAlfa;
varying vec2 vUV;
void main() {
  float a = (1.0 - smoothstep(0.35, 1.0, length(vUV))) * vAlfa;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uRenk, a);
  #include <colorspace_fragment>
}`;

export function karOlustur({ olusturucu, kamera, hava, sisRengi, isikGucu }) {
  const a = KAR_AYAR;
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const sayi = dokunmatik ? a.taneDokunmatik : a.tane;

  // Her tane bir dörtgen (4 köşe); tane başına: konum tohumu (kutu içinde 0-1) ve iki rastgele sayı
  const geometri = new THREE.InstancedBufferGeometry();
  geometri.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  geometri.setIndex([0, 1, 2, 2, 1, 3]);
  const baz = new Float32Array(sayi * 3);
  const rast = new Float32Array(sayi * 2);
  // mulberry32 (ardışık sayılar çizgi/düzlem kalıbı oluşturmaz)
  let tohum = 19122026;
  const rastgele = () => {
    tohum = (tohum + 0x6d2b79f5) >>> 0;
    let z = tohum;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < sayi; i++) {
    baz[i * 3] = rastgele(); baz[i * 3 + 1] = rastgele(); baz[i * 3 + 2] = rastgele();
    rast[i * 2] = rastgele(); rast[i * 2 + 1] = rastgele();
  }
  geometri.setAttribute("aBaz", new THREE.InstancedBufferAttribute(baz, 3));
  geometri.setAttribute("aRast", new THREE.InstancedBufferAttribute(rast, 2));
  geometri.instanceCount = sayi;

  const u = {
    uKamera: { value: new THREE.Vector3() },
    uKutu: { value: new THREE.Vector3(a.kutuYatay, a.kutuDikey, a.kutuYatay) },
    uDusme: { value: 0 },
    uZaman: { value: 0 },
    uBoy: { value: a.boy },
    uPiksel: { value: 0.002 },
    uYogunluk: { value: 0 },
    uAlfa: { value: a.alfa },
    uYukseltme: { value: a.yukseltme },
    uSavrulma: { value: a.savrulma },
    uSurukle: { value: new THREE.Vector2() },
    uRenk: { value: new THREE.Color(0.9, 0.93, 0.97) },
  };
  const malzeme = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: KOSE_SHADER,
    fragmentShader: PARCA_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometri, malzeme);
  mesh.frustumCulled = false; // konumlar shader'da hesaplanır
  mesh.visible = false;
  mesh.renderOrder = 5;

  let dusme = 0; // tanelerin toplam düştüğü yol (m)
  let ruzgarHizi = a.ruzgarEn; // yumuşatılmış yatay sürüklenme (m/sn)
  const boyut = new THREE.Vector2();

  function guncelle(konum, t, gecen) {
    const siddet = hava.kar();
    mesh.visible = siddet > 0.005;
    if (!mesh.visible) return;
    const dt = Math.min(gecen, 0.1);

    // Rüzgâr: hamle güçlendikçe taneler daha çok sürüklenir; geçiş yumuşak
    const hedef = (a.ruzgarEn + (a.ruzgarEnCok - a.ruzgarEn) * hamle(konum.x, konum.z, t)) * ruzgarCarpani();
    ruzgarHizi += (hedef - ruzgarHizi) * Math.min(1, dt * 0.8);
    dusme += a.dusmeHizi * dt;
    // Sürüklenme kutu boyuna sarılır (mod() zaten kutu boyunda tekrar eder; sayı büyüyüp hassasiyet kaybetmez)
    const kutu = a.kutuYatay;
    u.uSurukle.value.x = (((u.uSurukle.value.x + YON.x * ruzgarHizi * dt) % kutu) + kutu) % kutu;
    u.uSurukle.value.y = (((u.uSurukle.value.y + YON.y * ruzgarHizi * dt) % kutu) + kutu) % kutu;
    u.uDusme.value = dusme;
    u.uZaman.value = t;
    u.uKamera.value.copy(konum);
    u.uYogunluk.value = siddet;

    // Ekranda piksel başına dünya boyu (derinlikle çarpılır): tane en az enAzPiksel çapında kalır
    olusturucu.getDrawingBufferSize(boyut);
    u.uPiksel.value = (2 / (kamera.projectionMatrix.elements[5] * Math.max(1, boyut.y))) * a.enAzPiksel;

    // Renk: sis rengine yakın, çok açık; gece sönük
    const isik = isikGucu();
    u.uRenk.value.copy(sisRengi).lerp(BEYAZ, a.aciklik).multiplyScalar(0.5 + 0.5 * isik);
    u.uAlfa.value = a.alfa * (0.45 + 0.55 * isik);
  }

  return { mesh, guncelle, renk: u.uRenk.value };
}
