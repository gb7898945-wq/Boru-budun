// karortusu.js — KAR ÖRTÜSÜ (aşama 1.8.4.2a: zemin, taş, döküntü ve diğer standart malzemeler; ot 1.8.4.2b'de)
// kar-3: (1) yatay çizgi/şerit sorunu giderildi (sağlam karma + dönük katmanlar); (2) başlangıç yuvarlak tane lekeleri; (3) çukurlar (alçak yer ve kazılmış çukur) önce ve daha çok dolar; kazılmış çukur artık karsız değil.
// kar-7 (1.8.4.5a): `erimeHizi()` (0-1) eklendi: kar erirken > 0; islak.js (toprak ıslanır) ve birikinti.js (su birikir) okur. Çamur (camur.js) ve su (birikinti.js) `karKatsayi`'yı okuyup kar örtüsünün altında görünmez.
// kar-6 (1.8.4.4): kazilan yerde (ISLAK_YEREL tanimli malzeme = kazma.js) genel kar yamasi bastirilir (vDerin); yerine cukur duvarinda kazma.js'in kar katmani (kazmaKarK) ve cukur tabaninda kazidan SONRA yagan yeni kar (vKarSev) gelir. Eski "cukur kendiliginden kar ile dolar" (karKazi) kaldirildi.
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
  kalinlik: 0.14, // tam karda en kalın kar (m); cim.js uKarKalinlik ile aynı
};

const f = (sayi) => sayi.toFixed(5);

// ---- Işlemci (CPU) eşdeğeri (kar-5): ayak izi (ayakizi.js) ve yürüme hızı (yuzey.js) için ----
// Gölgelendiricideki kar örtüsünün (alphamap_fragment) düz zemin için AYNI formülü; çukurluk bonusu `cukurluk` (harita.js suCukurlugu().cukur, m) verilirse eklenir.
// Dönen: { kapsama: 0-1 (zemin bu noktada ne kadar karlı), kalinlik: m (en çok KAR_ORTU_AYAR.kalinlik), oran: kalinlik / en çok kalınlık (0-1) }.
// Kafes karması ve katmanlar gölgelendiriciyle aynıdır (kayan nokta küçük farkları gürültüyü etkilemez, gürültü yumuşaktır).
const kesir = (a) => a - Math.floor(a);
function karHashCpu(px, py) {
  px = ((px % 289) + 289) % 289; py = ((py % 289) + 289) % 289;
  let a = kesir(px * 0.1031), b = kesir(py * 0.1031), c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return kesir((a + b) * c);
}
function karGurultuCpu(px, py) {
  const ix = Math.floor(px), iy = Math.floor(py);
  let fx = px - ix, fy = py - iy;
  fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = karHashCpu(ix, iy), b = karHashCpu(ix + 1, iy), c = karHashCpu(ix, iy + 1), d = karHashCpu(ix + 1, iy + 1);
  return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
}
const adimlik = (k0, k1, x) => { const t = Math.min(1, Math.max(0, (x - k0) / (k1 - k0))); return t * t * (3 - 2 * t); };
// kar-9 (1.8.4.5c): gürültü kısmı ayrıldı (konuma bağlı, seviyeden bağımsız; döküntü her öğe için bir kez hesaplayıp saklar). Sayılar karKalinligi ile birebir aynı.
export function karGurultuDegeri(x, z) {
  // d1: (0.8x + 0.6z, -0.6x + 0.8z); d2: (0.36x - 0.93z, 0.93x + 0.36z); d3: (-0.6x + 0.8z, -0.8x - 0.6z)
  return 0.45 * karGurultuCpu(0.35 * (0.8 * x + 0.6 * z), 0.35 * (-0.6 * x + 0.8 * z))
    + 0.30 * karGurultuCpu(1.7 * (0.36 * x - 0.93 * z) + 3, 1.7 * (0.93 * x + 0.36 * z) + 3)
    + 0.25 * karGurultuCpu(7 * (-0.6 * x + 0.8 * z) - 9, 7 * (-0.8 * x - 0.6 * z) - 9)
    + 0.10 * karGurultuCpu(23 * (0.8 * x + 0.6 * z) + 5, 23 * (-0.6 * x + 0.8 * z) + 5);
}
export function karKalinligi(x, z, seviye, cukurluk = 0, hedef = {}) {
  return karKalinligiG(karGurultuDegeri(x, z), seviye, cukurluk, hedef, karEriyik(x, z));
}
// eriyik (0-1): 1.9.5.3 ateşin eritip açtığı zemin; kar kapsaması ve kalınlığı bu kadar azalır (gölgelendirici ile aynı formül, karEriyik)
export function karKalinligiG(g, seviye, cukurluk = 0, hedef = {}, eriyik = 0) {
  const cukur = Math.min(1, Math.max(-0.6, cukurluk / 0.45));
  const derin = seviye * 1.3 + (g - 0.5) * 0.55 + cukur * 0.16;
  const kalan = 1 - eriyik;
  hedef.kapsama = adimlik(0.13, 0.21, derin) * kalan;
  hedef.oran = adimlik(0.13, 1.1, derin) * kalan;
  hedef.kalinlik = KAR_ORTU_AYAR.kalinlik * hedef.oran;
  return hedef;
}

