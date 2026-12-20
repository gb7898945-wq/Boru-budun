// simsek.js — ŞİMŞEK (1.8.5.2)
// Fırtınada (hava.firtina() >= esik) rastgele aralıklarla çakar:
//   - gökte dallı budaklı bir yıldırım çizgisi (kamera yönüne dönük şeritlerden kurulur; çekirdek beyaz, çevresi mavi ışıma),
//   - 2-4 hızlı titreşimli parlama ve ardından sönen bulut ışıması: gökyüzü, bulutlar, sis, güneş ve gökyüzü ışığı bu değere bakar
//     (gokyuzu.js `parlat(deger, yon)`); sahne bir anlığına aydınlanır, gölgeler ve ıslak zemin parlar.
// Ses henüz yok (1.8.5.3): `vurdu({ uzaklikKm, azimut })` kancası gök gürültüsü için hazır; ses uzaklıktan gecikmeli çalınacak.
// Kullanım: const simsek = simsekOlustur({ kamera, hava, yukseklik, vurdu }); sahne.add(simsek.mesh);
//           her karede (hava.guncelle'den sonra, gokyuzu.guncelle'den ÖNCE): simsek.guncelle(kamera.position, gecen);
//                                                                         gokyuzu.parlat(simsek.parlama(), simsek.yon());
// Deneme: adrese ?simsek=sik eklenirse hava ne olursa olsun 3-6 sn'de bir çakar. Tarayıcıdan elle: simsek.tetikle().

import * as THREE from "three";

export const SIMSEK_AYAR = {
  esik: 0.45,           // fırtına seviyesi bunun altındaysa çakmaz
  aralikEnAz: 5,        // sn: tam fırtınada iki çakma arası en az
  aralikEnCok: 16,      // ... en çok (fırtına zayıfladıkça aralık uzar)
  ilkGecikme: 2.5,     // fırtına başlayınca ilk çakmaya kadar (sn)
  uzaklikEnCok: 5,      // km: vuruşun gerçek uzaklığı 0,3 - bu kadar (ses gecikmesi için; görsel uzaklık 160-420 m'ye eşlenir)
  onKosul: 0.55,        // çakmaların bu oranı kamera yönüne yakın (±50°) düşer, kalanı her yöne
  parlamaGucu: 1.0,     // genel parlama çarpanı (1 = varsayılan)
};

const ASAMA = 5;                       // ana çizgi 2^5 = 32 parça
const DAL_ASAMA = 3;                   // dal 2^3 = 8 parça
const ENCOK_PARCA = 32 + 8 * 7;        // ana + en çok 7 dal
const KOSE = ENCOK_PARCA * 2 * 6;      // iki katman (ışıma + çekirdek) x 6 köşe
const INDIS = ENCOK_PARCA * 2 * 12;

const rastgele = (a, b) => a + Math.random() * (b - a);

