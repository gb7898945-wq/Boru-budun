// kontrol.js — Bozkır Obası: yürüme ve etrafa bakma (birinci şahıs)
// Masaüstü: W/A/S/D veya ok tuşları, Shift = koşma, fareyle bakmak için ekrana tıkla.
// Mobil: ekranın sol yarısında parmağı sürükle = yürü, sağ yarısında sürükle = etrafa bak.
//
// Kullanım (ana.js içinde):
//   import { kontrolOlustur } from './kontrol.js';
//   import { yukseklik } from './harita.js';
//   const kontrol = kontrolOlustur(kamera, renderer.domElement, yukseklik);
//   // render döngüsünde her karede: kontrol.guncelle(gecenSure);   (saniye cinsinden)

import * as THREE from 'three';

export function kontrolOlustur(kamera, dokunmaAlani, yukseklikFonksiyonu, ayarlar = {}) {
  const gozYuksekligi = ayarlar.gozYuksekligi ?? 1.7;
  const yurumeHizi = ayarlar.yurumeHizi ?? 5;
  const kosmaHizi = ayarlar.kosmaHizi ?? 11;
  const haritaYaricapi = ayarlar.haritaYaricapi ?? 140;
  const fareHassasiyeti = ayarlar.fareHassasiyeti ?? 0.0022;
  const dokunmaHassasiyeti = ayarlar.dokunmaHassasiyeti ?? 0.005;
  const joystickYaricapi = 60;
  // İsteğe bağlı kancalar (yuzey.js): zemine göre hız çarpanı ve adım olayı
  const hizCarpani = ayarlar.hizCarpani ?? null;      // (x, z) => çarpan
  const adimOlunca = ayarlar.adimOlunca ?? null;      // (x, z, kosuyor) => {}
  let adimMesafesi = 0.8;                             // ilk adım hemen duyulsun

  // Bakış açıları (radyan)
  let yatayAci = 0;
  let dikeyAci = 0;
  kamera.rotation.order = 'YXZ';

  // Klavye durumu
  const tuslar = { ileri: false, geri: false, sol: false, sag: false, kos: false };

  // Joystick durumu: -1..1 arası
  const joystick = { x: 0, y: 0 };
  let joystickParmakNo = null;
  let joystickBaslangic = { x: 0, y: 0 };
  let bakisParmakNo = null;
  let bakisSon = { x: 0, y: 0 };

  // Joystick görseli (sadece dokunmatik kullanımda gösterilir)
  const joystickTaban = document.createElement('div');
  const joystickTopuz = document.createElement('div');
  Object.assign(joystickTaban.style, {
    position: 'fixed', width: (joystickYaricapi * 2) + 'px', height: (joystickYaricapi * 2) + 'px',
    borderRadius: '50%', border: '2px solid rgba(255,255,255,0.35)',
    background: 'rgba(255,255,255,0.08)', display: 'none', pointerEvents: 'none', zIndex: '10'
  });
  Object.assign(joystickTopuz.style, {
    position: 'absolute', width: '50px', height: '50px', borderRadius: '50%',
    background: 'rgba(255,255,255,0.45)', left: (joystickYaricapi - 25) + 'px',
    top: (joystickYaricapi - 25) + 'px'
  });
  joystickTaban.appendChild(joystickTopuz);
  document.body.appendChild(joystickTaban);

  dokunmaAlani.style.touchAction = 'none';

  // ---- Klavye ----
  function tusDegistir(olay, basili) {
    switch (olay.code) {
      case 'KeyW': case 'ArrowUp': tuslar.ileri = basili; break;
      case 'KeyS': case 'ArrowDown': tuslar.geri = basili; break;
      case 'KeyA': case 'ArrowLeft': tuslar.sol = basili; break;
      case 'KeyD': case 'ArrowRight': tuslar.sag = basili; break;
      case 'ShiftLeft': case 'ShiftRight': tuslar.kos = basili; break;
    }
  }
  window.addEventListener('keydown', (olay) => tusDegistir(olay, true));
  window.addEventListener('keyup', (olay) => tusDegistir(olay, false));

  // ---- Fare (pointer lock) ----
  dokunmaAlani.addEventListener('click', () => {
    if (document.pointerLockElement !== dokunmaAlani && dokunmaAlani.requestPointerLock) {
      // Sadece fare ile tıklandığında kilitle; dokunmada kilit gerekmez
      if (!dokunmaKullaniliyor) dokunmaAlani.requestPointerLock();
    }
  });
  document.addEventListener('mousemove', (olay) => {
    if (document.pointerLockElement !== dokunmaAlani) return;
    bakisiDondur(olay.movementX * fareHassasiyeti, olay.movementY * fareHassasiyeti);
  });

  function bakisiDondur(yatayFark, dikeyFark) {
    yatayAci -= yatayFark;
    dikeyAci -= dikeyFark;
    const sinir = Math.PI / 2 - 0.05;
    dikeyAci = Math.max(-sinir, Math.min(sinir, dikeyAci));
  }

  // ---- Dokunma ----
  let dokunmaKullaniliyor = false;

  dokunmaAlani.addEventListener('pointerdown', (olay) => {
    if (olay.pointerType !== 'touch') return;
    dokunmaKullaniliyor = true;
    const solYarim = olay.clientX < window.innerWidth / 2;
    if (solYarim && joystickParmakNo === null) {
      joystickParmakNo = olay.pointerId;
      joystickBaslangic = { x: olay.clientX, y: olay.clientY };
      joystickTaban.style.left = (olay.clientX - joystickYaricapi) + 'px';
      joystickTaban.style.top = (olay.clientY - joystickYaricapi) + 'px';
      joystickTaban.style.display = 'block';
      joystickTopuz.style.transform = 'translate(0px, 0px)';
    } else if (!solYarim && bakisParmakNo === null) {
      bakisParmakNo = olay.pointerId;
      bakisSon = { x: olay.clientX, y: olay.clientY };
    }
    dokunmaAlani.setPointerCapture(olay.pointerId);
  });

  dokunmaAlani.addEventListener('pointermove', (olay) => {
    if (olay.pointerType !== 'touch') return;
    if (olay.pointerId === joystickParmakNo) {
      let fx = olay.clientX - joystickBaslangic.x;
      let fy = olay.clientY - joystickBaslangic.y;
      const uzaklik = Math.hypot(fx, fy);
      if (uzaklik > joystickYaricapi) {
        fx = (fx / uzaklik) * joystickYaricapi;
        fy = (fy / uzaklik) * joystickYaricapi;
      }
      joystick.x = fx / joystickYaricapi;
      joystick.y = fy / joystickYaricapi;
      joystickTopuz.style.transform = 'translate(' + fx + 'px, ' + fy + 'px)';
    } else if (olay.pointerId === bakisParmakNo) {
      bakisiDondur(
        (olay.clientX - bakisSon.x) * dokunmaHassasiyeti,
        (olay.clientY - bakisSon.y) * dokunmaHassasiyeti
      );
      bakisSon = { x: olay.clientX, y: olay.clientY };
    }
  });

  function parmakBirak(olay) {
    if (olay.pointerId === joystickParmakNo) {
      joystickParmakNo = null;
      joystick.x = 0;
      joystick.y = 0;
      joystickTaban.style.display = 'none';
    } else if (olay.pointerId === bakisParmakNo) {
      bakisParmakNo = null;
    }
  }
  dokunmaAlani.addEventListener('pointerup', parmakBirak);
  dokunmaAlani.addEventListener('pointercancel', parmakBirak);

  // ---- Başlangıç konumu: haritanın ortası, zemine oturmuş ----
  kamera.position.set(0, yukseklikFonksiyonu(0, 0) + gozYuksekligi, 0);

  let dikeyHiz = 0; // gözün düşey hızı (yurume-1)

  // ---- Her karede çağrılır ----
  function guncelle(gecenSure) {
    // Çok uzun karelerde (sekme arka plana gidince) ani sıçramayı önle
    const dt = Math.min(gecenSure, 0.1);

    // Hareket girdisi: ileri/geri (+ ileri), sağ/sol (+ sağ)
    let ileriGirdi = (tuslar.ileri ? 1 : 0) - (tuslar.geri ? 1 : 0) - joystick.y;
    let yanGirdi = (tuslar.sag ? 1 : 0) - (tuslar.sol ? 1 : 0) + joystick.x;
    const girdiBuyuklugu = Math.hypot(ileriGirdi, yanGirdi);
    if (girdiBuyuklugu > 1) {
      ileriGirdi /= girdiBuyuklugu;
      yanGirdi /= girdiBuyuklugu;
    }

    const hiz = (tuslar.kos ? kosmaHizi : yurumeHizi) * (hizCarpani ? hizCarpani(kamera.position.x, kamera.position.z) : 1);
    const sinY = Math.sin(yatayAci);
    const cosY = Math.cos(yatayAci);

    // Bakılan yöne göre dünya koordinatında hareket
    const dx = (-sinY * ileriGirdi + cosY * yanGirdi) * hiz * dt;
    const dz = (-cosY * ileriGirdi - sinY * yanGirdi) * hiz * dt;

    let yeniX = kamera.position.x + dx;
    let yeniZ = kamera.position.z + dz;

    // Harita sınırı (dairesel)
    const merkezdenUzaklik = Math.hypot(yeniX, yeniZ);
    if (merkezdenUzaklik > haritaYaricapi) {
      yeniX *= haritaYaricapi / merkezdenUzaklik;
      yeniZ *= haritaYaricapi / merkezdenUzaklik;
    }

    // Zemine oturt (yurume-1): küçük tümsekler gözü oynatmasın diye yükseklik ayak çevresinden
    // ortalanır ve kritik sönümlü yayla izlenir (ani başlama/durma olmaz)
    const r = 0.7;
    const hedefY = gozYuksekligi + (
      yukseklikFonksiyonu(yeniX, yeniZ) * 2 +
      yukseklikFonksiyonu(yeniX + r, yeniZ) + yukseklikFonksiyonu(yeniX - r, yeniZ) +
      yukseklikFonksiyonu(yeniX, yeniZ + r) + yukseklikFonksiyonu(yeniX, yeniZ - r)) / 6;
    const w = 8, fark = kamera.position.y - hedefY;
    const gecici = (dikeyHiz + w * fark) * dt, sonum = Math.exp(-w * dt);
    dikeyHiz = (dikeyHiz - w * gecici) * sonum;
    // dik yamaçta göz zeminden fazla kopmasın
    const yeniY = Math.max(hedefY - 0.4, Math.min(hedefY + 0.4, hedefY + (fark + gecici) * sonum));

    const yurunen = Math.hypot(yeniX - kamera.position.x, yeniZ - kamera.position.z);
    kamera.position.set(yeniX, yeniY, yeniZ);

    // Adım olayı: yürünen mesafe bir adım boyunu aşınca (koşarken adım daha uzun)
    if (adimOlunca) {
      adimMesafesi += yurunen;
      const adimBoyu = tuslar.kos ? 2.3 : 1.5;
      if (adimMesafesi >= adimBoyu) {
        adimMesafesi -= adimBoyu;
        adimOlunca(yeniX, yeniZ, tuslar.kos);
      }
    }
    kamera.rotation.set(dikeyAci, yatayAci, 0);
  }

  return { guncelle };
}
