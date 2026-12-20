// yagmur.js — YAĞMUR DAMLALARI (aşama 1.8.3.1)
// Oyuncunun çevresinde (40 x 40 m, 18 m yükseklikte) kendini tekrar eden bir kutu içinde düşen yağmur çizgileri.
// Her damla, düşme yönünde uzayan ince bir şerittir (hareket bulanıklığı); şerit en az ~1,4 piksel genişliktedir,
// bu yüzden uzakta kaybolmaz ama incelip silikleşir. Damlalar sahnedeki katı nesnelerin ve arazinin ARKASINDA kalır (derinlik sınaması),
// yani zemine "düşüp" gizlenirler. Zemine çarpma sıçraması sicrama.js'te (1.8.3.2).
//
// Yağmur şiddeti hava.js'ten gelir (0-1): şiddet arttıkça gösterilen damla sayısı artar (her damlanın kendi eşiği vardır).
// Eğim: damlalar rüzgâr yönünde (ruzgar.js `YON`) hafifçe yatar; rüzgâr hamlesiyle (ruzgar.js `hamle`) eğim artar.
// Renk: gökyüzü ufkunun ekranda görünen rengine yakın, biraz açık; gece sönük.
// Dikkat: shader içine ASCII dışı karakter (Türkçe harf) yazılmaz, yorumlar bile ASCII olmalıdır.
// Kullanım: const yagmur = yagmurOlustur({ olusturucu, kamera, hava, sisRengi, isikGucu }); sahne.add(yagmur.mesh);
//           her karede (gokyuzu.guncelle'den SONRA): yagmur.guncelle(kamera.position, saniye, gecenSure);

import * as THREE from "three";
import { YON, hamle, ruzgarCarpani } from "./ruzgar.js";

// Ayarlar (telefonda denerken buradan oynanır)
export const YAGMUR_AYAR = {
  damla: 5200, // masaüstü: kutudaki en çok damla
  damlaDokunmatik: 3200, // dokunmatik cihaz
  kutuYatay: 40, // kutunun yatay kenarı (m); oyuncu ortada
  kutuDikey: 18, // kutunun yüksekliği (m)
  yukseltme: 3, // kutunun merkezi kameradan bu kadar yukarıda (m): zemin ve gök için pay
  dusmeHizi: 9, // m/sn (gerçek yağmur 6-9)
  boy: 0.55, // şerit boyu (m); hareket bulanıklığı ve algı için gerçek değerden uzun
  genislik: 0.011, // şerit genişliği (m)
  enAzPiksel: 1.4, // şeridin ekranda en az genişliği (piksel)
  alfa: 0.34, // en yakın damlaların en çok opaklığı
  ruzgarEn: 0.8, // yatay sürüklenme (m/sn): hamle yokken
  ruzgarEnCok: 3.4, // ... hamle en güçlüyken
  aciklik: 0.35, // renk, sis rengi ile beyaz arasında bu oranda açılır
};

const BEYAZ = new THREE.Color(1, 1, 1);

const KOSE_SHADER = /* glsl */ `
uniform vec3 uKamera;
uniform vec3 uKutu;
uniform float uDusme, uHiz, uBoy, uGenislik, uPiksel, uYogunluk, uAlfa, uYukseltme;
uniform vec2 uSurukle, uRuzgar;
attribute vec3 aBaz;
attribute vec2 aRast;
varying float vAlfa;
varying float vYan;
void main() {
  // Bu damlanin kendi esigi: yagmur siddeti dusukse bir kismi hic gorunmez
  if (aRast.y > uYogunluk) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vAlfa = 0.0; vYan = 0.0; return; }
  float hizK = 0.88 + 0.24 * aRast.x;
  vec3 p = aBaz * uKutu;
  p.y -= uDusme * hizK;
  p.xz += uSurukle;
  // Her damla kutunun tepesinden yeniden basladiginda YENI bir yatay konum secer (ayni dikey cizgide tekrar tekrar dusmez).
  // Tur sayisi, asagidaki mod() sarmasinin ayni sinirindan sayilir: konum degisimi kutunun gorunmeyen (solmus) ucunda olur.
  float tur = floor((p.y - uKamera.y) / uKutu.y);
  vec2 turTohum = vec2(tur + aRast.x * 53.0, aBaz.x * 127.1 + aBaz.z * 311.7);
  vec2 turRast = fract(sin(vec2(dot(turTohum, vec2(12.9898, 78.233)), dot(turTohum, vec2(39.3460, 11.135)))) * 43758.5453);
  p.xz += turRast * uKutu.xz;
  // Kutu dunyada sabit ve kendini tekrar eder; kameranin cevresinde ortalanir
  vec3 gor = mod(p - uKamera, uKutu) - 0.5 * uKutu;
  float yatay = length(gor.xz) / (0.5 * uKutu.x);
  vec3 bas = uKamera + gor + vec3(0.0, uYukseltme, 0.0);
  vec3 yon = normalize(vec3(uRuzgar.x, -uHiz * hizK, uRuzgar.y));
  float boy = uBoy * (0.75 + 0.5 * aRast.x);
  vec3 kuyruk = bas - yon * boy;
  vec4 vb = viewMatrix * vec4(bas, 1.0);
  vec4 vk = viewMatrix * vec4(kuyruk, 1.0);
  vec3 vp = mix(vb.xyz, vk.xyz, position.y);
  // Seridin yani: goruntu duzleminde seride dik
  vec3 yan = cross(vk.xyz - vb.xyz, vec3(0.0, 0.0, 1.0));
  float yl = length(yan);
  yan = yl > 0.00001 ? yan / yl : vec3(1.0, 0.0, 0.0);
  float derin = max(-vp.z, 0.01);
  float w = max(uGenislik, derin * uPiksel);
  vp += yan * (w * 0.5 * position.x);
  gl_Position = projectionMatrix * vec4(vp, 1.0);
  float solma = 1.0 - smoothstep(0.5, 1.0, yatay);
  float dikey = 1.0 - smoothstep(0.7, 1.0, abs(gor.y) / (0.5 * uKutu.y));
  float yakin = smoothstep(0.4, 1.4, derin);
  float incelik = clamp(uGenislik / w, 0.3, 1.0);
  float kuyrukSolma = 1.0 - 0.7 * position.y;
  vAlfa = uAlfa * solma * dikey * yakin * incelik * kuyrukSolma * (0.7 + 0.3 * aRast.x);
  vYan = position.x;
}`;