export function simsekOlustur({ kamera, hava, yukseklik, vurdu = () => {} }) {
  const a = SIMSEK_AYAR;
  const sik = new URLSearchParams(location.search).get("simsek") === "sik";

  // ---------- Çizgi (yıldırım) ağı ----------
  const geo = new THREE.BufferGeometry();
  const konum = new Float32Array(KOSE * 3), renk = new Float32Array(KOSE * 3);
  geo.setAttribute("position", new THREE.BufferAttribute(konum, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(renk, 3));
  const indis = new Uint16Array(INDIS);
  geo.setIndex(new THREE.BufferAttribute(indis, 1));
  geo.setDrawRange(0, 0);
  const malzeme = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, malzeme);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;

  let kose = 0, indisSayisi = 0;
  const v = new THREE.Vector3(), yan = new THREE.Vector3(), yonV = new THREE.Vector3(), kameraKonumu = new THREE.Vector3();

  // Bir parçayı (p->q) şerit olarak ekle: ortada `merkez` renk, kenarlarda `kenar` renk (yumuşak kenar).
  function serit(p, q, genislik, merkez, kenar) {
    yonV.subVectors(q, p);
    v.addVectors(p, q).multiplyScalar(0.5).sub(kameraKonumu).negate();   // orta noktadan kameraya
    yan.crossVectors(yonV, v).normalize().multiplyScalar(genislik * 0.5);
    const b = kose;
    const yaz = (nokta, k, c) => {
      const i = (b + k) * 3;
      konum[i] = nokta.x; konum[i + 1] = nokta.y; konum[i + 2] = nokta.z;
      renk[i] = c[0]; renk[i + 1] = c[1]; renk[i + 2] = c[2];
    };
    for (let u = 0; u < 2; u++) {
      const n = u === 0 ? p : q;
      v.copy(n).sub(yan); yaz(v, u * 3, kenar);
      yaz(n, u * 3 + 1, merkez);
      v.copy(n).add(yan); yaz(v, u * 3 + 2, kenar);
    }
    const ind = [0, 1, 3, 1, 4, 3, 1, 2, 4, 2, 5, 4];
    for (const k of ind) indis[indisSayisi++] = b + k;
    kose += 6;
  }

  // Orta nokta kaydırmayla çatallı çizgi: iki uç arasında kırık yol.
  function kirikYol(bas, son, asama, sapma) {
    let nok = [bas.clone(), son.clone()];
    for (let s = 0; s < asama; s++) {
      const yeni = [];
      for (let i = 0; i < nok.length - 1; i++) {
        const p = nok[i], q = nok[i + 1];
        const uzun = p.distanceTo(q);
        const orta = p.clone().add(q).multiplyScalar(0.5);
        orta.x += (Math.random() - 0.5) * 2 * uzun * sapma;
        orta.y += (Math.random() - 0.5) * 0.8 * uzun * sapma;
        orta.z += (Math.random() - 0.5) * 2 * uzun * sapma;
        yeni.push(p, orta);
      }
      yeni.push(nok[nok.length - 1]);
      nok = yeni;
      sapma *= 0.58;
    }
    return nok;
  }

  const ISIMA = [0.07, 0.1, 0.3], ISIMA_KENAR = [0, 0, 0];
  const CEKIRDEK = [3, 3.2, 3.8], CEKIRDEK_KENAR = [0.5, 0.6, 0.9];
  function cizgiEkle(noktalar, genislik) {
    for (let i = 0; i < noktalar.length - 1; i++) {
      serit(noktalar[i], noktalar[i + 1], genislik * 4.5, ISIMA, ISIMA_KENAR);
      serit(noktalar[i], noktalar[i + 1], genislik * 1.0, CEKIRDEK, CEKIRDEK_KENAR);
    }
  }

  // ---------- Çakma durumu ----------
  let sayac = a.ilkGecikme;          // sonraki çakmaya kalan
  let sure = 99, darbeler = [], yogunluk = 1;
  const yonGok = new THREE.Vector3(0, 0.3, -1).normalize();   // son çakmanın yönü (bulut parlaması için)
  let parlamaDeger = 0, cizgiDeger = 0;
  const one = new THREE.Vector3();

  function vur(oyuncu) {
    kameraKonumu.copy(kamera.position);
    const uzaklikKm = rastgele(0.3, a.uzaklikEnCok);
    const oran = Math.pow(uzaklikKm / a.uzaklikEnCok, 0.7);
    const R = 160 + 260 * oran;                           // görsel uzaklık (m); gökyüzü küresi 500 m
    yogunluk = (1.25 - 0.7 * oran) * a.parlamaGucu;
    kamera.getWorldDirection(one);
    let aci = Math.atan2(one.z, one.x);
    if (Math.random() < a.onKosul) aci += rastgele(-0.87, 0.87); else aci = Math.random() * Math.PI * 2;
    const dx = Math.cos(aci), dz = Math.sin(aci);
    const yanKay = rastgele(-0.12, 0.12) * R;
    const zx = oyuncu.x + dx * R - dz * yanKay, zz = oyuncu.z + dz * R + dx * yanKay;
    const zemin = new THREE.Vector3(zx, yukseklik(zx, zz), zz);
    const bulut = new THREE.Vector3(zx + rastgele(-0.2, 0.2) * R, kameraKonumu.y + rastgele(130, 200) + R * 0.3, zz + rastgele(-0.2, 0.2) * R);
    kose = 0; indisSayisi = 0;
    const ana = kirikYol(bulut, zemin, ASAMA, 0.34);
    const genislik = R * 0.0028;
    cizgiEkle(ana, genislik);
    const dalSayisi = 3 + Math.floor(Math.random() * 5);
    for (let d = 0; d < dalSayisi; d++) {
      const i = 3 + Math.floor(Math.random() * (ana.length - 8));
      const bas = ana[i];
      const uzunluk = bulut.distanceTo(zemin) * rastgele(0.1, 0.26);
      const son = bas.clone();
      son.y -= uzunluk * rastgele(0.5, 0.9);
      son.x += (Math.random() - 0.5) * 2 * uzunluk * 0.8;
      son.z += (Math.random() - 0.5) * 2 * uzunluk * 0.8;
      cizgiEkle(kirikYol(bas, son, DAL_ASAMA, 0.3), genislik * 0.5);
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    geo.setDrawRange(0, indisSayisi);
    geo.computeBoundingSphere();

    // Parlama zarfı: hızlı 2-4 titreşim; ardından kısa bir bulut ışıması
    darbeler = [];
    let t = 0;
    const adet = 2 + (Math.random() < 0.55 ? 1 : 0) + (Math.random() < 0.25 ? 1 : 0);
    for (let k = 0; k < adet; k++) {
      darbeler.push({ t0: t, genlik: k === 0 ? 1 : rastgele(0.45, 0.95), tau: rastgele(0.04, 0.085) });
      t += rastgele(0.06, 0.2);
    }
    sure = 0;
    yonGok.set(dx, 0.35, dz).normalize();
    vurdu({ uzaklikKm, azimut: aci });
    mesh.visible = true;
  }

  function guncelle(oyuncu, gecen) {
    const dt = Math.min(gecen || 0.016, 0.05);
    const f = hava.firtina();
    if (sik || f >= a.esik) {
      sayac -= dt;
      if (sayac <= 0) {
        vur(oyuncu);
        sayac = sik ? rastgele(3, 6) : rastgele(a.aralikEnAz, a.aralikEnCok) / Math.max(0.5, (f - a.esik) / (1 - a.esik) + 0.4) + 0.5;
      }
    } else sayac = Math.max(sayac, a.ilkGecikme);   // fırtına yokken sayaç ilk gecikmeye döner
    if (sure < 6) {
      sure += dt;
      let cizgi = 0;
      for (const d of darbeler) if (sure >= d.t0) cizgi += d.genlik * Math.exp(-(sure - d.t0) / d.tau);
      const kuyruk = Math.exp(-sure / 0.55) * Math.min(1, sure / 0.03);
      cizgiDeger = Math.min(1, cizgi);
      parlamaDeger = Math.min(1, (cizgiDeger * 0.85 + 0.3 * kuyruk) * yogunluk);
      malzeme.opacity = Math.min(1, cizgiDeger * 1.2);
      if (sure > 1.6) { mesh.visible = false; if (sure > 3) parlamaDeger = 0; }
      if (cizgiDeger < 0.02 && sure > 0.5) mesh.visible = false;
    } else { parlamaDeger = 0; cizgiDeger = 0; mesh.visible = false; }
  }

  return { mesh, guncelle, parlama: () => parlamaDeger, yon: () => yonGok, tetikle: () => vur(kamera.position), cizgi: () => cizgiDeger };
}
