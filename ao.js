// ao.js — ortam gölgesi (1.7.4), SSAO benzeri.
// Taşın dibi, kazığın dibi, kazılan çukur, tesviye şevi, kül/tezek yığınının dibi gibi köşe ve çatlaklarda
// ortam ışığının az ulaştığı yerleri hafifçe karartır (temas gölgesi).
//
// Nasıl çalışır (mevcut ton eşleme / sis / renk düzeltme zincirine DOKUNMAZ):
//  1) Ana çizim eskisi gibi doğrudan ekrana yapılır (ton eşleme, sis, renk düzeltme aynen).
//  2) Ardından sahne, yarım çözünürlüklü bir hedefe yalnız derinlik olarak ikinci kez çizilir
//     (gölge haritası yenilenmez; çim, bitki, böcek, toz, gökyüzü ve saydam şeyler dışarıda bırakılır).
//  3) Derinlikten görünür-uzay konumu ve yüzey eğimi çıkarılır, her piksel çevresinde 10 örnekle
//     "ne kadar kapalı" hesaplanır (yarıçap 0,9 m), sonra derinliğe duyarlı 4x4 yumuşatma yapılır.
//  4) Sonuç ekran görüntüsüne ÇARPMA karışımıyla bindirilir (1 = değişmez, <1 = koyu). Uzakta (35-85 m) söner.
//
// Maliyet: sahne ikinci kez (yalnız derinlik) çizilir + yarım çözünürlüklü üç tam ekran geçişi.
// Bu yüzden masaüstünde varsayılan AÇIK, dokunmatik cihazlarda varsayılan KAPALI; sol üstteki "AO" düğmesi
// (ya da O tuşu) ile her yerde açılıp kapatılır, seçim tarayıcıda saklanır.
// Adrese ?ao=ac veya ?ao=kapali eklenirse o oturumda varsayılanı ve saklanan seçimi geçersiz kılar (saklanmaz).

import * as THREE from "three";

// Ayarlar (telefonda/masaüstünde denerken buradan oynanır)
export const AO_AYAR = {
  yaricap: 0.9, // dünya birimi (m): bu mesafeye kadar olan komşu yüzeyler karartır
  guc: 1.7, // karartma gücü (0 = hiç; büyütürsen koyulaşır)
  esik: 0.14, // düz yüzeyde sahte karartmayı önleyen eğim payı (0-1); küçültürsen daha çok ayrıntı ama benek artar
  solmaBasi: 35, // bu uzaklıktan (m) sonra etki azalır
  solmaSonu: 85, // bu uzaklıkta (m) etki tamamen biter
  olcek: 0.5, // hesap çözünürlüğü (ekranın yarısı); 0,35 daha hızlı, 0,7 daha temiz
  ornek: 10, // piksel başına örnek sayısı (8-14 arası mantıklı)
};

const ANAHTAR = "bozkirObasi.ao.v1";

const ORTAK_KOKE = /* glsl */ `
	varying vec2 vUv;
	void main() {
		vUv = position.xy * 0.5 + 0.5;
		gl_Position = vec4( position.xy, 0.0, 1.0 );
	}
`;

// Ortak: paketlenmiş derinlikten görünür-uzay z'si (kamera -z'ye bakar, z negatif). Gökyüzü/boşluk = -1e5.
const ORTAK_DERINLIK = /* glsl */ `
	precision highp float;
	#include <packing>
	uniform sampler2D tDerinlik;
	uniform float uYakin, uUzak;
	float gorunurZ( vec2 uv ) {
		float d = unpackRGBAToDepth( texture2D( tDerinlik, uv ) );
		if ( d > 0.99995 ) return -1.0e5;
		return perspectiveDepthToViewZ( d, uYakin, uUzak );
	}
`;

