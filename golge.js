// golge.js — gölge kalitesi (1.7.2).
// 1) Gölge penceresinin kenarında gölge yumuşakça söner (eskiden 40 m'de düz bir çizgiyle kesiliyordu).
// 2) Pencere oyuncunun biraz ÖNÜNE kayar: bakılan yönde gölge ~16 m daha uzağa uzanır, arkada daha az gerekir.
//    Pencere hep doku pikseli adımlarıyla kaydığı için kayma sırasında gölge titremez ve yüzmez.
// 3) Derinlik payı (bias) güneşin yüksekliğine göre değişir: öğlen küçük (temas noktalarında ışık sızmaz),
//    güneş alçakken büyük (yüzey çizgisi/akne olmaz). Eski sabit pay 12 cm idi, alçak güneşte aynısı korunur.
//
// Gölge türü PCFSoftShadowMap kalır (ana.js). Gölge kamerası ve harita boyu ana.js'te kurulur;
// bu dosya oradaki değerleri okur (pencere = right - left, çözünürlük = mapSize).

import * as THREE from "three";

// Ayarlar (telefonda denerken buradan oynanır)
export const GOLGE_AYAR = {
  solmaBasi: 0.78, // pencere yarı genişliğinin bu kadarından sonra gölge solmaya başlar (1 = kenar)
  oneKayma: 16, // pencere merkezi bakılan yönde bu kadar metre öne kayar
  kaymaHizi: 1.5, // öne kaymanın yumuşak izleme hızı (1/sn); büyükse hızlı döner
  payTaban: 0.04, // öğlen derinlik payı (m)
  payEk: 0.10, // güneş ufka inerken eklenen en çok pay (m); taban + ek = eski 12-14 cm
};

// Sis gibi: three.js'in gölge shader parçasını değiştirir; gölge alan HER malzeme otomatik etkilenir.
// İlk çizimden ÖNCE çağrılmalıdır.
export function golgeKur() {
  const parca = THREE.ShaderChunk;
  const metin = parca.shadowmap_pars_fragment;
  const baslangic = metin.indexOf("float getShadow(");
  const bitis = metin.indexOf("return shadow;", baslangic);
  if (baslangic < 0 || bitis < 0) {
    console.warn("golge.js: three.js gölge shader'ı beklenen biçimde değil, gölge solması eklenmedi.");
    return;
  }
  const solma = `
		// Pencere kenarinda golge yumusakca soner (golge.js)
		vec2 golgeUzak = abs(shadowCoord.xy - 0.5) * 2.0;
		float golgeSolma = 1.0 - smoothstep(${GOLGE_AYAR.solmaBasi.toFixed(3)}, 1.0, max(golgeUzak.x, golgeUzak.y));
		shadow = mix(1.0, shadow, golgeSolma);

		`;
  parca.shadowmap_pars_fragment = metin.slice(0, bitis) + solma.trimStart() + metin.slice(bitis);
}

// gunes: DirectionalLight (gölge kamerası kurulu), gunesYonu: güneşe doğru birim yön (gokyuzu.js her karede günceller),
// gunesUzakligi: ışığın hedefe uzaklığı (yön * metre; gokyuzu.js günceller)
export function golgeOlustur({ gunes, gunesYonu, gunesUzakligi }) {
  const a = GOLGE_AYAR;
  const kamera = gunes.shadow.camera;
  const pikselBoyu = (kamera.right - kamera.left) / gunes.shadow.mapSize.x;
  const derinlik = kamera.far - kamera.near;

  const sag = new THREE.Vector3(), ust = new THREE.Vector3(), merkez = new THREE.Vector3();
  const bakis = new THREE.Vector3(), hedefKayma = new THREE.Vector3(), kayma = new THREE.Vector3();
  const konum = new THREE.Vector3();

  function guncelle(bakisKamerasi, gecen) {
    // Güneş hareket ettiği için gölge eksenleri her karede yenilenir.
    sag.set(0, 1, 0).cross(gunesYonu).normalize();
    ust.copy(gunesYonu).cross(sag);

    // Pencere bakılan yönde öne kayar (yere dik bakarken son yön korunur).
    bakisKamerasi.getWorldDirection(bakis);
    bakis.y = 0;
    const yatay = bakis.length();
    if (yatay > 0.3) hedefKayma.copy(bakis).multiplyScalar(a.oneKayma / yatay);
    kayma.lerp(hedefKayma, 1 - Math.exp(-Math.min(gecen, 0.1) * a.kaymaHizi));
    konum.copy(bakisKamerasi.position).add(kayma);

    // Tam piksel adımlarıyla kay: yoksa yürürken gölge kenarları titrer.
    merkez.set(0, 0, 0)
      .addScaledVector(sag, Math.round(konum.dot(sag) / pikselBoyu) * pikselBoyu)
      .addScaledVector(ust, Math.round(konum.dot(ust) / pikselBoyu) * pikselBoyu)
      .addScaledVector(gunesYonu, konum.dot(gunesYonu));
    gunes.target.position.copy(merkez);
    gunes.position.copy(merkez).add(gunesUzakligi);

    // Derinlik payı: güneş alçaldıkça büyür.
    const alcak = 1 - THREE.MathUtils.clamp(gunesYonu.y, 0, 1);
    gunes.shadow.bias = -(a.payTaban + a.payEk * alcak * alcak) / derinlik;
  }

  return { guncelle };
}
