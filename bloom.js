// bloom.js — yumuşak ışıma (1.7.5).
// Yalnız gerçekten parlak şeylerin (şimdilik güneş ve ay diski, güneşe bakınca ufuktaki parlama) çevresine
// yumuşak bir ışıma yayar. Ateş ve gece ışıkları henüz yok (1.9); onlar eklenince aynı eşik onları da kendiliğinden yakalar.
//
// Nasıl çalışır (mevcut ton eşleme / sis / renk düzeltme / AO zincirine DOKUNMAZ, ao.js ile aynı kalıp):
//  1) Ana çizim ve AO eskisi gibi ekrana yapılır.
//  2) Ekran görüntüsü bir dokuya kopyalanır (copyFramebufferToTexture; sahne ikinci kez çizilmez).
//  3) Parlak geçiş: yalnız eşiğin üstündeki parlaklık kalır (yumuşak diz ile), yarım çözünürlükte.
//  4) Dört kademe aşağı örnekleme (çift Kawase bulanıklığı), sonra aynı yoldan yukarı toplanır; geniş ve yumuşak ışıma çıkar.
//  5) Sonuç ekrana TOPLAMA karışımıyla bindirilir (siyah = değişmez).
//
// Maliyet: tam ekran bir kopya + küçülen hedeflerde birkaç ucuz geçiş. Sahne yeniden çizilmez.
// Varsayılan: her yerde AÇIK (dokunmatikte daha düşük çözünürlükte). Sol üstte AO düğmesinin altında "Işıma" düğmesi,
// masaüstünde B tuşu ile açılıp kapatılır; seçim tarayıcıda saklanır.
// Adrese ?bloom=ac veya ?bloom=kapali eklenirse o oturumda her şeyi geçersiz kılar (saklanmaz).

import * as THREE from "three";

// Ayarlar (telefonda/masaüstünde denerken buradan oynanır)
export const BLOOM_AYAR = {
  esik: 0.93, // bu parlaklığın (0-1, ekranda görünen) altı ışımaz; gün batımı ufuk pusu 0,80-0,89, güneş diski ~1,0 ölçüldü
  diz: 0.05, // eşik çevresinde yumuşak geçiş genişliği
  guc: 0.45, // ışıma gücü (0 = hiç); ince ve gerçekçiliği bozmayan ışıma için düşük tutuldu
  kademeAgirligi: 0.6, // her yukarı toplamada alt kademenin payı; küçüldükçe ışıma daha dar ve sönük olur
  kademe: 4, // aşağı/yukarı kademe sayısı; çoksa ışıma daha geniş yayılır
  olcek: 0.5, // ilk kademenin çözünürlüğü (ekranın yarısı)
  dokunmatikOlcek: 0.33, // dokunmatik cihazda daha düşük, daha hızlı
};

const ANAHTAR = "bozkirObasi.bloom.v1";

const KOKE = /* glsl */ `
	varying vec2 vUv;
	void main() {
		vUv = position.xy * 0.5 + 0.5;
		gl_Position = vec4( position.xy, 0.0, 1.0 );
	}
`;

function parlakGolgelendirici() {
  return new THREE.ShaderMaterial({
    uniforms: {
      tEkran: { value: null }, uPiksel: { value: new THREE.Vector2(1, 1) },
      uEsik: { value: 0.8 }, uDiz: { value: 0.12 },
    },
    vertexShader: KOKE,
    fragmentShader: /* glsl */ `
	precision highp float;
	uniform sampler2D tEkran;
	uniform vec2 uPiksel;
	uniform float uEsik, uDiz;
	varying vec2 vUv;
	// Renk tonu korunur; yalnız eşiğin üstündeki kısım kalır (0-1'e ölçeklenir).
	vec3 parlak( vec3 c ) {
		float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
		float yumusak = clamp( l - uEsik + uDiz, 0.0, 2.0 * uDiz );
		yumusak = yumusak * yumusak / ( 4.0 * uDiz + 1.0e-4 );
		float kalan = max( yumusak, l - uEsik ) / ( 1.0 - uEsik + 1.0e-4 );
		return c * ( kalan / max( l, 1.0e-4 ) );
	}
	void main() {
		vec3 s = parlak( texture2D( tEkran, vUv + vec2( -uPiksel.x, -uPiksel.y ) ).rgb )
			+ parlak( texture2D( tEkran, vUv + vec2( uPiksel.x, -uPiksel.y ) ).rgb )
			+ parlak( texture2D( tEkran, vUv + vec2( -uPiksel.x, uPiksel.y ) ).rgb )
			+ parlak( texture2D( tEkran, vUv + vec2( uPiksel.x, uPiksel.y ) ).rgb );
		gl_FragColor = vec4( s * 0.25, 1.0 );
	}`,
    depthTest: false, depthWrite: false,
  });
}

