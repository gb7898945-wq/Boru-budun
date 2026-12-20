// yasamizi.js — YAŞAM İZLERİ: KÜL VE TEZEK YIĞINLARI (aşama 1.6.7)
// Yerleşimi yasam.js belirler; kül kul.js'te, tezek tezek.js'te, ortak parçalar (zemin, rüzgâr, toz, fizik) yasamortak.js'te.
// Bu dosya üçünü birleştirir ve oyuncunun hızını hesaplar.
// Yağmur (1.8.3.3b.4): islak (ıslaklık 0-1) ve yagmur (yağmur şiddeti 0-1) işlevleri kül ve tezeğe iletilir; verilmezse yağmur etkisi yok.
// Kar (1.8.4.5b, kar-8): kar (kar örtüsü seviyesi 0-1) verilirse karlı yığın DONMUŞ/YAPIŞIK sayılır: kül ve tezek `max(ıslaklık, donma)` ile ıslak gibi davranır
//   (kül savrulmaz, toz kalkmaz, ayakkabıya yapışır; tezek yürümeyle tekmelenmez, kırılmaz). Yağmurun çökertmesi (yassılma/erozyon) buna bağlı değildir.
// Kullanım (ana.js):
//   const yasamIzi = yasamIziOlustur({ islak: islak.seviye, yagmur: hava.yagmur, kar: karOrtusu.seviye });            sahne.add(yasamIzi.mesh);
//   her karede: yasamIzi.guncelle(kamera.position, gecen, saat.elapsedTime, gokyuzu.isikGucu());
//   dokuntu.guncelle(..., yasamIzi.yakin(kamera.position, 70)) ile döküntüler yığınların üstüne binmez.

import * as THREE from "three";
import { yasamYerleri } from "./yasam.js";
import { tozBulutuOlustur, duzgun } from "./yasamortak.js";
import { kulSistemiOlustur } from "./kul.js";
import { tezekSistemiOlustur } from "./tezek.js";

export const DONMA_AYAR = { basi: 0.1, sonu: 0.6 }; // kar örtüsü seviyesi bu aralıkta yığını donmuş sayar (0 -> 1)

export function yasamIziOlustur({ islak: ham = () => 0, yagmur = () => 0, kar = () => 0 } = {}) {
  // Karlı yığın donmuş/yapışık: davranış için ıslaklığın en azı donma kadardır (kül/tezek yalnız bu işlevi okur)
  const islak = () => Math.max(ham(), duzgun(DONMA_AYAR.basi, DONMA_AYAR.sonu, kar()));
  const dokunmatik = matchMedia("(pointer: coarse)").matches;
  const grup = new THREE.Group();
  grup.userData.tip = "yasamizi";

  const yerler = yasamYerleri();
  const daireler = [...yerler.kul, ...yerler.tezek].map((y) => ({ x: y.x, z: y.z, yaricap: y.daireYaricapi }));

  const bulut = tozBulutuOlustur(dokunmatik ? 130 : 240);
  const kul = kulSistemiOlustur({ yerler: yerler.kul, bulut, dokunmatik, islak, yagmur });
  const tezek = tezekSistemiOlustur({ yerler: yerler.tezek, bulut, dokunmatik, islak, yagmur });
  grup.add(kul.mesh, tezek.mesh, bulut.mesh);

  // Oyuncunun yatay hızı kameranın konum farkından bulunur (kontrol.js'e dokunmadan).
  const onceki = new THREE.Vector2();
  let ilk = true;
  const oyuncu = { x: 0, z: 0, vx: 0, vz: 0, hiz: 0 };

  return {
    mesh: grup,
    daireler,
    yakin(konum, menzil) {
      return daireler.filter((d) => Math.abs(d.x - konum.x) < menzil && Math.abs(d.z - konum.z) < menzil);
    },
    guncelle(konum, gecen, simdi, isik = 1) {
      if (!(gecen > 0)) return;
      gecen = Math.min(gecen, 0.05); // sekme/arka plandan dönüşte fizik patlamasın
      if (ilk) { onceki.set(konum.x, konum.z); ilk = false; }
      let vx = (konum.x - onceki.x) / gecen, vz = (konum.z - onceki.y) / gecen;
      onceki.set(konum.x, konum.z);
      if (Math.hypot(vx, vz) > 25) vx = vz = 0; // ışınlanma/yeniden doğma: hız sayılmaz
      const k = Math.min(1, gecen * 12);
      oyuncu.vx += (vx - oyuncu.vx) * k;
      oyuncu.vz += (vz - oyuncu.vz) * k;
      oyuncu.hiz = Math.hypot(oyuncu.vx, oyuncu.vz);
      oyuncu.x = konum.x; oyuncu.z = konum.z;

      kul.guncelle(oyuncu, gecen, simdi, isik);
      tezek.guncelle(oyuncu, gecen, simdi);
      bulut.guncelle(gecen, simdi, isik);
    },
  };
}
