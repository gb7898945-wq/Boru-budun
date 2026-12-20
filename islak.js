// islak.js — ISLAK GÖRÜNÜM (aşama 1.8.3.3, birinci yarı: yalnız görünüm)
// Tek bir sayı vardır: ıslaklık (0 kuru, 1 sırılsıklam). Yağmur yağarken yavaşça artar, yağmur dinince (güneşte daha hızlı) yavaşça azalır.
// Islaklık arttıkça sahnedeki TÜM standart malzemeler (arazi, çim, bitki, taş, döküntü, kül/tezek, kazılmış toprak, ayak izi...) şunu yapar:
//   (1) Renk koyulur ve biraz doygunlaşır (ıslak toprak/taş/ot): albedo -> albedo^1,3 x 0,9, karışım en çok %85.
//   (2) Pürüzlülük düşer (x0,55, en az 0,2): alçak güneşte yüzeyde ince parıltı.
// Yöntem (sis.js ile aynı kalıp): three.js shader parçaları (alphamap_fragment, roughnessmap_fragment) yamalanır; hiçbir malzemeye tek tek dokunulmaz.
// Malzemelere ortak bir değişken göndermenin yolu olmadığı için ıslaklık `fog.far` içine paketlenir (gokyuzu.js güneşin z'sini yazar, ana.js
// her karede `sahne.fog.far = islakKodla(gunesZ, seviye)` ile üzerine yazar): far = güneş z + 4 x kademe (kademe 0-31). sis.js'teki shader
// güneş z'sini buradan çözer. `fog.far`'ı doğrudan okuyan/yazan başka kod yazılmamalıdır. Sis kapalı (fog = false) bir malzeme ıslanmaz.
// Yerel ıslaklık (1.8.3.3b.3): bir malzeme `defines.ISLAK_YEREL` tanımlar ve shader'ında `float islakYerel` (0-1) yazarsa, o piksel için
// ıslaklık bu sayıyla çarpılır (kazılmış toprakta derin katman kuru kalır). `islakYerel`, alphamap_fragment'tan ÖNCE tanımlanmış olmalıdır.
// Sınama: adrese ?islak=0 ... 1 eklenirse ıslaklık o değerde sabit kalır (A/B karşılaştırma: ?islak=0 ile ?islak=1).
// Dikkat: shader içine ASCII dışı karakter (Türkçe harf) yazılmaz, yorumlar bile ASCII olmalıdır.
// Kullanım: islakKur() (ilk çizimden ÖNCE); const islak = islakOlustur({ hava, isikGucu });
//           her karede (gokyuzu.guncelle'den SONRA): islak.guncelle(gecen); sahne.fog.far = islakKodla(gunesYonu.z, islak.seviye());

import * as THREE from "three";

export const ISLAK_AYAR = {
  islanmaSuresi: 75, // sağanakta (yağmur 1) kuruden sırılsıklama (sn)
  kurumaSuresi: 360, // yağmur dinince tam ıslaktan kuruya (sn); güneşte ~2 kat hızlı, gecede ~2 kat yavaş
  yagmurEsigi: 0.05, // bu şiddetin altında yağmur sayılmaz (kurur)
  koyulasma: 0.85, // albedo karışımı (1 = tam ıslak renk)
  ustel: 1.3, // islak renk = renk^ustel x carpan
  carpan: 0.9,
  kazilmisEnAzOran: 0.85, // kazılmış toprakta ıslak renk, kuru rengin en az bu kadarı kalır (çok koyu humus siyaha çökmesin)
  puruzCarpani: 0.55, // ıslak pürüzlülük = pürüzlülük x bu
  enAzPuruz: 0.2,
  erimeIslanmaSuresi: 90, // kar-7: kar erirken (erime 1) kuruden erimeTavani'na ıslanma süresi (sn)
  erimeTavani: 0.85, // eriyen kar toprağı en çok bu ıslaklığa kadar ıslatır (çamur 0,4'te başlar, tam çamur 0,95)
};

// Islanma cephesi (1.8.3.3b.3): yağmur toprağa derinlemesine işlemez; ıslaklık arttıkça cephe derinleşir (kazma.js okur).
// Cephenin üstü ıslak, altı kuru; geçiş yumuşak. Derinlik (m) = taban + kalinlik x ıslaklık.
export const ISLAK_CEPHE = { taban: 0.1, kalinlik: 0.45, onYumusak: 0.12, arkaYumusak: 0.25, gurultu: 0.18 };
export const islakCepheDerinligi = (seviye) => ISLAK_CEPHE.taban + ISLAK_CEPHE.kalinlik * seviye;

export const ISLAK_KADEME = 31; // ıslaklığın paketlendiği kademe sayısı (fog.far içinde)
export const ISLAK_KADEME_SAYISI = ISLAK_KADEME; // karortusu.js için ad
export const KAR_KADEME = 127; // kar örtüsünün paketlendiği kademe sayısı (1.8.4.2): toplam kademe = ıslaklık (0-31) + 32 x kar (0-127)
// ana.js her karede: sahne.fog.far = islakKodla(gunesYonu.z, islak.seviye(), karOrtusu.seviye())
export function islakKodla(gunesZ, seviye, kar = 0) {
  const sinir = (v) => Math.min(1, Math.max(0, v));
  return gunesZ + 4 * (Math.round(sinir(seviye) * ISLAK_KADEME) + (ISLAK_KADEME + 1) * Math.round(sinir(kar) * KAR_KADEME));
}

