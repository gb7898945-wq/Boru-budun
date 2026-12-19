// sis.js — sis ve hava derinliği (1.7.1).
// three.js'in düz sis kodunu (fog_* parçaları) değiştirir; sis kullanan HER malzeme (arazi, çim, bitki, taş, kül...)
// otomatik olarak yeni sisi kullanır, tek tek dosyalara dokunmak gerekmez.
//
// Ne yapar:
//  1) Uzaklığa göre ince hava puslusu (üstel) + dünya kenarını gizleyen yumuşak kapanış (smoothstep).
//  2) Yükseklik: alçak yerlerde (çukur, vadi) pus daha yoğun, tepede daha seyrek.
//  3) Renk: güneşe doğru bakınca sis sıcak, ters yöne bakınca soğuk-mavimsi (hava mavisi). Gece bu etki söner.
//  4) Gökyüzü (gokyuzu.js) ufuk bandında AYNI çarpanı kullanır; böylece uzak arazi ile gök arasında dikiş görünmez.
//
// Önemli (sahne.fog'un sıra dışı kullanımı): three.js sis nesnesinden yalnız renk, near ve far'ı shader'a gönderir.
// Güneşin yönünü shader'a taşımak için near = güneş yönünün x'i, far = güneş yönünün z'si olarak kullanılır
// (gokyuzu.js her karede yazar). Bu yüzden sahne.fog mutlaka THREE.Fog (doğrusal) olmalı; FogExp2 kullanılmaz.
// Sis rengi de "ekranda görünen" renktir (ton eşlemeden sonra uygulanır); gokyuzu.js bunu ufuk rengine göre hesaplar.

import * as THREE from "three";

// Ayarlar (telefonda denerken buradan oynanır)
export const SIS_AYAR = {
  pusYogunlugu: 0.0014, // metre başına pus; 100 m'de ~%13, 300 m'de ~%34 (yükseklik çarpanı 1 iken)
  yukseklikKatsayisi: 0.012, // pusun yükseklikle azalma hızı (e-katlanma ~83 m)
  kenarBasi: 80, // dünya kenarını gizleyen kapanış başlar (m)
  kenarSonu: 310, // tam kapanır (m); dunya.js menzili 300 m
};

const f = (sayi) => sayi.toFixed(5);

// Hem sis hem gökyüzü kullanır. yon: dünya yönü, gunesYatay: güneşin yatay yönü (x, z), sisGoruntu: sis rengi (ekran uzayı)
export const SIS_ISLEVI = /* glsl */ `
vec3 sisCarpani(vec3 yon, vec2 gunesYatay, vec3 sisGoruntu) {
  vec2 yatay = yon.xz / max(length(yon.xz), 0.0001);
  vec2 gunesYonu = gunesYatay / max(length(gunesYatay), 0.0001);
  float yakin = dot(yatay, gunesYonu);                        // 1: gunese dogru, -1: ters yon
  float parlak = dot(sisGoruntu, vec3(0.299, 0.587, 0.114));
  float gunduz = smoothstep(0.08, 0.45, parlak);              // gece sicak/soguk ayrimi sonsun
  vec3 sicak = vec3(1.16, 1.04, 0.86);
  vec3 soguk = vec3(0.87, 0.95, 1.07);                        // hava mavisi
  vec3 carpan = mix(soguk, sicak, smoothstep(-0.8, 1.0, yakin));
  return mix(vec3(1.0), carpan, gunduz);
}
`;

export function sisKur() {
  const parca = THREE.ShaderChunk;
  const a = SIS_AYAR;

  parca.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
	varying float vFogDepth;
	varying vec3 vSisGorunum;
#endif
`;
  parca.fog_vertex = /* glsl */ `
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	vSisGorunum = mvPosition.xyz;
#endif
`;
  parca.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
	uniform vec3 fogColor;
	uniform float fogNear; // burada gunes yonunun x'i (bkz. dosya basi)
	uniform float fogFar;  // burada gunes yonunun z'si
	varying float vFogDepth;
	varying vec3 vSisGorunum;
	${SIS_ISLEVI}
#endif
`;
  parca.fog_fragment = /* glsl */ `
#ifdef USE_FOG
	float sisMesafe = length(vSisGorunum);
	vec3 sisYon = normalize((vec4(vSisGorunum, 0.0) * viewMatrix).xyz); // gorus yonu -> dunya yonu
	float sisK = ${f(a.yukseklikKatsayisi)};
	float sisY0 = cameraPosition.y;
	float sisDy = sisYon.y * sisMesafe;
	// kamera ile nokta arasindaki isin boyunca ortalama pus yogunlugu (yukseklikle ustel azalir)
	float sisYogunluk = abs(sisDy) < 0.02
		? exp(-sisK * sisY0)
		: (exp(-sisK * sisY0) - exp(-sisK * (sisY0 + sisDy))) / (sisK * sisDy);
	float sisPus = 1.0 - exp(-sisMesafe * ${f(a.pusYogunlugu)} * sisYogunluk);
	float sisKenar = smoothstep(${f(a.kenarBasi)}, ${f(a.kenarSonu)}, sisMesafe);
	float sisFaktor = 1.0 - (1.0 - sisKenar) * (1.0 - sisPus);
	vec3 sisRenk = fogColor * sisCarpani(sisYon, vec2(fogNear, fogFar), fogColor);
	gl_FragColor.rgb = mix(gl_FragColor.rgb, sisRenk, sisFaktor);
#endif
`;
}

// Gökyüzü ufuk rengi (doğrusal) -> ekranda görünen renk (three.js ACES ton eşleme + sRGB, pozlama 1).
// Sis ton eşlemeden SONRA uygulandığı için sis rengi bu olmalı; böylece uzak arazi gökyüzünün ufkuyla aynı renkte biter.
// Sonuç hedef renge "doğrusal" olarak yazılır; three.js bunu sis uniform'una tekrar sRGB'ye çevirerek gönderir.
export function ufukGoruntuRengi(ufuk, hedef) {
  const girdi = [ufuk.r / 0.6, ufuk.g / 0.6, ufuk.b / 0.6];
  const x = 0.59719 * girdi[0] + 0.35458 * girdi[1] + 0.04823 * girdi[2];
  const y = 0.076 * girdi[0] + 0.90834 * girdi[1] + 0.01566 * girdi[2];
  const z = 0.0284 * girdi[0] + 0.13383 * girdi[1] + 0.83777 * girdi[2];
  const uydur = (v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const r = uydur(x), g = uydur(y), b = uydur(z);
  const kirp = (v) => Math.min(1, Math.max(0, v));
  return hedef.setRGB(
    kirp(1.60475 * r - 0.53108 * g - 0.07367 * b),
    kirp(-0.10208 * r + 1.10813 * g - 0.00605 * b),
    kirp(-0.00327 * r - 0.07276 * g + 1.07602 * b),
    THREE.LinearSRGBColorSpace
  );
}