// ---- 1.9.5.3: ateşin eritip açtığı zemin ----
// En çok 3 sıcak kaynak: Vector4(x, z, yarıçap m, güç 0-1). `ShaderLib.standard/physical.uniforms.uKarSicak` bu dizinin Vector4 nesnelerini PAYLAŞIR
// (three.js uniform dizilerini kopyalarken elemanları kopyalamaz), böylece her standart malzeme her karede güncel değeri görür; malzeme başına iş yok.
export const KAR_SICAK_N = 3;
const sicakVek = Array.from({ length: KAR_SICAK_N }, () => new THREE.Vector4(0, 0, 1, 0));
let sicakKademe = 0;
// liste: [{ x, z, yaricap, guc }] (ates.js `sicaklar()`); fazlası yok sayılır, eksiği sıfırlanır. Döküntü (dokuntu.js) kademe değişince yeniden gömülür.
export function karSicakAyarla(liste) {
  let kademe = 0;
  for (let i = 0; i < KAR_SICAK_N; i++) {
    const k = liste[i], v = sicakVek[i];
    if (k && k.guc > 0.001) { v.set(k.x, k.z, k.yaricap, k.guc); kademe += Math.round(k.guc * k.yaricap * 6); }
    else v.set(0, 0, 1, 0);
  }
  sicakKademe = kademe;
}
export function karSicakKademe() { return sicakKademe; }
// CPU eşdeğeri (gölgelendiricideki karEriyik ile aynı): 0 = kar eriyiği yok, 1 = zemin tamamen açık
export function karEriyik(x, z) {
  let en = 0;
  for (let i = 0; i < KAR_SICAK_N; i++) {
    const v = sicakVek[i];
    if (v.w <= 0.001) continue;
    let d = Math.sqrt((x - v.x) * (x - v.x) + (z - v.y) * (z - v.y));
    if (d > v.z * 1.6) continue;
    d *= 1 + (karGurultuCpu(1.7 * x + 11, 1.7 * z + 11) - 0.5) * 0.5;
    en = Math.max(en, v.w * (1 - adimlik(0.55 * v.z, v.z, d)));
  }
  return en;
}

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

  // 1.9.5.3: ates cevresinde eriyen kar icin ortak uniform (Vector4 nesneleri paylasilir, bkz. karSicakAyarla)
  for (const ad of ["standard", "physical"]) {
    const sh = THREE.ShaderLib[ad];
    if (sh) sh.uniforms.uKarSicak = { value: sicakVek };
  }
  parca.common += /* glsl */ `
#if defined(USE_FOG) && defined(STANDARD) && !defined(KAR_YOK)
uniform vec4 uKarSicak[${KAR_SICAK_N}];
#endif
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
	float karKazmaMaske = 0.0;
	#ifdef ISLAK_YEREL
	karKazmaMaske = clamp(vDerin / 0.05, 0.0, 1.0);
	#endif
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
			+ (0.15 + 0.10 * karIncelik) * karGurultu(karD3 * karKonum.xz * 7.0 - 9.0);
		// Performans (fps-6): bu terimin agirligi karIncelik ile carpilir; 36 m'den uzakta katkisi zaten 0,
		// o yuzden gurultu COZELEMESI de uzakta atlanir (sonuc matematiksel olarak birebir ayni, gorsel fark yok).
		if (karIncelik > 0.001) {
			karGur += 0.10 * karIncelik * karGurultu(karD1 * karKonum.xz * 23.0 + 5.0);
		}
		float karTutma = smoothstep(0.35, 0.85, karYuz);
		// 1.9.5.3: atesin erittigi zemin (karEriyik: 1 = tamamen acik) ve erime kenarinda islak/sulu kar halkasi (karKenar)
		float karEriyik = 0.0, karKenar = 0.0;
		for (int ki = 0; ki < ${KAR_SICAK_N}; ki++) {
			vec4 ks = uKarSicak[ki];
			if (ks.w > 0.001) {
				float kd = length(karKonum.xz - ks.xy);
				if (kd < ks.z * 1.6) {
					kd *= 1.0 + (karGurultu(karKonum.xz * 1.7 + 11.0) - 0.5) * 0.5;
					karEriyik = max(karEriyik, ks.w * (1.0 - smoothstep(0.55 * ks.z, ks.z, kd)));
					karKenar = max(karKenar, ks.w * smoothstep(0.4 * ks.z, 0.7 * ks.z, kd) * (1.0 - smoothstep(0.7 * ks.z, 1.05 * ks.z, kd)));
				}
			}
		}
		// Cukurluk: alcak yerde (vBirik.x, harita.js) ve kazilmis cukurda (vDerin) kar once ve daha cok birikir; tepecikte az.
		float karCukur = 0.0;
		#ifdef KAR_BIRIK
		karCukur = clamp(vBirik.x / 0.45, -0.6, 1.0);
		#endif
		float karDerin = karSeviye * 1.3 - (1.0 - karTutma) * 0.75 + (karGur - 0.5) * 0.55 + karCukur * 0.16;
		float karYama = smoothstep(0.13, 0.21, karDerin);
		// Baslangic: yagan tanelerin yuvarlak kucuk lekeleri (7 cm ve 18 cm), seviye ve cukurlukla artar; uzakta ortalama kapsama
		float karYog = clamp((karSeviye * 2.6 + max(karCukur, 0.0) * 0.12) * (0.35 + 0.65 * karTutma), 0.0, 1.0);
		// Performans (fps-6): karIncelik=0 oldugunda mix() zaten karYog*0.30'a esitleniyordu, karTane()
		// cagrilari (2 x ~4 hash) bosa hesaplaniyordu. Uzakta (36 m+) atlanir, sonuc matematiksel olarak ayni.
		float karLeke = karYog * 0.30;
		if (karIncelik > 0.001) {
			float karLekeYakin = max(karTane(karD1 * karKonum.xz * 14.0, karYog), 0.8 * karTane(karD3 * karKonum.xz * 5.5 + 7.0, karYog));
			karLeke = mix(karYog * 0.30, karLekeYakin, karIncelik);
		}
		karKatsayi = max(karYama, karLeke) * smoothstep(0.1, 0.4, karYuz) * (1.0 - karKazmaMaske) * (1.0 - karEriyik);
		#ifdef ISLAK_YEREL
		// kar-6: kazilmis cukurun tabanina, kazidan sonra yagan yeni kar (kalinlik m); yalniz yukari bakan yuzeyde
		float karYeniM = ${f(KAR_ORTU_AYAR.kalinlik)} * clamp((karSeviye - vKarSev) * 1.6, 0.0, 1.0);
		karKatsayi = max(karKatsayi, smoothstep(0.003, 0.03, karYeniM) * karTutma * karKazmaMaske);
		#endif
		vec3 karRenk = vec3(0.72, 0.76, 0.82) * (0.93 + 0.07 * karGurultu(karD2 * karKonum.xz * 14.0 + 1.7)) * (1.0 - 0.2 * karKenar);
		diffuseColor.rgb = mix(diffuseColor.rgb, karRenk, karKatsayi);
	}
	#ifdef ISLAK_YEREL
	// kar-6 (1.8.4.4): cukur duvarindaki kar katmani (kazma.js kazmaKarK, kalinlik kazi aninda kaydedilir); seviye 0 olsa da kalir
	{
		float karKazmaK = kazmaKarK * karKazmaMaske;
		diffuseColor.rgb = mix(diffuseColor.rgb, kazmaKarRenk, karKazmaK);
		karKatsayi = max(karKatsayi, karKazmaK);
	}
	#endif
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
  let erime = 0; // kar-7: kar su an eriyor mu (0-1); islak.js ve birikinti.js okur (eriyen kar toprağı ıslatır, birikinti doldurur)

  function guncelle(gecen) {
    if (sabit !== null) return;
    const dt = Math.min(gecen, 0.1);
    const kar = hava.kar();
    if (kar > a.yagisEsigi) {
      erime = 0;
      seviye = Math.min(1, seviye + (kar / a.dolmaSuresi) * dt);
    } else {
      erime = seviye > 0.02 ? Math.min(1, 0.4 + 0.6 * isikGucu()) : 0; // güneşli günde daha hızlı erir ve daha çok su verir
      const yagmurHizi = 1 + (a.yagmurCarpani - 1) * Math.min(1, hava.yagmur() * 2);
      seviye = Math.max(0, seviye - (dt / a.erimeSuresi) * (0.5 + 1.5 * isikGucu()) * yagmurHizi);
    }
  }

  return { guncelle, seviye: () => seviye, erimeHizi: () => erime };
}
