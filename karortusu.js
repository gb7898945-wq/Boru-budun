// karortusu.js — KAR ÖRTÜSÜ (aşama 1.8.4.2a: zemin, taş, döküntü ve diğer standart malzemeler; ot 1.8.4.2b'de)
// kar-3: (1) yatay çizgi/şerit sorunu giderildi (sağlam karma + dönük katmanlar); (2) başlangıç yuvarlak tane lekeleri; (3) çukurlar (alçak yer ve kazılmış çukur) önce ve daha çok dolar; kazılmış çukur artık karsız değil.
// Tek bir sayı vardır: kar örtüsü seviyesi (0 yok, 1 tam kapalı). Kar yağarken yavaşça artar (sağanakta 180 sn'de boştan doluya),
// yağış dinince çok yavaş erir (900 sn; güneşte ~2 kat hızlı, gecede ~2 kat yavaş; yağmur altında 3 kat hızlı).
// Görünüm: islak.js ile aynı kalıp. Sahnedeki TÜM standart malzemelerin (arazi, taş, döküntü, kül/tezek, kalıntı, işaret...) shader parçaları
// yamalanır; hiçbir malzemeye tek tek dokunulmaz. Seviye `fog.far` içine paketlenir (islak.js `islakKodla`: far = güneş z + 4 x (ıslaklık kademesi 0-31
// + 32 x kar kademesi 0-127)); shader'lar buradan çözer. `fog.far`'ı doğrudan okuyan/yazan başka kod yazılmamalıdır.
// Nerede kar tutar? Piksel başına: yüzeyin yukarı bakışı (normal . yukarı), dünya konumuna bağlı üç katmanlı gürültü ve seviye:
//   derinlik = seviye x 1,3 - (1 - tutma) x 0,75 + (gürültü - 0,5) x 0,55; örtü = smoothstep(0,05; 0,28; derinlik); dik yüzeyde (taşın yanı) tutmaz.
//   Düşük seviyede kar önce düz yerlerin gürültü tepelerinde yama yama görünür, seviye arttıkça birleşir; eğimde daha geç ve ince tutar.
//   Taşın üstü beyazlar, yanı taş kalır; alçak yer ve kazılmış çukur (kar-3) kar tutar, önce dolar.
// Renk: albedo (0,72 0,76 0,82) x ince gürültü; pürüzlülük 0,85'e yaklaşır.
// Hariç tutma: bir malzeme `defines.KAR_YOK = 1` tanımlarsa karla kaplanmaz (ot, yaprak, böcek, buluntu; ileride karakterler, hayvanlar).
// Yalnız MeshStandardMaterial/Physical (STANDARD) ve sis açıkken çalışır; MeshBasicMaterial (ayak izi, iz) etkilenmez.
// Sınama: adrese ?karortusu=0 ... 1 eklenirse seviye o değerde sabit kalır (A/B: ?karortusu=0 ve ?karortusu=1).
// Dikkat: shader içine ASCII dışı karakter (Türkçe harf) yazılmaz, yorumlar bile ASCII olmalıdır.
// Kullanım: karKur() (islakKur'dan SONRA, ilk çizimden ÖNCE); const karOrtusu = karOrtusuOlustur({ hava, isikGucu });
//           her karede (gokyuzu.guncelle'den SONRA): karOrtusu.guncelle(gecen); sahne.fog.far = islakKodla(gunesYonu.z, islak.seviye(), karOrtusu.seviye());

import * as THREE from "three";
import { ISLAK_KADEME_SAYISI, KAR_KADEME } from "./islak.js";

export const KAR_ORTU_AYAR = {
  yagisEsigi: 0.15, // bu kar şiddetinin altı örtü biriktirmez
  dolmaSuresi: 180, // yoğun karda (şiddet 1) boştan doluya (sn)
  erimeSuresi: 900, // yağış dinince doludan boşa (sn); güneşte ~2 kat hızlı, gecede ~2 kat yavaş
  yagmurCarpani: 3, // yağmur altında erime bu kadar kat hızlı
  baslangic: 0.5, // oyun karda açılırsa başlangıç seviyesi
};

const f = (sayi) => sayi.toFixed(5);

let kuruldu = false;