function aoGolgelendirici(ornek) {
  return new THREE.ShaderMaterial({
    defines: { ORNEK: ornek },
    uniforms: {
      tDerinlik: { value: null }, uYakin: { value: 0.1 }, uUzak: { value: 1000 },
      uProj: { value: new THREE.Vector2(1, 1) }, uBoyut: { value: new THREE.Vector2(1, 1) },
      uYaricap: { value: 1 }, uGuc: { value: 1 }, uEsik: { value: 0.1 },
      uSolmaBasi: { value: 35 }, uSolmaSonu: { value: 85 },
    },
    vertexShader: ORTAK_KOKE,
    fragmentShader: ORTAK_DERINLIK + /* glsl */ `
	uniform vec2 uProj, uBoyut;
	uniform float uYaricap, uGuc, uEsik, uSolmaBasi, uSolmaSonu;
	varying vec2 vUv;
	vec3 konum( vec2 uv, float z ) {
		return vec3( ( uv * 2.0 - 1.0 ) * ( -z ) / uProj, z );
	}
	void main() {
		float z = gorunurZ( vUv );
		vec3 P = konum( vUv, z );
		// Egim ekran turevlerinden (dallanmadan ONCE hesaplanmali)
		vec3 N = normalize( cross( dFdx( P ), dFdy( P ) ) );
		if ( N.z < 0.0 ) N = -N;
		float solma = 1.0 - smoothstep( uSolmaBasi, uSolmaSonu, -z );
		if ( z < -9.0e4 || solma <= 0.0 ) { gl_FragColor = vec4( 1.0 ); return; }

		float donme = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853;
		float rUv = min( uYaricap * uProj.y * 0.5 / ( -z ), 0.12 );
		vec2 oran = vec2( uBoyut.y / uBoyut.x, 1.0 );
		float kapali = 0.0;
		for ( int i = 0; i < ORNEK; i++ ) {
			float t = ( float( i ) + 0.5 ) / float( ORNEK );
			float a = t * 6.2831853 * 2.5 + donme;
			vec2 uvS = vUv + vec2( cos( a ), sin( a ) ) * oran * rUv * ( 0.2 + 0.8 * t );
			float zs = gorunurZ( uvS );
			if ( zs < -9.0e4 ) continue;
			vec3 v = konum( uvS, zs ) - P;
			float d = length( v );
			float k = dot( v, N ) / max( d, 1.0e-4 );
			// uzaktaki (yaricapin otesindeki) yuzeyler karartmaz
			kapali += max( k - uEsik, 0.0 ) * ( 1.0 - smoothstep( 0.6 * uYaricap, 1.6 * uYaricap, d ) );
		}
		float ao = 1.0 - clamp( kapali / float( ORNEK ) * uGuc, 0.0, 1.0 );
		gl_FragColor = vec4( vec3( mix( 1.0, ao, solma ) ), 1.0 );
	}`,
    depthTest: false, depthWrite: false,
  });
}