// Çift Kawase aşağı örnekleme: kaynak dokunun piksel boyutu uPiksel.
function asagiGolgelendirici() {
  return new THREE.ShaderMaterial({
    uniforms: { tKaynak: { value: null }, uPiksel: { value: new THREE.Vector2(1, 1) } },
    vertexShader: KOKE,
    fragmentShader: /* glsl */ `
	precision highp float;
	uniform sampler2D tKaynak;
	uniform vec2 uPiksel;
	varying vec2 vUv;
	void main() {
		vec2 h = uPiksel;
		vec3 s = texture2D( tKaynak, vUv ).rgb * 4.0;
		s += texture2D( tKaynak, vUv + vec2( -h.x, -h.y ) ).rgb;
		s += texture2D( tKaynak, vUv + vec2( h.x, -h.y ) ).rgb;
		s += texture2D( tKaynak, vUv + vec2( -h.x, h.y ) ).rgb;
		s += texture2D( tKaynak, vUv + vec2( h.x, h.y ) ).rgb;
		gl_FragColor = vec4( s * 0.125, 1.0 );
	}`,
    depthTest: false, depthWrite: false,
  });
}

// Çift Kawase yukarı örnekleme; hedefin üstüne TOPLANIR (hedef temizlenmez). uPiksel: kaynağın (küçük doku) piksel boyutu.
function yukariGolgelendirici() {
  return new THREE.ShaderMaterial({
    uniforms: { tKaynak: { value: null }, uPiksel: { value: new THREE.Vector2(1, 1) }, uAgirlik: { value: 0.6 } },
    vertexShader: KOKE,
    fragmentShader: /* glsl */ `
	precision highp float;
	uniform sampler2D tKaynak;
	uniform vec2 uPiksel;
	uniform float uAgirlik;
	varying vec2 vUv;
	void main() {
		vec2 h = uPiksel * 0.5;
		vec3 s = texture2D( tKaynak, vUv + vec2( -h.x * 2.0, 0.0 ) ).rgb;
		s += texture2D( tKaynak, vUv + vec2( -h.x, h.y ) ).rgb * 2.0;
		s += texture2D( tKaynak, vUv + vec2( 0.0, h.y * 2.0 ) ).rgb;
		s += texture2D( tKaynak, vUv + vec2( h.x, h.y ) ).rgb * 2.0;
		s += texture2D( tKaynak, vUv + vec2( h.x * 2.0, 0.0 ) ).rgb;
		s += texture2D( tKaynak, vUv + vec2( h.x, -h.y ) ).rgb * 2.0;
		s += texture2D( tKaynak, vUv + vec2( 0.0, -h.y * 2.0 ) ).rgb;
		s += texture2D( tKaynak, vUv + vec2( -h.x, -h.y ) ).rgb * 2.0;
		gl_FragColor = vec4( s / 12.0 * uAgirlik, 1.0 );
	}`,
    depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
}

// Ekrana toplama: ekran + ışıma * güç
function birlestirGolgelendirici() {
  return new THREE.ShaderMaterial({
    uniforms: { tIsima: { value: null }, uGuc: { value: 1 } },
    vertexShader: KOKE,
    fragmentShader: `uniform sampler2D tIsima; uniform float uGuc; varying vec2 vUv; void main() { gl_FragColor = vec4( texture2D( tIsima, vUv ).rgb * uGuc, 1.0 ); }`,
    depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
}

// olusturucu: WebGLRenderer. Ana çizimden (ve ao.ciz()'den) SONRA her karede ciz() çağrılır.
export function bloomOlustur({ olusturucu }) {
  const a = BLOOM_AYAR;
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const adres = new URLSearchParams(location.search).get("bloom");
  let acik = true;
  try { const s = localStorage.getItem(ANAHTAR); if (s === "1") acik = true; else if (s === "0") acik = false; } catch (e) { /* saklama yok */ }
  if (adres === "ac") acik = true; else if (adres === "kapali") acik = false;

  // ---- Düğme (AO düğmesinin hemen altında) ----
  const dugme = document.createElement("button");
  dugme.style.cssText = "position:fixed;left:12px;top:calc(56px + env(safe-area-inset-top,0px));z-index:12;" +
    "padding:8px 12px;border:0;border-radius:10px;background:rgba(0,0,0,.45);color:#fff;font:14px system-ui,sans-serif;" +
    "touch-action:none;user-select:none;";
  document.body.appendChild(dugme);
  function dugmeYaz() { dugme.textContent = "Işıma " + (acik ? "açık" : "kapalı"); dugme.style.opacity = acik ? "1" : "0.6"; }
  function degistir(deger) {
    acik = deger;
    dugmeYaz();
    try { localStorage.setItem(ANAHTAR, acik ? "1" : "0"); } catch (e) { /* saklama yok */ }
  }
  dugme.addEventListener("click", () => degistir(!acik));
  addEventListener("keydown", (o) => { if (o.code === "KeyB" && !o.repeat) degistir(!acik); });
  dugmeYaz();

  // ---- Geç kurulan kaynaklar (yalnız ilk açılışta) ----
  let hazir = false;
  let ekranDokusu = null;
  let hedefler = [];
  let parlakMalzeme, asagiMalzeme, yukariMalzeme, birlestirMalzeme, ucgenSahne, ucgenKamera, ucgen;
  let hedefTipi = THREE.UnsignedByteType;
  const tamBoyut = new THREE.Vector2(), konum = new THREE.Vector2(0, 0);

  function hedefOlustur(w, h) {
    return new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping,
      type: hedefTipi, depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
    });
  }

  function kur() {
    // Yarım duyarlıklı kayan nokta hedefi varsa kullan (ışıma geçişlerinde bantlanma olmaz); yoksa 8 bit.
    const uz = olusturucu.extensions;
    if (uz.has("EXT_color_buffer_float") || uz.has("EXT_color_buffer_half_float")) hedefTipi = THREE.HalfFloatType;
    parlakMalzeme = parlakGolgelendirici();
    asagiMalzeme = asagiGolgelendirici();
    yukariMalzeme = yukariGolgelendirici();
    birlestirMalzeme = birlestirGolgelendirici();
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    ucgen = new THREE.Mesh(g, parlakMalzeme);
    ucgen.frustumCulled = false;
    ucgenSahne = new THREE.Scene();
    ucgenSahne.add(ucgen);
    ucgenKamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    hazir = true;
  }

  // Ekran boyutu değişince ekran kopyası ve kademeler yeniden kurulur.
  function boyutla() {
    olusturucu.getDrawingBufferSize(tamBoyut);
    const W = Math.max(2, Math.floor(tamBoyut.x)), H = Math.max(2, Math.floor(tamBoyut.y));
    if (ekranDokusu && ekranDokusu.image.width === W && ekranDokusu.image.height === H) return;
    if (ekranDokusu) ekranDokusu.dispose();
    for (const h of hedefler) h.dispose();
    ekranDokusu = new THREE.FramebufferTexture(W, H);
    ekranDokusu.minFilter = THREE.LinearFilter;
    ekranDokusu.magFilter = THREE.LinearFilter;
    ekranDokusu.generateMipmaps = false;
    hedefler = [];
    const olcek = dokunmatik ? a.dokunmatikOlcek : a.olcek;
    let w = Math.max(2, Math.floor(W * olcek)), h = Math.max(2, Math.floor(H * olcek));
    for (let i = 0; i < a.kademe; i++) {
      hedefler.push(hedefOlustur(w, h));
      w = Math.max(2, Math.floor(w / 2)); h = Math.max(2, Math.floor(h / 2));
    }
  }

  function gec(malzeme, hedef) {
    ucgen.material = malzeme;
    olusturucu.setRenderTarget(hedef);
    olusturucu.render(ucgenSahne, ucgenKamera);
  }

  function ciz() {
    if (!acik) return;
    if (!hazir) kur();
    boyutla();
    const eskiOtomatikTemizle = olusturucu.autoClear;

    // 1) Ekran görüntüsünü kopyala (varsayılan çerçeve belleği bağlıyken)
    olusturucu.setRenderTarget(null);
    olusturucu.copyFramebufferToTexture(konum, ekranDokusu);

    // 2) Parlak geçiş (yarım çözünürlük)
    olusturucu.autoClear = true;
    const p = parlakMalzeme.uniforms;
    p.tEkran.value = ekranDokusu;
    p.uPiksel.value.set(1 / ekranDokusu.image.width, 1 / ekranDokusu.image.height);
    p.uEsik.value = a.esik; p.uDiz.value = a.diz;
    gec(parlakMalzeme, hedefler[0]);

    // 3) Aşağı örnekleme
    for (let i = 1; i < hedefler.length; i++) {
      const k = hedefler[i - 1];
      asagiMalzeme.uniforms.tKaynak.value = k.texture;
      asagiMalzeme.uniforms.uPiksel.value.set(1 / k.width, 1 / k.height);
      gec(asagiMalzeme, hedefler[i]);
    }

    // 4) Yukarı toplama (alt kademeden üst kademenin ÜSTÜNE eklenir; hedef temizlenmez)
    olusturucu.autoClear = false;
    for (let i = hedefler.length - 1; i > 0; i--) {
      const k = hedefler[i];
      yukariMalzeme.uniforms.tKaynak.value = k.texture;
      yukariMalzeme.uniforms.uPiksel.value.set(1 / k.width, 1 / k.height);
      yukariMalzeme.uniforms.uAgirlik.value = a.kademeAgirligi;
      gec(yukariMalzeme, hedefler[i - 1]);
    }

    // 5) Ekrana ekle (ekran temizlenmez)
    birlestirMalzeme.uniforms.tIsima.value = hedefler[0].texture;
    birlestirMalzeme.uniforms.uGuc.value = a.guc;
    gec(birlestirMalzeme, null);
    olusturucu.autoClear = eskiOtomatikTemizle;
  }

  return { ciz, acikMi: () => acik, ayarla: degistir };
}