// three.js'in standart malzeme shader parçalarına kar örtüsünü ekler. islakKur()'dan SONRA, ilk çizimden ÖNCE çağrılmalıdır.
export function karKur() {
  if (kuruldu) return;
  const parca = THREE.ShaderChunk;
  if (typeof parca.common !== "string" || typeof parca.alphamap_fragment !== "string" || typeof parca.roughnessmap_fragment !== "string") {
    console.warn("karortusu.js: three.js shader parcalari beklenen bicimde degil, kar ortusu eklenmedi.");
    return;
  }
  kuruldu = true;
  const kosul = "#if defined(USE_FOG) && defined(STANDARD) && !defined(KAR_YOK)";

  parca.common += /* glsl */ `
float karHash(vec2 p) {
  // Saglam karma (kar-3): eski "fract(p * 456,21)" karmasi telefonda 32 bit ondaliga sigmayip yatay serit/cizgi uretiyordu.
  p = mod(p, 289.0);
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float karGurultu(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(karHash(i), karHash(i + vec2(1.0, 0.0)), f.x),
             mix(karHash(i + vec2(0.0, 1.0)), karHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Kar tanesi lekesi: hucre basina en fazla bir yuvarlak leke; yog = 0-1 kac hucrede leke olacagi, buyuklugu yog ile buyur.
float karTane(vec2 p, float yog) {
  vec2 i = floor(p), f = fract(p);
  float var = step(karHash(i + 5.3), yog);
  vec2 merkez = 0.28 + 0.44 * vec2(karHash(i + 1.7), karHash(i + 9.1));
  float yaricap = (0.10 + 0.17 * karHash(i + 3.9)) * (0.55 + 0.45 * yog);
  return var * (1.0 - smoothstep(yaricap * 0.55, yaricap, length(f - merkez)));
}
`;

  parca.alphamap_fragment += /* glsl */ `
${kosul}
	// Kar ortusu (karortusu.js, kar-3): fogFar icinden cozulen seviye, yuzeyin yukari bakisi, cukurluk ve dunya konumuyla boyar
	float karToplam = floor((fogFar + 1.0) * 0.25);
	float karSeviye = floor(karToplam / ${f(ISLAK_KADEME_SAYISI + 1)}) / ${f(KAR_KADEME)};
	float karKatsayi = 0.0;
	if (karSeviye > 0.002) {
		#ifdef FLAT_SHADED
		vec3 karN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
		#else
		vec3 karN = normalize(vNormal);
		#endif
		vec3 karYukari = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
		float karYuz = dot(karN, karYukari);
		vec3 karKonum = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
		float karMesafe = length(vViewPosition);
		float karIncelik = 1.0 - smoothstep(6.0, 36.0, karMesafe);
		// Her katman farkli aciya doner: kafes cizgileri ayni yone dizilmez
		mat2 karD1 = mat2(0.8, -0.6, 0.6, 0.8);
		mat2 karD2 = mat2(0.36, 0.93, -0.93, 0.36);
		mat2 karD3 = mat2(-0.6, -0.8, 0.8, -0.6);
		float karGur = 0.45 * karGurultu(karD1 * karKonum.xz * 0.35) + 0.30 * karGurultu(karD2 * karKonum.xz * 1.7 + 3.0)
			+ (0.15 + 0.10 * karIncelik) * karGurultu(karD3 * karKonum.xz * 7.0 - 9.0) + 0.10 * karIncelik * karGurultu(karD1 * karKonum.xz * 23.0 + 5.0);
		float karTutma = smoothstep(0.35, 0.85, karYuz);
		// Cukurluk: alcak yerde (vBirik.x, harita.js) ve kazilmis cukurda (vDerin) kar once ve daha cok birikir; tepecikte az.
		float karCukur = 0.0;
		float karKazi = 0.0;
		#ifdef KAR_BIRIK
		karCukur = clamp(vBirik.x / 0.45, -0.6, 1.0);
		#endif
		#ifdef ISLAK_YEREL
		karKazi = clamp(vDerin / 0.3, 0.0, 1.0);
		karCukur = max(karCukur, karKazi);
		#endif
		float karDerin = karSeviye * 1.3 - (1.0 - karTutma) * 0.75 + (karGur - 0.5) * 0.55 + karCukur * 0.16 + karKazi * 0.26;
		float karYama = smoothstep(0.13, 0.21, karDerin);
		// Baslangic: yagan tanelerin yuvarlak kucuk lekeleri (7 cm ve 18 cm), seviye ve cukurlukla artar; uzakta ortalama kapsama
		float karYog = clamp((karSeviye * 2.6 + max(karCukur, 0.0) * 0.12) * (0.35 + 0.65 * karTutma), 0.0, 1.0);
		float karLeke = max(karTane(karD1 * karKonum.xz * 14.0, karYog), 0.8 * karTane(karD3 * karKonum.xz * 5.5 + 7.0, karYog));
		karLeke = mix(karYog * 0.30, karLeke, karIncelik);
		karKatsayi = max(karYama, karLeke) * smoothstep(0.1, 0.4, karYuz);
		vec3 karRenk = vec3(0.72, 0.76, 0.82) * (0.93 + 0.07 * karGurultu(karD2 * karKonum.xz * 14.0 + 1.7));
		diffuseColor.rgb = mix(diffuseColor.rgb, karRenk, karKatsayi);
	}
#endif
`;

  parca.roughnessmap_fragment += /* glsl */ `
${kosul}
	// Kar puruzlu ve mattir (karortusu.js)
	roughnessFactor = mix(roughnessFactor, 0.85, karKatsayi);
#endif
`;
}

// hava: hava.js (kar() 0-1, yagmur() 0-1), isikGucu: gokyuzu.isikGucu (gece 0, bulutlu günde düşük)
export function karOrtusuOlustur({ hava, isikGucu }) {
  const a = KAR_ORTU_AYAR;
  const adres = parseFloat(new URLSearchParams(location.search).get("karortusu"));
  const sabit = Number.isFinite(adres) ? Math.min(1, Math.max(0, adres)) : null;
  let seviye = sabit !== null ? sabit : hava.kar() > 0.5 ? a.baslangic : 0;

  function guncelle(gecen) {
    if (sabit !== null) return;
    const dt = Math.min(gecen, 0.1);
    const kar = hava.kar();
    if (kar > a.yagisEsigi) {
      seviye = Math.min(1, seviye + (kar / a.dolmaSuresi) * dt);
    } else {
      const yagmurHizi = 1 + (a.yagmurCarpani - 1) * Math.min(1, hava.yagmur() * 2);
      seviye = Math.max(0, seviye - (dt / a.erimeSuresi) * (0.5 + 1.5 * isikGucu()) * yagmurHizi);
    }
  }

  return { guncelle, seviye: () => seviye };
}