const f = (sayi) => sayi.toFixed(5);

// three.js'in standart malzeme shader parçalarına ıslak görünümü ekler. İlk çizimden ÖNCE çağrılmalıdır.
export function islakKur() {
  const parca = THREE.ShaderChunk;
  const a = ISLAK_AYAR;
  if (typeof parca.alphamap_fragment !== "string" || typeof parca.roughnessmap_fragment !== "string") {
    console.warn("islak.js: three.js shader parcalari beklenen bicimde degil, islak gorunum eklenmedi.");
    return;
  }
  const islakDeger = `mod(floor((fogFar + 1.0) * 0.25), ${f(ISLAK_KADEME + 1)}) / ${f(ISLAK_KADEME)}`;   // kar kademesi (1.8.4.2) ustte paketli: yalniz alt 32 kademe islaklik
  parca.alphamap_fragment += /* glsl */ `
#ifdef USE_FOG
	// Islak gorunum (islak.js): renk koyulur ve doygunlasir
	float islakDeger = ${islakDeger};
	#ifdef ISLAK_YEREL
	islakDeger *= islakYerel;
	#endif
	if (islakDeger > 0.001) {
		#ifdef ISLAK_YEREL
		// Kazilmis toprak (yagmur-9): cok koyu humus ustelle siyaha cokuyordu; koyulasma orani alttan sinirlanir.
		// yagmur-11: sinir yalniz KAZILMIS piksellerde (islakKazilmis 1); kazma karesinin kazilmamis kismi (islakKazilmis 0) cevre arazisiyle
		// AYNI formulu kullanir, yoksa kare cevreden acik/kuru kaliyordu.
		vec3 islakOran = clamp(pow(max(diffuseColor.rgb, vec3(0.0)), vec3(${f(a.ustel - 1)})) * ${f(a.carpan)}, vec3(${f(a.kazilmisEnAzOran)}), vec3(1.0));
		vec3 islakRenkKazi = diffuseColor.rgb * islakOran;
		vec3 islakRenkDogal = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(${f(a.ustel)})) * ${f(a.carpan)};
		vec3 islakRenk = mix(islakRenkDogal, islakRenkKazi, islakKazilmis);
		#else
		vec3 islakRenk = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(${f(a.ustel)})) * ${f(a.carpan)};
		#endif
		diffuseColor.rgb = mix(diffuseColor.rgb, islakRenk, islakDeger * ${f(a.koyulasma)});
	}
#endif
`;
  parca.roughnessmap_fragment += /* glsl */ `
#ifdef USE_FOG
	// Islak yuzey daha puruzsuz (islak.js)
	float islakPuruz = ${islakDeger};
	#ifdef ISLAK_YEREL
	islakPuruz *= islakYerel;
	#endif
	roughnessFactor = mix(roughnessFactor, max(${f(a.enAzPuruz)}, roughnessFactor * ${f(a.puruzCarpani)}), islakPuruz);
#endif
`;
}

// hava: hava.js (yagmur() 0-1), isikGucu: gokyuzu.isikGucu (gece 0, bulutlu günde düşük),
// erime (isteğe bağlı, kar-7): karOrtusu.erimeHizi (0-1; kar eriyorken > 0) — eriyen kar toprağı ıslatır
export function islakOlustur({ hava, isikGucu, erime: erimeHizi }) {
  const a = ISLAK_AYAR;
  const adres = parseFloat(new URLSearchParams(location.search).get("islak"));
  const sabit = Number.isFinite(adres) ? Math.min(1, Math.max(0, adres)) : null;
  // Oyun zaten yağmurda açıldıysa (ör. ?hava=yagmurlu) toprak baştan ıslak başlar
  let seviye = sabit !== null ? sabit : hava.yagmur() > 0.5 ? 1 : 0;

  function guncelle(gecen) {
    if (sabit !== null) return;
    const dt = Math.min(gecen, 0.1);
    const yagmur = hava.yagmur();
    if (yagmur > a.yagmurEsigi) {
      seviye = Math.min(1, seviye + (yagmur / a.islanmaSuresi) * dt);
    } else if (erimeHizi && erimeHizi() > 0) {
      // kar-7 (1.8.4.5a): eriyen kar toprağı ıslatır (erimeTavani'na kadar); kar bitince normal kuruma başlar
      if (seviye < a.erimeTavani) seviye = Math.min(a.erimeTavani, seviye + (erimeHizi() / a.erimeIslanmaSuresi) * dt);
    } else {
      seviye = Math.max(0, seviye - (dt / a.kurumaSuresi) * (0.5 + 1.5 * isikGucu()));
    }
  }

  return { guncelle, seviye: () => seviye };
}
