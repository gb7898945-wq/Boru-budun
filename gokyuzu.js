// gokyuzu.js — gökyüzü ve gün döngüsü (1.3): güneş/ay, yıldızlar, ışık ve sis rengi.
import * as THREE from "three";
import { SIS_ISLEVI, ufukGoruntuRengi, sisYonKodla, SIS_AYAR } from "./sis.js";

const GUN_SURESI = 720; // bir tam gün (saniye). Büyütürsen gün uzar.

// saat, gök tepe rengi, ufuk rengi, ışık rengi, ışık gücü, dolgu gücü
const ANAHTARLAR = [
  [0,    0x050a18, 0x121c30, 0x9fb6e8, 0.35, 0.22],
  [4.5,  0x0a1228, 0x1d2942, 0x9fb6e8, 0.25, 0.22],
  [6,    0x45679c, 0xe79a6b, 0xffb070, 0.8,  0.35],
  [8,    0x5b93cf, 0xb5cfe0, 0xffe4bd, 1.8,  0.55],
  [12,   0x4a86cc, 0x9fc2dc, 0xfff4e0, 2.4,  0.65],
  [17,   0x5489c4, 0xc3cbd0, 0xffdfae, 1.9,  0.55],
  [19,   0x3a4f86, 0xe8875a, 0xff9552, 0.8,  0.35],
  [20.5, 0x0a1228, 0x1d2942, 0x9fb6e8, 0.25, 0.22],
  [24,   0x050a18, 0x121c30, 0x9fb6e8, 0.35, 0.22],
];

