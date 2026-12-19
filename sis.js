// sis.js — sis ve hava derinliği (1.7.1).
// three.js'in düz sis kodunu (fog_* parçaları) değiştirir; sis kullanan HER malzeme (arazi, çim, bitki, taş, kül...)
// otomatik olarak yeni sisi kullanır, tek tek dosyalara dokunmak gerekmez.
//
// Ne yapar:
//  1) Uzaklığa göre ince hava puslusu (üstel) + dünya kenarını gizleyen yumuşak kapanış (smoothstep).
//  2) Yükseklik: alçak yerlerde (çukur, vadi) pus daha yoğun, tepede daha seyrek.
//  3) Renk: güneşe doğru bakınca sis sıcak, ters yöne bakınca soğuk-mavimsi (hava mavisi). Gece bu etki söner.
//  4) Gökyüzü (gokyuzu.js) ufuk bandında AYNI çarpanı ve parlamayı kullanır; böylece uzak arazi ile gök arasında dikiş görünmez.
//  5) (sis-2) Hava perspektifi: uzaktaki nesnenin kendi rengi mavi kanalda daha çok söner, yerine mavimsi pus eklenir
//     (kırmızı > yeşil > mavi geçirgenlik); renk kayması düz karışım yerine bu yolla olur.
//  6) (sis-2) Güneşe doğru ileri saçılma parlaması (Henyey-Greenstein): pus güneş yönünde ışıldar, yükseklik dahil gerçek 3B yön.
//  7) (sis-2) Sabah sisi: gün doğumundan sonraki ilk saatlerde yere yapışık, yamalı, alçak yerlerde yoğun ince sis; güneş yükselince erir.
//
// 8) (sis-3, 1.8.2) Hava pusu: hava durumuna göre pus yoğunluğu 1x'ten ~23x'e çıkar (sisli gün); kapalı/sisli havada güneşe
//    doğru pus parlaması söner.
//
// Önemli (sahne.fog'un sıra dışı kullanımı): three.js sis nesnesinden yalnız renk, near ve far'ı shader'a gönderir.
// Güneşin yönünü shader'a taşımak için near = güneş yönünün x'i, far = güneş yönünün z'si olarak kullanılır
// (gokyuzu.js her karede yazar). (sis-3) Hava pusu seviyesi de near'ın içine paketlenir: near = x + 4 * kademe
// (kademe 0-63 tam sayı, pus seviyesi = kademe / 63). x her zaman [-1, 1] aralığında olduğundan shader'da
// kademe = floor((near + 1) / 4), x = near - 4 * kademe olarak geri çözülür. Bunun nedeni: three.js'in yerleşik
// malzemelerine sis için başka ortak değişken göndermenin yolu yoktur. Kademeler 1,6% adımlıdır, geçişte fark edilmez. Bu yüzden sahne.fog mutlaka THREE.Fog (doğrusal) olmalı; FogExp2 kullanılmaz.
// Sis rengi de "ekranda görünen" renktir (ton eşlemeden sonra uygulanır); gokyuzu.js bunu ufuk rengine göre hesaplar.

import * as THREE from "three";

// Ayarlar (telefonda denerken buradan oynanır)
export const SIS_AYAR = {
  pusYogunlugu: 0.0014, // metre başına pus; 100 m'de ~%13, 300 m'de ~%34 (yükseklik çarpanı 1 iken)
  yukseklikKatsayisi: 0.012, // pusun yükseklikle azalma hızı (e-katlanma ~83 m)
  kenarBasi: 80, // dünya kenarını gizleyen kapanış başlar (m)
  kenarSonu: 310, // tam kapanır (m); dunya.js menzili 300 m
  // Hava perspektifi: geçirgenlik çarpanları (kırmızı, yeşil, mavi); mavi daha çok söner
  gecirgenlik: [0.9, 1.0, 1.12],
  // Güneşe doğru parlama gücü (0 = kapalı) ve yönlülüğü (0.72: geniş, 0.9: dar)
  parlamaGucu: 0.55,
  parlamaYonlulugu: 0.72,
  // Sabah sisi (gün doğumundan ~8:20'ye kadar): yogunluk m başına, katsayi yükseklikle azalma, taban yer seviyesi, yama sıklığı
  sabahSisi: { yogunluk: 0.006, katsayi: 0.12, taban: 3.0, yamaOlcegi: 0.013 },
  // Hava pusu (1.8.2): pus yoğunluk çarpanı = 1 + havaPusCarpani * seviye^havaPusUssu (seviye 0-1; sisli gün 1 -> 23x)
  havaPusCarpani: 22,
  havaPusUssu: 1.5,
  // Kapalı/sisli havada güneşe doğru pus parlamasının sönmesi: seviye 0 -> tam, havaParlamaSonu ve üstü -> %15'i kalır
  havaParlamaSonu: 0.25,
};

export const SIS_KADEME = 63; // hava pus seviyesinin paketlendiği kademe sayısı (fog.near içinde)
// gokyuzu.js her karede: sahne.fog.near = sisYonKodla(gunesYonu.x, seviye)
export function sisYonKodla(gunesX, seviye) {
  return gunesX + 4 * Math.round(Math.min(1, Math.max(0, seviye)) * SIS_KADEME);
}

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

