// renk.js — renk ve ton (1.7.3).
// Dört küçük iş, hepsi ucuz (ekstra render geçişi yok, yeni THREE sınıfı yok):
//  1) Renk düzeltme: ACES ton eşlemeden HEMEN SONRA her malzemeye (arazi, çim, taş, gökyüzü...) uygulanan hafif ayar:
//     gölgede çok az soğuk, ışıkta çok az sıcak (kuru bozkır, toz ve deri tonu), hafif doygunluk ve yumuşak S eğrisi.
//     three.js'in tonemapping_fragment shader parçası değiştirilir (sis.js ve golge.js ile aynı yöntem); ilk çizimden ÖNCE çağrılmalı.
//  2) Pozlama: gün doğumu/batımında biraz açık ve sıcak, öğlen doğal (biraz kısık, beyaz patlamasın), gece nötr.
//     Değişim yumuşaktır (anlık sıçrama yok).
//  3) Vinyet: kenarlarda çok hafif kararma; öğlen az, alacakaranlıkta ve gece biraz fazla; gün doğumu/batımında renk sıcak kahve.
//  4) İnce film tanesi: 128 px'lik, kodla üretilen sıfır ortalamalı gürültü; yavaşça kayar (hareket azaltma ayarı açıksa durur).
//
// Karşılaştırma için: adrese ?renk=kapali eklenirse 1-4 tamamen kapalıdır (eski görünüm).
// Vinyet ve tane iki ince HTML katmanıdır (arayüzün ALTINDA, dokunmayı engellemez).

import * as THREE from "three";

export const RENK_ACIK = new URLSearchParams(location.search).get("renk") !== "kapali";

// Ayarlar (telefonda denerken buradan oynanır)
export const RENK_AYAR = {
  doygunluk: 1.05, // 1 = değişmez
  golgeTonu: [0.97, 0.99, 1.03], // karanlık bölgelerin renk çarpanı (kırmızı, yeşil, mavi): hafif soğuk
  isikTonu: [1.03, 1.0, 0.95], // aydınlık bölgelerin çarpanı: hafif sıcak
  kontrast: 0.08, // yumuşak S eğrisi gücü (0 = kapalı)
  // Pozlama (three.js varsayılanı 1.0). ogle: güneş yüksekken; alacak: doğuş/batış; gece
  pozlama: { ogle: 0.97, alacak: 1.08, gece: 1.3 }, // gece 1,3: göz karanlığa alışır (1.9.1); pozlamaHizi ile yumuşak geçer
  pozlamaHizi: 0.8, // yumuşak izleme hızı (1/sn)
  // Vinyet: alfa = kenardaki karanlık (0-1), ic = merkezden bu orandan sonra başlar
  vinyet: {
    ogle: 0.16, alacak: 0.28, gece: 0.32,
    renkOgle: [8, 10, 12], renkAlacak: [38, 18, 8], renkGece: [4, 6, 12],
    ic: 0.5,
  },
  // Film tanesi: guc = katmanın en çok görünürlüğü (0-1; 0 = kapalı), boyut piksel, hiz = saniyede kaç kez yer değiştirir
  tane: { guc: 0.035, boyut: 128, hiz: 10 },
};

// Yalnız ASCII (shader içi). c: ton eşlemeden sonraki doğrusal renk (0-1).
const RENK_ISLEVI = /* glsl */ `
vec3 renkDuzelt( vec3 c ) {
	c = clamp( c, 0.0, 1.0 );
	float lum = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	c = mix( vec3( lum ), c, ${RENK_AYAR.doygunluk.toFixed(3)} );
	c *= mix( vec3( ${RENK_AYAR.golgeTonu.map((x) => x.toFixed(3)).join(", ")} ), vec3( ${RENK_AYAR.isikTonu.map((x) => x.toFixed(3)).join(", ")} ), smoothstep( 0.05, 0.75, lum ) );
	// S egrisi, algisal uzayda (karekok) uygulanir ki golgeler cokmesin
	vec3 g = sqrt( clamp( c, 0.0, 1.0 ) );
	g = mix( g, g * g * ( 3.0 - 2.0 * g ), ${RENK_AYAR.kontrast.toFixed(3)} );
	return g * g;
}
`;

// Renk düzeltmeyi shader'a ekler. İlk çizimden ÖNCE çağrılmalıdır.
export function renkKur() {
  if (!RENK_ACIK) return;
  const parca = THREE.ShaderChunk;
  const aranan = "gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );";
  if (!parca.tonemapping_fragment.includes(aranan) || typeof parca.tonemapping_pars_fragment !== "string") {
    console.warn("renk.js: three.js ton eşleme shader'ı beklenen biçimde değil, renk düzeltme eklenmedi.");
    return;
  }
  parca.tonemapping_pars_fragment += RENK_ISLEVI;
  parca.tonemapping_fragment = parca.tonemapping_fragment.replace(aranan, aranan + "\n\tgl_FragColor.rgb = renkDuzelt( gl_FragColor.rgb );");
}

