// karortusu.js — KAR ÖRTÜSÜ (aşama 1.8.4.2a: zemin, taş, döküntü ve diğer standart malzemeler; ot 1.8.4.2b'de)
// Tek bir sayı vardır: kar örtüsü seviyesi (0 yok, 1 tam kapalı). Kar yağarken yavaşça artar (sağanakta 180 sn'de boştan doluya),
// yağış dinince çok yavaş erir (900 sn; güneşte ~2 kat hızlı, gecede ~2 kat yavaş; yağmur altında 3 kat hızlı).
// Görünüm: islak.js ile aynı kalıp. Sahnedeki TÜM standart malzemelerin (arazi, taş, döküntü, kül/tezek, kalıntı, işaret...) shader parçaları
// yamalanır; hiçbir malzemeye tek tek dokunulmaz. Seviye `fog.far` içine paketlenir (islak.js `islakKodla`: far = güneş z + 4 x (ıslaklık kademesi 0-31
// + 32 x kar kademesi 0-127)); shader'lar buradan çözer. `fog.far`'ı doğrudan okuyan/yazan başka kod yazılmamalıdır.
// Nerede kar tutar? Piksel başına: yüzeyin yukarı bakışı (normal . yukarı), dünya konumuna bağlı üç katmanlı gürültü ve seviye:
//   derinlik = seviye x 1,3 - (1 - tutma) x 0,75 + (gürültü - 0,5) x 0,55; örtü = smoothstep(0,05; 0,28; derinlik); dik yüzeyde (taşın yanı) tutmaz.
//   Düşük seviyede kar önce düz yerlerin gürültü tepelerinde yama yama görünür, seviye arttıkça birleşir; eğimde daha geç ve ince tutar.
//   Taşın üstü beyazlar, yanı taş kalır; kazılmış çukurda (islakKazilmis) kar tutmaz.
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
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float karGurultu(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(karHash(i), karHash(i + vec2(1.0, 0.0)), f.x),
             mix(karHash(i + vec2(0.0, 1.0)), karHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

  parca.alphamap_fragment += /* glsl */ `
${kosul}
	// Kar ortusu (karortusu.js): fogFar icinden cozulen seviye, yuzeyin yukari bakisi ve dunya konumu gurultusuyle boyar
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
		float karGur = 0.55 * karGurultu(karKonum.xz * 0.35) + 0.30 * karGurultu(karKonum.xz * 1.7 + 3.0) + 0.15 * karGurultu(karKonum.xz * 7.0 - 9.0);
		float karTutma = smoothstep(0.35, 0.85, karYuz);
		float karDerin = karSeviye * 1.3 - (1.0 - karTutma) * 0.75 + (karGur - 0.5) * 0.55;
		karKatsayi = smoothstep(0.05, 0.28, karDerin) * smoothstep(0.1, 0.4, karYuz);
		#ifdef ISLAK_YEREL
		karKatsayi *= 1.0 - islakKazilmis;
		#endif
		vec3 karRenk = vec3(0.72, 0.76, 0.82) * (0.93 + 0.07 * karGurultu(karKonum.xz * 14.0 + 1.7));
		diffuseColor.rgb = mix(diffuseColor.rgb, karRenk, karKatsayi * 0.96);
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