function yumusatGolgelendirici() {
  return new THREE.ShaderMaterial({
    uniforms: {
      tDerinlik: { value: null }, uYakin: { value: 0.1 }, uUzak: { value: 1000 },
      tAo: { value: null }, uPiksel: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: ORTAK_KOKE,
    fragmentShader: ORTAK_DERINLIK + /* glsl */ `
	uniform sampler2D tAo;
	uniform vec2 uPiksel;
	varying vec2 vUv;
	void main() {
		float zm = gorunurZ( vUv );
		if ( zm < -9.0e4 ) { gl_FragColor = vec4( 1.0 ); return; }
		float toplam = 0.0, agirlik = 0.0;
		// 4x4 pencere, derinlik farki buyuk komsularin agirligi duser (kenarda tasma olmaz)
		for ( int x = -2; x < 2; x++ ) {
			for ( int y = -2; y < 2; y++ ) {
				vec2 uv = vUv + vec2( float( x ), float( y ) ) * uPiksel;
				float w = 1.0 / ( 1.0 + 40.0 * abs( gorunurZ( uv ) - zm ) / max( abs( zm ), 0.1 ) );
				toplam += texture2D( tAo, uv ).r * w;
				agirlik += w;
			}
		}
		gl_FragColor = vec4( vec3( toplam / max( agirlik, 1.0e-4 ) ), 1.0 );
	}`,
    depthTest: false, depthWrite: false,
  });
}

// olusturucu: WebGLRenderer, sahne, kamera, arazi: ana arazi (çukur deliği için), gizle: () => [çizilmeyecek nesneler]
export function aoOlustur({ olusturucu, sahne, kamera, arazi, gizle = () => [] }) {
  const a = AO_AYAR;
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const adres = new URLSearchParams(location.search).get("ao");
  let acik = !dokunmatik;
  try { const s = localStorage.getItem(ANAHTAR); if (s === "1") acik = true; else if (s === "0") acik = false; } catch (e) { /* saklama yok */ }
  if (adres === "ac") acik = true; else if (adres === "kapali") acik = false;

  // ---- Düğme ----
  const dugme = document.createElement("button");
  dugme.style.cssText = "position:fixed;left:12px;top:calc(12px + env(safe-area-inset-top,0px));z-index:12;" +
    "padding:8px 12px;border:0;border-radius:10px;background:rgba(0,0,0,.45);color:#fff;font:14px system-ui,sans-serif;" +
    "touch-action:none;user-select:none;";
  document.body.appendChild(dugme);
  function dugmeYaz() { dugme.textContent = "AO " + (acik ? "açık" : "kapalı"); dugme.style.opacity = acik ? "1" : "0.6"; }
  function degistir(deger) {
    acik = deger;
    dugmeYaz();
    try { localStorage.setItem(ANAHTAR, acik ? "1" : "0"); } catch (e) { /* saklama yok */ }
  }
  dugme.addEventListener("click", () => degistir(!acik));
  addEventListener("keydown", (o) => { if (o.code === "KeyO" && !o.repeat) degistir(!acik); });
  dugmeYaz();

  // ---- Geç kurulan kaynaklar (yalnız ilk açılışta) ----
  let hazir = false;
  let derinlikHedefi, aoHedefi, yumusakHedef;
  let aoMalzeme, yumusakMalzeme, birlestirMalzeme, ucgenSahne, ucgenKamera, ucgen;
  let derinlikMalzemesi, arazDerinlikMalzemesi;
  const boyut = new THREE.Vector2(), hedefBoyut = new THREE.Vector2();

  function kur() {
    const hedef = (ad) => new THREE.WebGLRenderTarget(2, 2, {
      minFilter: ad === "yumusak" ? THREE.LinearFilter : THREE.NearestFilter,
      magFilter: ad === "yumusak" ? THREE.LinearFilter : THREE.NearestFilter,
      depthBuffer: ad === "derinlik", stencilBuffer: false,
    });
    derinlikHedefi = hedef("derinlik");
    aoHedefi = hedef("ao");
    yumusakHedef = hedef("yumusak");

    derinlikMalzemesi = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    // Arazi malzemesi çukur açılan yerlerde piksel atar (tas.js); derinlik geçişi de aynı delikleri açmalı, yoksa
    // kazılan çukurun üstünü arazi kapatır. Arazinin kendi onBeforeCompile zinciri derinlik gölgelendiricisine uygulanır.
    arazDerinlikMalzemesi = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    const arazMalzeme = arazi.material;
    if (arazMalzeme && arazMalzeme.onBeforeCompile) {
      arazDerinlikMalzemesi.onBeforeCompile = (g, o) => arazMalzeme.onBeforeCompile.call(arazMalzeme, g, o);
      arazDerinlikMalzemesi.customProgramCacheKey = () => "ao-arazi-1";
    }

    aoMalzeme = aoGolgelendirici(a.ornek);
    yumusakMalzeme = yumusatGolgelendirici();
    // Çarpma: ekran * ao (kaynak 0, hedef = kaynak rengi)
    birlestirMalzeme = new THREE.ShaderMaterial({
      uniforms: { tAo: { value: null } },
      vertexShader: ORTAK_KOKE,
      fragmentShader: `uniform sampler2D tAo; varying vec2 vUv; void main() { gl_FragColor = vec4( vec3( texture2D( tAo, vUv ).r ), 1.0 ); }`,
      depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    // Tam ekran üçgeni
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    ucgen = new THREE.Mesh(g, aoMalzeme);
    ucgen.frustumCulled = false;
    ucgenSahne = new THREE.Scene();
    ucgenSahne.add(ucgen);
    ucgenKamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    hazir = true;
  }

  function boyutla() {
    olusturucu.getDrawingBufferSize(boyut);
    const w = Math.max(2, Math.floor(boyut.x * a.olcek)), h = Math.max(2, Math.floor(boyut.y * a.olcek));
    if (w === hedefBoyut.x && h === hedefBoyut.y) return;
    hedefBoyut.set(w, h);
    derinlikHedefi.setSize(w, h);
    aoHedefi.setSize(w, h);
    yumusakHedef.setSize(w, h);
  }

  // ---- Derinlik geçişi için sahneyi hazırla / geri al ----
  const gizlenenler = [], degisenler = [];
  let gizleKumesi = new Set();
  function gez(o) {
    if (!o.visible) return;
    if (gizleKumesi.has(o) || o.isPoints || o.isLine || o.isSprite) { o.visible = false; gizlenenler.push(o); return; }
    if (o.isMesh) {
      const m = o.material;
      if (Array.isArray(m) || !m || m.transparent || m.alphaTest > 0 || m.isShaderMaterial) { o.visible = false; gizlenenler.push(o); return; }
      degisenler.push(o, m);
      o.material = m === arazi.material ? arazDerinlikMalzemesi : derinlikMalzemesi;
    }
    for (let i = 0; i < o.children.length; i++) gez(o.children[i]);
  }

  const eskiRenk = new THREE.Color();

  // Ana çizimden SONRA her karede çağrılır (olusturucu.render(sahne, kamera)'dan sonra).
  function ciz() {
    if (!acik) return;
    if (!hazir) kur();
    boyutla();

    // 1) Derinlik geçişi
    gizleKumesi = new Set(gizle());
    gizlenenler.length = 0; degisenler.length = 0;
    for (let i = 0; i < sahne.children.length; i++) gez(sahne.children[i]);
    const arkaPlan = sahne.background;
    const eskiOtomatikGolge = olusturucu.shadowMap.autoUpdate;
    const eskiAlfa = olusturucu.getClearAlpha();
    olusturucu.getClearColor(eskiRenk);
    sahne.background = null;
    olusturucu.shadowMap.autoUpdate = false; // gölge haritası yeniden çizilmesin
    olusturucu.setClearColor(0xffffff, 1);
    olusturucu.setRenderTarget(derinlikHedefi);
    olusturucu.clear();
    olusturucu.render(sahne, kamera);
    // geri al
    for (let i = 0; i < degisenler.length; i += 2) degisenler[i].material = degisenler[i + 1];
    for (let i = 0; i < gizlenenler.length; i++) gizlenenler[i].visible = true;
    sahne.background = arkaPlan;
    olusturucu.shadowMap.autoUpdate = eskiOtomatikGolge;
    olusturucu.setClearColor(eskiRenk, eskiAlfa);

    // 2) Kapalılık hesabı (yarım çözünürlük)
    const e = kamera.projectionMatrix.elements;
    const u = aoMalzeme.uniforms;
    u.tDerinlik.value = derinlikHedefi.texture;
    u.uYakin.value = kamera.near; u.uUzak.value = kamera.far;
    u.uProj.value.set(e[0], e[5]);
    u.uBoyut.value.copy(hedefBoyut);
    u.uYaricap.value = a.yaricap; u.uGuc.value = a.guc; u.uEsik.value = a.esik;
    u.uSolmaBasi.value = a.solmaBasi; u.uSolmaSonu.value = a.solmaSonu;
    ucgen.material = aoMalzeme;
    olusturucu.setRenderTarget(aoHedefi);
    olusturucu.render(ucgenSahne, ucgenKamera);

    // 3) Derinliğe duyarlı yumuşatma
    const y = yumusakMalzeme.uniforms;
    y.tDerinlik.value = derinlikHedefi.texture; y.tAo.value = aoHedefi.texture;
    y.uYakin.value = kamera.near; y.uUzak.value = kamera.far;
    y.uPiksel.value.set(1 / hedefBoyut.x, 1 / hedefBoyut.y);
    ucgen.material = yumusakMalzeme;
    olusturucu.setRenderTarget(yumusakHedef);
    olusturucu.render(ucgenSahne, ucgenKamera);

    // 4) Ekrana çarparak bindir (ekran temizlenmez)
    birlestirMalzeme.uniforms.tAo.value = yumusakHedef.texture;
    ucgen.material = birlestirMalzeme;
    const eskiOtomatikTemizle = olusturucu.autoClear;
    olusturucu.autoClear = false;
    olusturucu.setRenderTarget(null);
    olusturucu.render(ucgenSahne, ucgenKamera);
    olusturucu.autoClear = eskiOtomatikTemizle;
  }

  return { ciz, acikMi: () => acik, ayarla: degistir };
}