// Gunese dogru ileri sacilim: sis gunes yonunde isildar (gunes: 3B birim yon)
vec3 sisParlama(vec3 yon, vec3 gunes, vec3 sisGoruntu) {
  float c = clamp(dot(normalize(yon), gunes), -1.0, 1.0);
  float parlak = dot(sisGoruntu, vec3(0.299, 0.587, 0.114));
  float gunduz = smoothstep(0.08, 0.45, parlak);
  float g = ${f(SIS_AYAR.parlamaYonlulugu)};
  float tepe = (1.0 - g * g) / pow(1.0 - g, 3.0);              // c = 1 iken Henyey-Greenstein degeri
  float hg = (1.0 - g * g) / pow(max(1.0 + g * g - 2.0 * g * c, 0.0001), 1.5) / tepe;
  return sisGoruntu * vec3(1.0, 0.82, 0.58) * (hg * ${f(SIS_AYAR.parlamaGucu)} * gunduz);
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
	uniform float fogNear; // burada gunes yonunun x'i + 4 * hava pusu kademesi (bkz. dosya basi)
	uniform float fogFar;  // burada gunes yonunun z'si + 4 * islaklik kademesi (islak.js)
	varying float vFogDepth;
	varying vec3 vSisGorunum;
	${SIS_ISLEVI}
	float sisHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
	float sisGurultu(vec2 p) {
		vec2 i = floor(p);
		vec2 f = fract(p);
		f = f * f * (3.0 - 2.0 * f);
		return mix(mix(sisHash(i), sisHash(i + vec2(1.0, 0.0)), f.x),
		           mix(sisHash(i + vec2(0.0, 1.0)), sisHash(i + vec2(1.0, 1.0)), f.x), f.y);
	}
	// Isin boyunca ortalama yogunluk carpani: yogunluk = exp(-k * (y - taban))
	float sisKatman(float k, float y0, float dy, float taban) {
		float a = exp(-k * (y0 - taban));
		if (abs(dy) < 0.02) return a;
		return (a - exp(-k * (y0 + dy - taban))) / (k * dy);
	}
#endif
`;
  parca.fog_fragment = /* glsl */ `
#ifdef USE_FOG
	float sisMesafe = length(vSisGorunum);
	vec3 sisYon = normalize((vec4(vSisGorunum, 0.0) * viewMatrix).xyz); // gorus yonu -> dunya yonu
	float sisY0 = cameraPosition.y;
	float sisDy = sisYon.y * sisMesafe;

	// Hava pusu seviyesi ve gunes x'i fogNear icinden cozulur (bkz. dosya basi)
	float sisPak = fogNear + 1.0;
	float sisKademe = floor(sisPak * 0.25);
	float sisGunesX = sisPak - 4.0 * sisKademe - 1.0;
	float sisHava = sisKademe / ${f(SIS_KADEME)}; // hava pusu seviyesi 0-1
	// Gunes z'si fogFar icinden cozulur (islaklik kademesi islak.js'te paketlenir)
	float sisPakZ = fogFar + 1.0;
	float sisGunesZ = sisPakZ - 4.0 * floor(sisPakZ * 0.25) - 1.0;

	// 1) Uzaklik pusu (yukseklikle azalir) + dunya kenarini gizleyen kapanis
	float sisHavaCarpani = 1.0 + ${f(a.havaPusCarpani)} * pow(sisHava, ${f(a.havaPusUssu)});
	float sisTauPus = sisMesafe * ${f(a.pusYogunlugu)} * sisHavaCarpani * sisKatman(${f(a.yukseklikKatsayisi)}, sisY0, sisDy, 0.0);
	float sisKenar = smoothstep(${f(a.kenarBasi)}, ${f(a.kenarSonu)}, sisMesafe);
	float sisTauKenar = -log(max(1.0 - sisKenar, 0.0001));

	// 2) Sabah sisi: gunes dogu tarafinda ve alcakken (x > 0, y kucuk), yere yapisik, yamali
	vec3 sisGunes = vec3(sisGunesX, sqrt(max(1.0 - sisGunesX * sisGunesX - sisGunesZ * sisGunesZ, 0.0)), sisGunesZ);
	float sisParlak = dot(fogColor, vec3(0.299, 0.587, 0.114));
	float sisGunduz = smoothstep(0.08, 0.45, sisParlak);
	float sisSabah = smoothstep(0.05, 0.35, sisGunes.x) * (1.0 - smoothstep(0.18, 0.55, sisGunes.y)) * sisGunduz;
	float sisTauMis = 0.0;
	if (sisSabah > 0.001) {
		vec2 sisOrnek = (cameraPosition + sisYon * sisMesafe * 0.6).xz * ${f(a.sabahSisi.yamaOlcegi)};
		float sisYama = 0.45 + 1.1 * (0.65 * sisGurultu(sisOrnek) + 0.35 * sisGurultu(sisOrnek * 2.7 + 7.3));
		sisTauMis = sisSabah * sisYama * ${f(a.sabahSisi.yogunluk)} * sisMesafe
			* sisKatman(${f(a.sabahSisi.katsayi)}, sisY0, sisDy, ${f(a.sabahSisi.taban)});
	}

	// 3) Hava perspektifi: nesnenin kendi rengi kanala gore soner, yerine pus rengi eklenir
	float sisTau = sisTauPus + sisTauKenar + sisTauMis;
	vec3 sisIletim = exp(-sisTau * vec3(${a.gecirgenlik.map(f).join(", ")}));
	float sisSacilim = 1.0 - exp(-sisTau);
	vec3 sisRenk = fogColor * sisCarpani(sisYon, sisGunes.xz, fogColor) + sisParlama(sisYon, sisGunes, fogColor) * (1.0 - 0.85 * smoothstep(0.0, ${f(a.havaParlamaSonu)}, sisHava));
	vec3 sisMisRenk = mix(sisRenk, vec3(sisParlak * 1.08), 0.35);
	sisRenk = mix(sisRenk, sisMisRenk, sisTauMis / max(sisTau, 0.0001));
	gl_FragColor.rgb = gl_FragColor.rgb * sisIletim + sisRenk * sisSacilim;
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