const PARCA_SHADER = /* glsl */ `
uniform vec3 uRenk;
varying float vAlfa;
varying float vYan;
void main() {
  float a = vAlfa * (1.0 - vYan * vYan);
  if (a < 0.003) discard;
  gl_FragColor = vec4(uRenk, a);
  #include <colorspace_fragment>
}`;

export function yagmurOlustur({ olusturucu, kamera, hava, sisRengi, isikGucu }) {
  const a = YAGMUR_AYAR;
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const sayi = dokunmatik ? a.damlaDokunmatik : a.damla;

  // Her damla bir dörtgen (4 köşe); damla başına: konum tohumu (kutu içinde 0-1) ve iki rastgele sayı
  const geometri = new THREE.InstancedBufferGeometry();
  geometri.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  geometri.setIndex([0, 1, 2, 2, 1, 3]);
  const baz = new Float32Array(sayi * 3);
  const rast = new Float32Array(sayi * 2);
  // mulberry32: ardışık üç sayı artık düzlem/çizgi kalıbı oluşturmaz (eski doğrusal üreteç damlaları sıralı gösteriyordu)
  let tohum = 20261219; // her açılışta aynı dağılım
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
    uHiz: { value: a.dusmeHizi },
    uBoy: { value: a.boy },
    uGenislik: { value: a.genislik },
    uPiksel: { value: 0.002 },
    uYogunluk: { value: 0 },
    uAlfa: { value: a.alfa },
    uYukseltme: { value: a.yukseltme },
    uSurukle: { value: new THREE.Vector2() },
    uRuzgar: { value: new THREE.Vector2(1, 0) },
    uRenk: { value: new THREE.Color(0.6, 0.65, 0.72) },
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

  let dusme = 0; // damlaların toplam düştüğü yol (m)
  let ruzgarHizi = a.ruzgarEn; // yumuşatılmış yatay sürüklenme (m/sn)
  const boyut = new THREE.Vector2();

  function guncelle(konum, t, gecen) {
    const siddet = hava.yagmur();
    mesh.visible = siddet > 0.005;
    if (!mesh.visible) return;
    const dt = Math.min(gecen, 0.1);

    // Rüzgâr: hamle güçlendikçe damlalar daha çok yatar; geçiş yumuşak (sıçrama yok)
    const hedef = (a.ruzgarEn + (a.ruzgarEnCok - a.ruzgarEn) * hamle(konum.x, konum.z, t)) * ruzgarCarpani(); // 1.8.5.1: fırtınada damlalar çok daha yatık
    ruzgarHizi += (hedef - ruzgarHizi) * Math.min(1, dt * 0.8);
    dusme += a.dusmeHizi * dt;
    // Sürüklenme kutu boyuna sarılır (mod() zaten kutu boyunda tekrar ettiği için görüntü değişmez; sayı büyüyüp hassasiyet kaybetmez)
    const kutu = a.kutuYatay;
    u.uSurukle.value.x = (((u.uSurukle.value.x + YON.x * ruzgarHizi * dt) % kutu) + kutu) % kutu;
    u.uSurukle.value.y = (((u.uSurukle.value.y + YON.y * ruzgarHizi * dt) % kutu) + kutu) % kutu;
    u.uRuzgar.value.set(YON.x * ruzgarHizi, YON.y * ruzgarHizi);
    u.uDusme.value = dusme;
    u.uKamera.value.copy(konum);
    u.uYogunluk.value = siddet;

    // Ekranda piksel başına dünya boyu (derinlikle çarpılır): şerit en az enAzPiksel genişliğinde kalır
    olusturucu.getDrawingBufferSize(boyut);
    u.uPiksel.value = (2 / (kamera.projectionMatrix.elements[5] * Math.max(1, boyut.y))) * a.enAzPiksel;

    // Renk: ufuk rengine yakın, biraz açık; gece sönük
    const isik = isikGucu();
    u.uRenk.value.copy(sisRengi).lerp(BEYAZ, a.aciklik).multiplyScalar(0.55 + 0.45 * isik);
    u.uAlfa.value = a.alfa * (0.4 + 0.6 * isik);
  }

  return { mesh, guncelle, renk: u.uRenk.value }; // renk: sicrama.js de okur
}