// hava: { bulut: () => 0-1, sis: () => 0-1, yagmur: () => 0-1, kar: () => 0-1 } (hava.js, 1.8.1-1.8.4); verilmezse hep açık hava.
export function gokyuzuOlustur({ sahne, gunes, dolguIsik, gunesYonu, gunesUzakligi, hava = { bulut: () => 0, sis: () => 0, yagmur: () => 0, kar: () => 0, firtina: () => 0 } }) {
  let saat = 10;
  { const ad = parseFloat(new URLSearchParams(location.search).get("saat")); if (Number.isFinite(ad)) saat = ((ad % 24) + 24) % 24; } // deneme: ?saat=23 o saatte açılır (saat yine akar)
  const tepe = new THREE.Color(), ufuk = new THREE.Color(), gecici = new THREE.Color();
  const sisGoruntu = new THREE.Color(); // sis/ufuk rengi, ekranda görünen (sRGB) değerle; sis.js ile aynı hesap
  const isikYonu = new THREE.Vector3();
  const bulutIsik = new THREE.Color(), bulutGolge = new THREE.Color();
  let bulutZamani = 0;
  // Ay (1.9.1): evre 0-1 (0 yeni ay, 0,5 dolunay); öğlen 12'yi her geçişte 1/8 ilerler (bir ay turu 8 oyun günü). ?ay=0.5 ile başlangıç evresi seçilir.
  const ayAdres = parseFloat(new URLSearchParams(location.search).get("ay"));
  let ayEvresi = Number.isFinite(ayAdres) ? ((ayAdres % 1) + 1) % 1 : 0.42;
  let ayAydinlik = 1;                       // aydınlık oranı 0 (yeni ay) - 1 (dolunay)
  let parlama = 0;                          // 1.8.5.2: şimşek parlaması 0-1 (simsek.js `parlat` ile her karede yazar)
  const parlamaYonu = new THREE.Vector3(0, 0.3, -1);
  const u = {
    uTepe: { value: tepe }, uUfuk: { value: ufuk },
    uDisk: { value: new THREE.Color() }, uYon: { value: isikYonu }, uYildiz: { value: 0 }, uSis: { value: sisGoruntu },
    // Bulutlar (1.8.1): kaplama 0-1, rüzgârla kayma zamanı, aydınlık ve gölge tarafı rengi
    uSisHava: { value: 0 }, // hava pusu seviyesi 0-1 (1.8.2): ufuk bandı yoğun sisle sis rengine karışır, güneş parlaması söner
    uBulut: { value: 0 }, uZaman: { value: 0 }, uBulutIsik: { value: bulutIsik }, uBulutGolge: { value: bulutGolge },
    uGece: { value: 0 }, uAyAci: { value: 0 }, uAyIsik: { value: 1 },   // ay diski (1.9.1): gece 0/1, evre açısı, aydınlık oranı
    uParlama: { value: 0 }, uParlamaYonu: { value: parlamaYonu }, // şimşek: bulutlar çakan yönde ve genelde aydınlanır
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(500, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `
        varying vec3 vYon;
        void main() {
          vYon = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uTepe, uUfuk, uDisk, uYon, uSis, uBulutIsik, uBulutGolge;
        uniform float uYildiz, uBulut, uZaman, uSisHava, uParlama, uGece, uAyAci, uAyIsik;
        uniform vec3 uParlamaYonu;
        varying vec3 vYon;
        ${SIS_ISLEVI}
        float bHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float bGurultu(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(bHash(i), bHash(i + vec2(1.0, 0.0)), f.x),
                     mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        float bFbm(vec2 p) {
          float s = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            s += a * bGurultu(p);
            p = p * 2.03 + vec2(17.3, 9.1);
            a *= 0.5;
          }
          return s;
        }
        void main() {
          vec3 d = normalize(vYon);
          float yukselis = pow(clamp(d.y, 0.0, 1.0), 0.6);
          vec3 renk = mix(uUfuk, uTepe, yukselis);
          float a = max(dot(d, uYon), 0.0);
          // Bulutlar: tek katman, gokyuzune paralel duzlemde gurultu (ufka dogru kucuk ve sik); ufukta sise karisir.
          float bulutAlfa = 0.0;
          vec3 bulutRenk = vec3(0.0);
          if (uBulut > 0.02 && d.y > 0.0) {
            vec2 p = d.xz / (d.y + 0.22) * 4.5 + uZaman * vec2(0.020, 0.007);
            float n = bFbm(p);
            float esik = mix(0.82, -0.05, uBulut);
            float yogun = smoothstep(esik, esik + 0.25, n);
            bulutAlfa = yogun * smoothstep(0.0, 0.2, d.y);
            // Kendi golgesi: gunes tarafindaki komsu daha yogunsa bu nokta koyu
            float n2 = bFbm(p + normalize(uYon.xz + vec2(0.0001)) * 0.35);
            float golge = clamp((n2 - n) * 3.0, 0.0, 1.0);
            float kalin = smoothstep(0.4, 0.85, n) * (0.3 + 0.7 * uBulut);
            vec3 aydinlik = uBulutIsik * (1.0 + 0.7 * pow(a, 8.0) * (1.0 - kalin));
            bulutRenk = mix(aydinlik, uBulutGolge, clamp(golge * 0.7 + kalin * 0.7, 0.0, 1.0));
          }
          // Şimşek (1.8.5.2): bulutlar çakan yönde güçlü, her yerde hafif aydınlanır
          bulutRenk += vec3(0.62, 0.7, 1.0) * uParlama * (0.55 + 1.5 * pow(max(dot(d, normalize(uParlamaYonu)), 0.0), 3.0));
          renk = mix(renk, bulutRenk, bulutAlfa);
          renk += vec3(0.35, 0.42, 0.7) * uParlama * (0.2 + 0.8 * pow(max(dot(d, normalize(uParlamaYonu)), 0.0), 6.0)) * (1.0 - bulutAlfa);
          // Gunes diski ve hale bulutun arkasinda kalir; kapali havada hale sonuk
          renk += uDisk * (1.0 - uGece) * (smoothstep(0.9994, 0.9997, a) * 3.0 * (1.0 - bulutAlfa * 0.97) + pow(a, 64.0) * 0.25 * (1.0 - 0.8 * uBulut));
          // Ay (1.9.1): evreli disk (kenarda terminator), koyu denizler, dolunayda geniş hale; bulut arkasında soluk
          if (uGece > 0.5 && a > 0.0) {
            const float R = 0.03;
            vec3 sag = normalize(cross(uYon, vec3(0.0, 1.0, 0.0)));
            vec3 ust = cross(sag, uYon);
            renk += vec3(0.16, 0.21, 0.36) * pow(a, 90.0) * (0.15 + 0.85 * uAyIsik) * (1.0 - 0.7 * uBulut);   // hale (diskin altında kalır)
            vec2 q = vec2(dot(d, sag), dot(d, ust)) / R;
            float r2 = dot(q, q);
            if (r2 < 1.0) {
              vec3 n = vec3(q, sqrt(1.0 - r2));
              vec3 L = vec3(-sin(uAyAci), 0.0, cos(uAyAci));
              float aydin = smoothstep(-0.04, 0.04, dot(n, L));
              float deniz = smoothstep(0.35, 0.62, bFbm(q * 2.4 + 5.0));
              vec3 yuz = vec3(0.92, 0.94, 1.0) * mix(0.62, 1.0, deniz) * (0.85 + 0.15 * n.z);
              vec3 ayRenk = mix(vec3(0.035, 0.045, 0.07), yuz * 0.8, aydin);
              float kenar = 1.0 - smoothstep(0.9, 1.0, sqrt(r2));
              renk = mix(renk, ayRenk, kenar * (1.0 - bulutAlfa * 0.9));
            }
          }
          vec3 h = floor(d * 220.0);
          float r = fract(sin(dot(h, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          renk += vec3(step(0.997, r) * uYildiz * smoothstep(0.02, 0.25, d.y) * (1.0 - bulutAlfa));
          gl_FragColor = vec4(renk, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          // Ufuk bandinda sis ile ayni sicak/soguk carpan ve gunes parlamasi (dikissiz gecis); yukari cikinca soner.
          gl_FragColor.rgb = gl_FragColor.rgb * mix(sisCarpani(d, uYon.xz, uSis), vec3(1.0), yukselis)
            + sisParlama(d, uYon, uSis) * (1.0 - yukselis) * (1.0 - 0.85 * smoothstep(0.0, ${SIS_AYAR.havaParlamaSonu.toFixed(5)}, uSisHava));
          // Yogun sis: arazi gibi gokyuzu de alcak acilarda sis rengine karisir (sisli gunde ufuk ustu bos kalmaz)
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uSis, smoothstep(0.3, 1.0, uSisHava) * (1.0 - smoothstep(0.0, 0.7, d.y)) * 0.92);
        }`,
    })
  );
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;

  // Deneme düğmesi: saati 3 saat ileri alır.
  const dugme = document.createElement("button");
  dugme.style.cssText = "position:fixed;right:12px;top:calc(12px + env(safe-area-inset-top,0px));z-index:12;" +
    "padding:8px 12px;border:0;border-radius:10px;background:rgba(0,0,0,.45);color:#fff;font:14px system-ui,sans-serif";
  dugme.addEventListener("click", () => { const onceki = saat; saat = (saat + 3) % 24; if (onceki < 12 && saat >= 12) ayEvresi = (ayEvresi + 1 / 8) % 1; });
  document.body.appendChild(dugme);

  function guncelle(konum, gecen) {
    const oncekiSaat = saat;
    saat = (saat + Math.min(gecen, 0.1) * 24 / GUN_SURESI) % 24;
    if (oncekiSaat < 12 && saat >= 12) ayEvresi = (ayEvresi + 1 / 8) % 1;   // ay her oyun günü ilerler
    let i = 0;
    while (saat >= ANAHTARLAR[i + 1][0]) i++;
    const a = ANAHTARLAR[i], b = ANAHTARLAR[i + 1];
    const t = (saat - a[0]) / (b[0] - a[0]);
    const sayi = (k) => a[k] + (b[k] - a[k]) * t;
    const renk = (hedef, k) => hedef.setHex(a[k]).lerp(gecici.setHex(b[k]), t);

    renk(tepe, 1);
    renk(ufuk, 2);
    renk(gunes.color, 3);
    gunes.intensity = sayi(4);
    dolguIsik.intensity = sayi(5);
    // Ay ışığı (1.9.1): gece ışığı ay evresine bağlı (yeni ay çok karanlık ama seçilir, dolunay belirgin mavi gümüş); gündüzde etkisiz
    const geceW = THREE.MathUtils.clamp((0.9 - gunes.intensity) / 0.55, 0, 1);
    ayAydinlik = (1 - Math.cos(ayEvresi * Math.PI * 2)) / 2;
    gunes.intensity *= 1 + geceW * (-0.15 + 1.4 * ayAydinlik);
    dolguIsik.intensity *= 1 + geceW * (0.05 + 0.6 * ayAydinlik);

    // Hava (1.8.1): bulutluluk arttıkça gök griye ve biraz koyuya döner, doğrudan güneş azalır, gökyüzü ışığı yayılır.
    // Bu, sis rengi hesaplanmadan ÖNCE yapılır; uzak arazi de aynı gri ufuğa karışır.
    const bulutluluk = hava.bulut();
    const kapali = THREE.MathUtils.smoothstep(bulutluluk, 0.25, 1.0);
    const yagmur = hava.yagmur(); // 1.8.3: yağmurda gök daha koyu ve gri, bulut tabanı karanlık, güneş biraz daha kısık
    const firtina = hava.firtina ? hava.firtina() : 0; // 1.8.5.1: fırtınada gök belirgin koyu, bulutlar hızlı kayar
    const kar = hava.kar(); // 1.8.4: kar havasında gök yağmura göre AÇIK ve soluk gri-beyaz (karın yansıttığı ışık), güneş daha da kısık
    const griye = (c, oran, parlaklik) => {
      const l = (c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722) * parlaklik;
      c.r += (l - c.r) * oran; c.g += (l - c.g) * oran; c.b += (l - c.b) * oran;
    };
    griye(tepe, Math.min(1, 0.7 * bulutluluk + 0.2 * yagmur + 0.2 * kar + 0.1 * firtina), 0.85 - 0.2 * yagmur - 0.2 * firtina + 0.12 * kar);
    griye(ufuk, Math.min(1, 0.5 * bulutluluk + 0.15 * yagmur + 0.3 * kar + 0.1 * firtina), 0.93 - 0.12 * yagmur - 0.12 * firtina + 0.1 * kar);
    // Bulut renkleri: aydınlık taraf güneş rengi x ışık gücü (gün batımında turuncu, gece çok sönük); gölge tarafı gökyüzüne yakın
    const aydinlik = 0.02 + 1.1 * THREE.MathUtils.smoothstep(gunes.intensity, 0.2, 1.5);
    bulutIsik.copy(gunes.color).multiplyScalar(aydinlik);
    griye(bulutIsik, 0.45 * kapali, 0.95 - 0.3 * yagmur - 0.2 * firtina - 0.1 * kar);
    if (parlama > 0.001) { // 1.8.5.2: şimşekte gök, ufuk ve bulut aydınlığı mavi-beyaza kayar (sis rengi de ufuktan türediği için sis de parlar)
      tepe.lerp(gecici.setRGB(0.45, 0.52, 0.9), Math.min(1, parlama * 0.7));
      ufuk.lerp(gecici.setRGB(0.75, 0.8, 1.0), Math.min(1, parlama * 0.8));
      bulutIsik.lerp(gecici.setRGB(1.3, 1.4, 1.9), Math.min(1, parlama * 0.8));
    }
    bulutGolge.copy(bulutIsik).multiplyScalar(0.3).add(gecici.copy(tepe).multiplyScalar(0.5));
    bulutZamani += Math.min(gecen, 0.1) * (1 + 1.6 * firtina);
    u.uBulut.value = bulutluluk; u.uZaman.value = bulutZamani;
    // Güneş ve gökyüzü ışığı (doğuş/batış kısması aşağıda ayrıca uygulanır)
    gunes.intensity *= (1 - 0.78 * kapali) * (1 - 0.2 * yagmur) * (1 - 0.25 * firtina) * (1 - 0.12 * kar);
    dolguIsik.intensity *= 1 + 0.22 * kapali + 0.1 * kar;
    dolguIsik.color.copy(tepe).lerp(gecici.setHex(0xffffff), 0.45);
    // Sis rengi = gökyüzü ufkunun ekranda görünen rengi (ton eşlemeden sonra uygulandığı için bu hesap gerekli).
    ufukGoruntuRengi(ufuk, sahne.fog.color);
    sisGoruntu.copy(sahne.fog.color).convertLinearToSRGB();
    sahne.background.copy(ufuk);

    // Güneş 06:00'da doğar, 18:00'i biraz geçe batar; gece aynı ışık ay olur.
    const gunduz = saat >= 5.5 && saat < 19.5;
    const aci = gunduz ? ((saat - 5.5) / 14) * Math.PI : (((saat - 19.5 + 24) % 24) / 10) * Math.PI;
    gunesYonu.set(Math.cos(aci), Math.max(0.12, Math.sin(aci) * 0.9), 0.35).normalize();
    // Güneşin yatay yönü sis shader'ına near/far üzerinden gider (bkz. sis.js dosya başı).
    const sisSeviyesi = hava.sis();
    u.uSisHava.value = sisSeviyesi;
    sahne.fog.near = sisYonKodla(gunesYonu.x, sisSeviyesi); // güneşin x'i + hava pusu kademesi (bkz. sis.js dosya başı)
    sahne.fog.far = gunesYonu.z;
    // Doğuş/batışta ışık kısılır: güneş-ay değişimi sıçramasın.
    gunes.intensity *= Math.min(1, 0.15 + Math.sin(aci) * 3);
    gunesUzakligi.copy(gunesYonu).multiplyScalar(115);
    isikYonu.copy(gunesYonu);
    u.uDisk.value.copy(gunes.color).multiplyScalar(gunduz ? 1 : 0.6);
    u.uYildiz.value = THREE.MathUtils.clamp((0.6 - gunes.intensity) * 3, 0, 1) * (gunduz ? 0 : 1);
    // Şimşek ışığı (1.8.5.2): tüm sahne bir an aydınlanır; doğuş/batış ve gece kısmasından SONRA eklenir, yıldızlar bundan etkilenmesin diye yıldız hesabından da sonra
    gunes.intensity += 3.2 * parlama;
    dolguIsik.intensity += 1.3 * parlama;
    u.uParlama.value = parlama;
    u.uGece.value = gunduz ? 0 : 1;
    u.uAyAci.value = (ayEvresi - 0.5) * Math.PI * 2;
    u.uAyIsik.value = ayAydinlik;
    mesh.position.copy(konum);
    dugme.textContent = "🕒 " + String(Math.floor(saat)).padStart(2, "0") + ":" +
      String(Math.floor((saat % 1) * 60)).padStart(2, "0");
  }

  // simsek.js her karede, guncelle'den ÖNCE çağırır: deger 0-1, yon çakan yönün birim vektörü
  function parlat(deger, yon) { parlama = deger; if (yon) parlamaYonu.copy(yon); }

  return { mesh, guncelle, parlat, ay: () => ({ evre: ayEvresi, aydinlik: ayAydinlik }), isikGucu: () => (saat >= 5.5 && saat < 19.5 ? Math.min(1, gunes.intensity / 2) : 0) };
}
