// isikhavuzu.js — ISIK HAVUZU (1.9.4)
// Neden: three.js'te her nokta isik, sahnedeki HER standart malzemenin HER pikselinde (arazi, cim, tas...) bir islem daha demektir;
// isigin siddeti 0 olsa bile isik sahnede "gorunur" oldugu surece hesaba girer. Isik SAYISI degisirse tum golgelendiriciler yeniden
// derlenir (takilma). Bu yuzden: sabit sayida (masaustu 3, dokunmatik 2) nokta isik bir kez kurulur; ates ve mesale gibi kaynaklar
// kendi isiklarini kurmaz, "kaynak" nesnesi olusturup konum/renk/siddet yazar; havuz her karede kameraya gore en onemli kaynaklari
// bu sabit isiklara dagitir.
// Secim: skor = etkin siddet / (1 + 0.15 x uzaklik^2); mesale gibi oncelikli kaynaklar her zaman one gecer. Kaynaklar arasi gecis
// yumusaktir (bir isik sonerken digeri yanar, `gecisSuresi`), yerlesik kaynaga %20 yapisma payi verilir (titreme/ziplama olmasin).
// Uzaklikta yumusak sonum: `sonumBasi`..`sonumSonu` arasinda siddet 1'den 0'a iner (eski kod 70 m'de tek adimda kesiyordu).
// Kullanim: const havuz = isikHavuzuOlustur(); sahne.add(havuz.mesh);
//           const k = havuz.kaynakEkle(); (her karede) k.konum.set(...); k.renk.setRGB(...); k.siddet = ...; k.menzil = ...;
//           her karede, kaynaklar yazildiktan SONRA: havuz.guncelle(kamera.position, gecenSure);
// A/B ve deneme: adrese ?isik=1..6 eklenirse havuz o kadar isikla kurulur (orn. ?isik=1 ile FPS farki olculur).

import * as THREE from "three";

export const ISIK_HAVUZU_AYAR = {
  adet: 3,              // masaustunde ayni anda en cok bu kadar kaynak isik verir
  adetDokunmatik: 2,    // dokunmatik cihazda (mobil butce)
  sonumBasi: 40,        // m: bu uzakliktan sonra siddet azalmaya baslar
  sonumSonu: 70,        // m: bu uzaklikta kaynak tamamen kapanir
  gecisSuresi: 0.35,    // sn: bir isigin baska kaynaga devri / sonmesi
  yapisma: 1.2,         // yerlesik kaynagin skoru bu kadar carpilir
  enAzSiddet: 0.02,     // bunun altindaki kaynak yok sayilir
};

const sonumHesapla = (d, a) => {
  const t = Math.min(1, Math.max(0, (d - a.sonumBasi) / (a.sonumSonu - a.sonumBasi)));
  return 1 - t * t * (3 - 2 * t);
};

export function isikHavuzuOlustur({ adet } = {}) {
  const a = ISIK_HAVUZU_AYAR;
  const dokunmatik = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  let K = adet || (dokunmatik ? a.adetDokunmatik : a.adet);
  const url = typeof location !== "undefined" ? new URLSearchParams(location.search).get("isik") : null;
  if (url !== null && Number.isFinite(Number(url)) && Number(url) >= 1) K = Math.min(6, Math.floor(Number(url)));

  const grup = new THREE.Group();
  grup.userData.tip = "isikhavuzu";
  const yuvalar = [];
  for (let i = 0; i < K; i++) {
    const isik = new THREE.PointLight(0xff8a3a, 0, 18, 2);   // gölge YOK (altı yüzlü gölge haritası mobilde ağır)
    isik.castShadow = false;
    grup.add(isik);
    yuvalar.push({ isik, kaynak: null, carpan: 0 });
  }

  const kaynaklar = [];
  function kaynakEkle(oncelik = 0) {
    const k = { konum: new THREE.Vector3(), renk: new THREE.Color(1, 0.5, 0.2), siddet: 0, menzil: 18, oncelik, _skor: 0, _etkin: 0 };
    kaynaklar.push(k);
    return k;
  }

  const secilen = [];
  function guncelle(kameraKonum, gecen) {
    const dt = Math.min(gecen || 0.016, 0.1);
    // 1) Aday kaynaklari puanla
    secilen.length = 0;
    for (let i = 0; i < kaynaklar.length; i++) {
      const k = kaynaklar[i];
      const dx = k.konum.x - kameraKonum.x, dy = k.konum.y - kameraKonum.y, dz = k.konum.z - kameraKonum.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      k._etkin = k.siddet * sonumHesapla(Math.sqrt(d2), a);
      if (k._etkin < a.enAzSiddet) { k._skor = -1; continue; }
      let skor = k._etkin / (1 + 0.15 * d2) + k.oncelik;
      for (let j = 0; j < yuvalar.length; j++) if (yuvalar[j].kaynak === k) { skor *= a.yapisma; break; }
      k._skor = skor;
      // azalan skora gore araya ekle (en cok 4-6 kaynak: ekleme siralamasi yeter)
      let p = secilen.length;
      secilen.push(k);
      while (p > 0 && secilen[p - 1]._skor < skor) { secilen[p] = secilen[p - 1]; p--; }
      secilen[p] = k;
    }
    if (secilen.length > K) secilen.length = K;

    // 2) Yuvalari yonet: secilenlerde tutun, secilmeyeni sondur, bosalan yuvaya yeni secileni ata
    for (let i = 0; i < yuvalar.length; i++) {
      const y = yuvalar[i];
      if (y.kaynak && secilen.indexOf(y.kaynak) < 0) {
        y.carpan -= dt / a.gecisSuresi;
        if (y.carpan <= 0) { y.carpan = 0; y.kaynak = null; }
      } else if (y.kaynak) {
        y.carpan = Math.min(1, y.carpan + dt / a.gecisSuresi);
      }
    }
    for (let s = 0; s < secilen.length; s++) {
      const k = secilen[s];
      let atandi = false;
      for (let i = 0; i < yuvalar.length; i++) if (yuvalar[i].kaynak === k) { atandi = true; break; }
      if (atandi) continue;
      for (let i = 0; i < yuvalar.length; i++) {
        if (!yuvalar[i].kaynak) { yuvalar[i].kaynak = k; yuvalar[i].carpan = 0; break; }
      }
    }

    // 3) Isiklara yaz
    for (let i = 0; i < yuvalar.length; i++) {
      const y = yuvalar[i], k = y.kaynak;
      if (!k) { y.isik.intensity = 0; continue; }
      y.isik.position.copy(k.konum);
      y.isik.color.copy(k.renk);
      y.isik.distance = k.menzil;
      y.isik.intensity = k._etkin * y.carpan;
    }
  }

  return {
    mesh: grup, kaynakEkle, guncelle, isikSayisi: () => K,
    // hata ayiklama: hangi kaynak hangi isikta, carpan
    durum: () => yuvalar.map((y) => ({ dolu: !!y.kaynak, carpan: y.carpan, siddet: y.isik.intensity })),
  };
}