const yumusak = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// olusturucu: WebGLRenderer, gunesYonu: güneşe doğru birim yön (gokyuzu.js günceller), isikGucu: gokyuzu.isikGucu (gece 0)
export function renkOlustur({ olusturucu, gunesYonu, isikGucu }) {
  if (!RENK_ACIK) return { guncelle() {} };
  const a = RENK_AYAR;

  // Vinyet katmanı
  const vinyet = document.createElement("div");
  vinyet.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:1;";
  document.body.appendChild(vinyet);

  // Film tanesi: ortalaması sıfır (beyaz ve siyah benekler, rastgele saydamlık); katman saydamlığı gücü belirler.
  let tane = null;
  if (a.tane.guc > 0) {
    const boyut = a.tane.boyut;
    const tuval = document.createElement("canvas");
    tuval.width = tuval.height = boyut;
    const baglam = tuval.getContext("2d");
    const veri = baglam.createImageData(boyut, boyut);
    for (let i = 0; i < boyut * boyut; i++) {
      const r = Math.random() * 2 - 1;
      const k = r > 0 ? 255 : 0;
      veri.data[i * 4] = veri.data[i * 4 + 1] = veri.data[i * 4 + 2] = k;
      veri.data[i * 4 + 3] = Math.round(Math.abs(r) * 255);
    }
    baglam.putImageData(veri, 0, 0);
    // Kayma adımları: rastgele ama sabit konumlar (her açılışta aynı)
    let tohum = 7;
    const rast = () => ((tohum = (tohum * 16807) % 2147483647) / 2147483647);
    const adimlar = 8;
    let kare = "";
    for (let i = 0; i < adimlar; i++) {
      kare += `${Math.round((i / adimlar) * 100)}%{transform:translate(${Math.round(rast() * -boyut)}px,${Math.round(rast() * -boyut)}px)}`;
    }
    const stil = document.createElement("style");
    stil.textContent = `@keyframes renkTane{${kare}}
      @media (prefers-reduced-motion:no-preference){#renkTane{animation:renkTane ${(adimlar / a.tane.hiz).toFixed(3)}s steps(1,end) infinite}}`;
    document.head.appendChild(stil);
    tane = document.createElement("div");
    tane.id = "renkTane";
    // Katman ekrandan bir döşeme boyu büyüktür ki kayarken kenar boşalmasın.
    tane.style.cssText = `position:fixed;left:0;top:0;width:calc(100% + ${boyut}px);height:calc(100% + ${boyut}px);` +
      `pointer-events:none;z-index:1;opacity:${a.tane.guc};background-image:url(${tuval.toDataURL()});background-size:${boyut}px ${boyut}px;`;
    document.body.appendChild(tane);
  }

  // Yumuşak izlenen değerler (ilk karede hedefe atlar)
  const durum = { pozlama: a.pozlama.ogle, alfa: a.vinyet.ogle, renk: a.vinyet.renkOgle.slice(), hazir: false };
  let sonYazilan = "", gecenSayac = 0;

  function guncelle(gecen) {
    const gunduz = isikGucu() > 0;
    // Güneş alçakken 1 (doğuş/batış), yüksekken 0; gece ayrı.
    const alcak = gunduz ? 1 - yumusak(0.18, 0.6, gunesYonu.y) : 0;
    let hedefPozlama, hedefAlfa, hedefRenk;
    if (gunduz) {
      hedefPozlama = a.pozlama.ogle + (a.pozlama.alacak - a.pozlama.ogle) * alcak;
      hedefAlfa = a.vinyet.ogle + (a.vinyet.alacak - a.vinyet.ogle) * alcak;
      hedefRenk = a.vinyet.renkOgle.map((x, i) => x + (a.vinyet.renkAlacak[i] - x) * alcak);
    } else {
      hedefPozlama = a.pozlama.gece;
      hedefAlfa = a.vinyet.gece;
      hedefRenk = a.vinyet.renkGece;
    }
    const k = durum.hazir ? 1 - Math.exp(-Math.min(gecen, 0.1) * a.pozlamaHizi) : 1;
    durum.hazir = true;
    durum.pozlama += (hedefPozlama - durum.pozlama) * k;
    durum.alfa += (hedefAlfa - durum.alfa) * k;
    for (let i = 0; i < 3; i++) durum.renk[i] += (hedefRenk[i] - durum.renk[i]) * k;
    olusturucu.toneMappingExposure = durum.pozlama;

    // Vinyet stilini sık yazma (yalnız ~4 kez/sn ve değişince)
    gecenSayac += gecen;
    if (gecenSayac < 0.25 && sonYazilan) return;
    gecenSayac = 0;
    const r = Math.round(durum.renk[0]), g = Math.round(durum.renk[1]), b = Math.round(durum.renk[2]);
    const metin = `radial-gradient(ellipse at center, rgba(${r},${g},${b},0) ${Math.round(a.vinyet.ic * 100)}%, rgba(${r},${g},${b},${durum.alfa.toFixed(3)}) 100%)`;
    if (metin !== sonYazilan) {
      vinyet.style.background = metin;
      sonYazilan = metin;
    }
  }

  return { guncelle };
}
