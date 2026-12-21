// ana.js — sahneyi, kamerayı, ışığı ve döngüyü kurar.
// Yeni bir aşama (bitki/hayvan, yerleşim, karakter...) eklendikçe
// burada sadece bir "import" ve bir "sahne.add(...)" satırı büyür.

import * as THREE from "three";
import { pikselOrani, pikselAyarlayici } from "./piksel.js";
import { araziOlustur, yukseklik } from "./harita.js";
import { kontrolOlustur } from "./kontrol.js";
import { cimOlustur } from "./cim.js";
import { bitkiOlustur } from "./bitki.js";
import { tasOlustur } from "./tas.js";
import { bocekOlustur } from "./bocek.js";
import { kazmaOlustur } from "./kazma.js";
import { buluntuOlustur } from "./buluntu.js";
import { dunyaOlustur } from "./dunya.js";
import { gokyuzuOlustur } from "./gokyuzu.js";
import { dokuntuOlustur } from "./dokuntu.js";
import { ayakIziOlustur } from "./ayakizi.js";
import { yuzeyOlustur } from "./yuzey.js";
import { ruzgarOlustur, firtinaAyarla } from "./ruzgar.js"; // firtinaAyarla: fırtına şiddeti rüzgâr dalgasına yazılır (1.8.5.1)
import { kalintiOlustur } from "./kalinti.js";
import { yasamIziOlustur } from "./yasamizi.js";
import { bolgelerOlustur } from "./bolgeler.js";
import { pusulaOlustur } from "./pusula.js";
import { miniHaritaOlustur } from "./minharita.js";
import { tesviyeDenemesiKur, tesviyeKabaDaireleri, tesviyeYakinDaireleri } from "./tesviye.js";
import { tesviyeDokusuOlustur } from "./tesviyedoku.js";
import { isaretOlustur } from "./isaret.js";
import { sisKur } from "./sis.js";
import { golgeKur, golgeOlustur } from "./golge.js";
import { renkKur, renkOlustur } from "./renk.js";
import { aoOlustur } from "./ao.js";
import { bloomOlustur } from "./bloom.js";
import { havaOlustur } from "./hava.js";
import { simsekOlustur } from "./simsek.js"; // 1.8.5.2: fırtınada şimşek
import { yagmurOlustur } from "./yagmur.js";
import { karOlustur } from "./kar.js";
import { sicramaOlustur } from "./sicrama.js";
import { islakKur, islakOlustur, islakKodla } from "./islak.js";
import { karKur, karOrtusuOlustur, karSicakAyarla } from "./karortusu.js";
import { atesOlustur } from "./ates.js"; // 1.9.2: ateş (taş halkalı ocak, alev, kıvılcım, duman, ışık)
import { isikHavuzuOlustur } from "./isikhavuzu.js"; // 1.9.4: sabit sayida nokta isik, ates ve mesale kaynaklari bunlara dagitilir
import { mesaleOlustur } from "./mesale.js"; // 1.9.3: elde taşınan meşale (alev, ışık, sallanma)
import { karYiginOlustur } from "./karyigin.js"; // kar-11 (1.8.4.5e): kazılan kar çukurun yanında yığın olur
import { camurBagla } from "./camur.js";
import { catlakBagla } from "./catlak.js"; // 1.10.1: kuruyan killi zeminde çatlak toprak (camurBagla'dan SONRA bağlanır)
import { birikintiBagla, birikintiOlustur } from "./birikinti.js";
import { akintiOlustur } from "./akinti.js"; // 1.10.3: yağmurda yatakta geçici akıntı
import { fpsOlustur } from "./fps.js";

// Yapı zemini sınaması (1.6.8): adreste ?tesviye=dene varsa üç sınama alanı kurulur.
// Tesviye alanları arazi/çim/bitki/taş kurulmadan ÖNCE eklenmelidir (Aşama 3 yapı planı da buraya eklenecek).
if (new URLSearchParams(location.search).get("tesviye") === "dene") tesviyeDenemesiKur(yukseklik);

// Sis (1.7.1): three.js sis kodunu değiştirir; ilk çizimden ÖNCE çağrılmalıdır.
sisKur();
golgeKur(); // gölge solması (1.7.2); ilk çizimden önce
renkKur(); // renk düzeltme (1.7.3); ilk çizimden önce
islakKur(); // ıslak görünüm (1.8.3.3): standart malzeme shader parçalarını yamalar; ilk çizimden önce
karKur(); // kar örtüsü görünümü (1.8.4.2): islakKur'dan SONRA (onun boyadığı rengin üstüne biner); ilk çizimden önce

const sahne = new THREE.Scene();
sahne.background = new THREE.Color(0x8fb8d9);
// near/far burada sis uzaklığı DEĞİL, güneş yönüdür (gokyuzu.js her karede yazar; bkz. sis.js).
sahne.fog = new THREE.Fog(0x8fb8d9, 0.5, 0.5);

const kamera = new THREE.PerspectiveCamera(
  60,
  innerWidth / innerHeight,
  0.1,
  1000
);
// Kameranın başlangıç konumunu ve bakışını kontrol.js belirler (zemine oturmuş birinci şahıs).

const olusturucu = new THREE.WebGLRenderer({ antialias: true });
olusturucu.setPixelRatio(pikselOrani());
olusturucu.setSize(innerWidth, innerHeight);
olusturucu.shadowMap.enabled = true;
olusturucu.shadowMap.type = THREE.PCFSoftShadowMap;
olusturucu.outputColorSpace = THREE.SRGBColorSpace;
olusturucu.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(olusturucu.domElement);

// Güneş (yönlü ışık) + gökyüzü/toprak dolgu ışığı (gerçekçi dış mekân aydınlatması)
const gunes = new THREE.DirectionalLight(0xfff1d6, 2.2);
// Gölge alanı dar tutulur (80 m, ~4 cm/piksel) ve oyuncuyu izler: keskin, izsiz gölge (kayma ve solma: golge.js).
const gunesUzakligi = new THREE.Vector3(-60, 90, 40);
const gunesYonu = gunesUzakligi.clone().normalize();
gunes.position.copy(gunesUzakligi);
gunes.castShadow = true;
gunes.shadow.mapSize.set(2048, 2048);
gunes.shadow.camera.left = -40;
gunes.shadow.camera.right = 40;
gunes.shadow.camera.top = 40;
gunes.shadow.camera.bottom = -40;
gunes.shadow.camera.far = 300;
gunes.shadow.bias = -0.0004;
gunes.shadow.normalBias = 0.03; // yüzeyin kendi üstüne çizgi düşürmesini önler
sahne.add(gunes.target);

// Gölge penceresi: tam piksel adımlarıyla kayar, bakılan yöne öne uzanır, kenarda söner; derinlik payı güneşe göre (golge.js).
const golge = golgeOlustur({ gunes, gunesYonu, gunesUzakligi });
sahne.add(gunes);

const dolguIsik = new THREE.HemisphereLight(0x9fc6ff, 0x4a3b25, 0.6);
sahne.add(dolguIsik);

// Hava durumu (1.8): bulutluluk, pus, yağmur şiddeti; gökyüzü, ışık, sis ve yağmur okur (hava.js).
const hava = havaOlustur();
firtinaAyarla(hava.firtina()); // ?hava=firtinali ile açılışta ilk karede de fırtına geçerli olsun
const gokyuzu = gokyuzuOlustur({ sahne, gunes, dolguIsik, gunesYonu, gunesUzakligi, hava });
sahne.add(gokyuzu.mesh);
const simsek = simsekOlustur({ kamera, hava, yukseklik }); // 1.8.5.2 (ses kancası `vurdu` 1.8.5.3'te bağlanır)
sahne.add(simsek.mesh);

// Islaklık (1.8.3.3): yağmurda artar, dinince yavaşça kurur; görünümü shader'lar `fog.far` üzerinden okur (islak.js).
const islak = islakOlustur({ hava, isikGucu: gokyuzu.isikGucu, erime: () => karOrtusu.erimeHizi() }); // kar-7: eriyen kar toprağı ıslatır (karOrtusu aşağıda kurulur; çağrı kareler sırasında yapılır)
// Kar örtüsü (1.8.4.2): kar yağarken zemin yavaşça beyazlar, dinince çok yavaş erir; görünümü shader'lar `fog.far` üzerinden okur (karortusu.js).
const karOrtusu = karOrtusuOlustur({ hava, isikGucu: gokyuzu.isikGucu });
// Su birikintileri (1.8.3.5): uzun yağmurda alçak düz yerlerde dolar, dinince güneşle çekilir (birikinti.js).
const birikinti = birikintiOlustur({ hava, islak, isikGucu: gokyuzu.isikGucu, erime: karOrtusu.erimeHizi }); // kar-7: eriyen kar alçak yerde su biriktirir
const akinti = akintiOlustur({ birikinti: () => birikinti.seviye(), isikGucu: gokyuzu.isikGucu }); // yatak akıntısı (1.10.3): birikinti dolunca yatakta çamurlu su akar, yağmur dinince çekilir

// Renk ve ton (1.7.3): gün saatine göre pozlama, vinyet, ince film tanesi (renk.js).
const renk = renkOlustur({ olusturucu, gunesYonu, isikGucu: gokyuzu.isikGucu });

const arazi = araziOlustur();
sahne.add(arazi);
sahne.add(akinti.mesh);

// Acik dunya: merkez arazinin disi parca parca yuklenir (menzil = sis sonu).
const dunya = dunyaOlustur({ arazi, menzil: 300 });
sahne.add(dunya.mesh);
dunya.guncelle({ x: 0, z: 0 }, Infinity);

const cimIsigi = { position: gunesYonu, guc: 1 }; // çim: ışık yönü ve parıltı gücü
const cim = cimOlustur({ gunesIsigi: cimIsigi });
sahne.add(cim.mesh);

const kalinti = kalintiOlustur();
sahne.add(kalinti.mesh);

const yasamIzi = yasamIziOlustur({ islak: islak.seviye, yagmur: hava.yagmur, kar: karOrtusu.seviye }); // ıslak kül/tezek: yapışır, savrulmaz, yağmurda çöker (1.8.3.3b.4)
sahne.add(yasamIzi.mesh);

const tas = tasOlustur();
sahne.add(tas.mesh);
tas.araziyeBagla(arazi);
const tesviyeDokusu = tesviyeDokusuOlustur(); // yapı zeminlerinin ince ayrıntısı (tas.araziyeBagla'dan sonra)
tesviyeDokusu.baglan(arazi);
birikintiBagla(arazi.material); // su birikintisi (1.8.3.5): camurBagla'dan sonra çağrılır (aynı malzemede `vCamur` kullanır, uzak parçalar için dunya.js, kazma kareleri için kazma.js kendi malzemesine bağlar)
camurBagla(arazi.material); // ıslak killi zeminde çamur (1.8.3.4): tas.araziyeBagla ve tesviyeDokusu.baglan'dan SONRA (onların kodunu zincirler); uzak parçalar için dunya.js kendi malzemesine bağlar
catlakBagla(arazi.material); // 1.10.1: çatlak toprak (camurBagla'nın köşe niteliğini ve değişkenlerini kullanır)

// İşaret koyma (1.6.9): kazık / taş yığını; çim, bitki ve döküntü bu işaretlerin altından kalkar.
const isaret = isaretOlustur({ degisince: () => cim.engelAyarla([...tas.daireler, ...kalinti.daireler, ...isaret.daireler]) });
sahne.add(isaret.mesh);
cim.engelAyarla([...tas.daireler, ...kalinti.daireler, ...isaret.daireler]);

const bitki = bitkiOlustur({ tasDaireleri: [...tas.daireler, ...tesviyeKabaDaireleri(), ...isaret.daireler] });
sahne.add(bitki.mesh);

const bocek = bocekOlustur({ cicekler: bitki.mesh.children.slice(1) });
sahne.add(bocek.mesh);

// Kazılan kar yığını (1.8.4.5e): yüksekliği kazma.zemin verir (kazma aşağıda kurulur; çağrı kareler sırasında yapılır); kar erirken yığın küçülür.
const karYigin = karYiginOlustur({ zemin: (x, z) => kazma.zemin(x, z), erime: () => karOrtusu.erimeHizi() });
sahne.add(karYigin.mesh);

// Ateş (1.9.2): düğme/T ile kurulur; çim ve döküntü ateşin altından kalkar. kazma aşağıda kurulur, zemin çağrısı kareler sırasında yapılır.
// Işık havuzu (1.9.4): ateş ve meşale ışıkları (ve ileride yapı ışıkları) bu sabit sayıdaki noktasal ışığa dağıtılır; sayı değişmez (shader yeniden derlenmez).
const isikHavuzu = isikHavuzuOlustur();
sahne.add(isikHavuzu.mesh);

const ates = atesOlustur({
  zemin: (x, z) => kazma.zemin(x, z), isikGucu: gokyuzu.isikGucu, isikHavuzu, yagmur: hava.yagmur, kar: hava.kar, // 1.9.5.3: kar yağarken eriyen zemin yeniden kapanır; 1.9.5.1: yağmurda ateş (odun ıslanır, alev küçülür, söner)
  degisince: () => cim.engelAyarla([...tas.daireler, ...tas.izler, ...kazma.daireler, ...karYigin.daireler, ...ates.daireler, ...kalinti.daireler, ...isaret.daireler]),
});
sahne.add(ates.mesh);

// Meşale (1.9.3): Meşale düğmesi / R tuşu; elde yanar, yürürken sallanır. Işığı açılışta kurulur (ışık sayısı sonradan değişmez).
const mesale = mesaleOlustur({ kamera, isikGucu: gokyuzu.isikGucu, isikHavuzu, yagmur: hava.yagmur, kar: hava.kar }); // 1.9.5.4: yağmur/kar meşalenin başını ıslatır, fırtına alevi çömeltir
sahne.add(mesale.mesh);

const kazma = kazmaOlustur({
  arazi, kamera, yukseklik, karKazildi: karYigin.ekle, islak: islak.seviye, kar: karOrtusu.seviye, // kar katmani: kazilan yerde altindan toprak cikar (1.8.4.4);  ıslak toprakta ıslanma cephesi ve kazı zorluğu (1.8.3.3b.3)
  degisince: () => cim.engelAyarla([...tas.daireler, ...tas.izler, ...kazma.daireler, ...karYigin.daireler, ...ates.daireler, ...kalinti.daireler, ...isaret.daireler]),
  kazildiginda: (x, z) => buluntu.kazildi(x, z),
});
sahne.add(kazma.mesh);

const buluntu = buluntuOlustur({ zemin: kazma.zemin, yukseklik });
sahne.add(buluntu.mesh);

const dokuntu = dokuntuOlustur();
sahne.add(dokuntu.mesh);

const ayakIzleri = ayakIziOlustur({ islak: islak.seviye, kar: karOrtusu.seviye, isik: gokyuzu.isikGucu }); // ıslak zeminde iz belirgin ve kalıcı (1.8.3.3b.2)
sahne.add(ayakIzleri.mesh);

const ruzgar = ruzgarOlustur();
sahne.add(ruzgar.mesh);

// Yağmur damlaları (1.8.3.1): kameranın çevresinde düşen şeritler; şiddeti hava.js verir (yagmur.js).
const yagmur = yagmurOlustur({ olusturucu, kamera, hava, sisRengi: sahne.fog.color, isikGucu: gokyuzu.isikGucu });
sahne.add(yagmur.mesh);

// Zemine çarpma (1.8.3.2): halka + sıçrayan damlacıklar; yüksekliği kazma.zemin verir (sicrama.js).
const sicrama = sicramaOlustur({ olusturucu, kamera, hava, zemin: (x, z) => kazma.zemin(x, z), renk: yagmur.renk, isikGucu: gokyuzu.isikGucu });
sahne.add(sicrama.mesh);

// Kar yağışı (1.8.4.1): kameranın çevresinde yavaş, savrularak düşen taneler; şiddeti hava.js verir (kar.js).
const kar = karOlustur({ olusturucu, kamera, hava, sisRengi: sahne.fog.color, isikGucu: gokyuzu.isikGucu });
sahne.add(kar.mesh);

const yuzey = yuzeyOlustur({ islak: islak.seviye, kar: karOrtusu.seviye, su: akinti.suKatsayisi }); // ıslak zeminde yürüme yavaşlar (1.8.3.3b.1)
const bolgeler = bolgelerOlustur();
const pusula = pusulaOlustur({ isaretler: isaret.liste });
const miniHarita = miniHaritaOlustur({ isaretler: isaret.liste });
const kontrol = kontrolOlustur(kamera, olusturucu.domElement, kazma.zemin, { haritaYaricapi: Infinity, hizCarpani: yuzey.hizCarpani, adimOlunca: yuzey.adim });

// Ortam gölgesi (1.7.4): masaüstünde varsayılan açık, dokunmatikte kapalı; sol üstteki düğme / O tuşu (ao.js).
// Derinlik geçişinde çizilmeyecekler: ince/dalgalı şeyler (çim, bitki, böcek, rüzgâr tozu, ayak izi, gökyüzü).
const ao = aoOlustur({
  olusturucu, sahne, kamera, arazi,
  gizle: () => [cim.mesh, bitki.mesh, bocek.mesh, ruzgar.mesh, ayakIzleri.mesh, gokyuzu.mesh, mesale.mesh],
});

// Işıma (1.7.5): ekran görüntüsündeki çok parlak yerlere (güneş, ay) yumuşak ışıma; sol üstte "Işıma" düğmesi / B tuşu (bloom.js).
const bloom = bloomOlustur({ olusturucu });

// Önısıtma (1.9.4): ateş ve meşale shader/dokuları yükleme ekranı açıkken derlenir; ilk kuruşta/yakışta takılma olmasın.
ates.isit(olusturucu, sahne, kamera);
mesale.isit(olusturucu, sahne, kamera);

document.getElementById("yukleniyor").remove();

const piksel = pikselAyarlayici(olusturucu);

addEventListener("resize", () => {
  piksel.boyut();
  kamera.aspect = innerWidth / innerHeight;
  kamera.updateProjectionMatrix();
  olusturucu.setSize(innerWidth, innerHeight);
});

const saat = new THREE.Clock();
const oncekiKonum = new THREE.Vector3();
const fps = fpsOlustur(); // FPS ve takılma göstergesi (fps-2): alt orta; P tuşu açar/kapatır, ?fps=kapali kurmaz

function dongu() {
  requestAnimationFrame(dongu);
  fps.kareBasla();
  piksel.kare();
  const gecen = saat.getDelta();
  oncekiKonum.copy(kamera.position);
  kontrol.guncelle(gecen); fps.isaret("kontrol");
  isaret.guncelle(kamera); fps.isaret("isaret");
  dunya.guncelle(kamera.position); fps.isaret("dunya");
  bitki.engelle(kamera.position, oncekiKonum); fps.isaret("bitki-engel");
  if (tas.guncelle(kamera.position, oncekiKonum, gecen)) cim.engelAyarla([...tas.daireler, ...tas.izler, ...kazma.daireler, ...karYigin.daireler, ...ates.daireler, ...kalinti.daireler, ...isaret.daireler], true); fps.isaret("tas"); // yurume-2: taş oturunca çim maskesi kareler boyunca yenilenir
  bitki.guncelle(kamera.position); fps.isaret("bitki");
  tesviyeDokusu.guncelle(kamera.position); fps.isaret("tesviyedoku");
  cim.guncelle(kamera.position, saat.elapsedTime, karOrtusu.seviye()); fps.isaret("cim");
  bocek.guncelle(kamera.position, saat.elapsedTime); fps.isaret("bocek");
  dokuntu.guncelle(kamera.position, kazma.daireler.concat(karYigin.daireler, ates.daireler, kalinti.yakin(kamera.position, 70), yasamIzi.yakin(kamera.position, 70), tesviyeYakinDaireleri(kamera.position.x, kamera.position.z, 70), isaret.daireler), karOrtusu.seviye()); fps.isaret("dokuntu"); // kar-9: kar örtüsü döküntüyü gömer (1.8.4.5c)
  ayakIzleri.guncelle(kamera.position, saat.elapsedTime); fps.isaret("ayakizi");
  yasamIzi.guncelle(kamera.position, gecen, saat.elapsedTime, gokyuzu.isikGucu()); fps.isaret("yasamizi");
  bolgeler.guncelle(kamera.position, gecen);
  pusula.guncelle(kamera, gecen);
  miniHarita.guncelle(kamera, gecen); fps.isaret("harita-arayuz");
  ruzgar.guncelle(kamera.position, saat.elapsedTime, gecen, gokyuzu.isikGucu(), islak.seviye()); fps.isaret("ruzgar");
  hava.guncelle(gecen); // gokyuzu.guncelle'den ÖNCE: bulutluluk yenilenmiş olmalı
  simsek.guncelle(kamera.position, gecen); gokyuzu.parlat(simsek.parlama(), simsek.yon()); // 1.8.5.2: gokyuzu.guncelle'den ÖNCE
  firtinaAyarla(hava.firtina()); // 1.8.5.1: rüzgâr (toz, yaprak, çim, yağmur eğimi, kar, kül) bir sonraki karede fırtınaya uyar
  gokyuzu.guncelle(kamera.position, gecen); fps.isaret("gokyuzu");
  cimIsigi.guc = gokyuzu.isikGucu();
  islak.guncelle(gecen);
  karOrtusu.guncelle(gecen);
  ates.guncelle(kamera, saat.elapsedTime, gecen); karSicakAyarla(ates.sicaklar()); // 1.9.5.3: ateşin çevresinde kar erir (karortusu.js) // 1.9.2: alev, ışık, duman; ateşin içinden geçilmez
  mesale.guncelle(kamera, saat.elapsedTime, gecen); isikHavuzu.guncelle(kamera.position, gecen); fps.isaret("mesale"); // kaynaklar (ateş, meşale) yazıldıktan SONRA: en önemli kaynaklar sabit ışıklara dağıtılır; // 1.9.3: ateş.guncelle çarpışmayı bitirdikten SONRA (kamera konumu kesinleşmiş olmalı)
  karYigin.guncelle(gecen); // kar-11: eriyen kar yığını küçülür
  birikinti.guncelle(gecen); akinti.guncelle(kamera.position, gecen); fps.isaret("hava-seviyeleri");
  sahne.fog.far = islakKodla(gunesYonu.z, islak.seviye(), karOrtusu.seviye()); // gokyuzu.guncelle'nin yazdığı güneş z'sinin üzerine ıslaklık kademesi eklenir (islak.js)
  yagmur.guncelle(kamera.position, saat.elapsedTime, gecen); // gokyuzu.guncelle'den sonra: sis rengi ve ışık yenilenmiş olmalı
  sicrama.guncelle(kamera.position, saat.elapsedTime, gecen); // yagmur.guncelle'den sonra: renk yenilenmiş olmalı
  kar.guncelle(kamera.position, saat.elapsedTime, gecen); fps.isaret("yagis"); // gokyuzu.guncelle'den sonra: sis rengi ve ışık yenilenmiş olmalı
  golge.guncelle(kamera, gecen); // gokyuzu.guncelle'den sonra: güneş yönü yenilenmiş olmalı
  renk.guncelle(gecen); fps.isaret("golge-renk"); // gokyuzu.guncelle'den sonra: güneş yüksekliği yenilenmiş olmalı
  fps.mantikBitti(); // oyun mantığı bitti, çizim komutları başlıyor
  olusturucu.render(sahne, kamera);
  ao.ciz(); // ana çizimden SONRA: derinlikten ortam gölgesi hesaplanıp ekrana çarpılır
  bloom.ciz(); // en son: ekran görüntüsündeki parlak yerlerden ışıma çıkarılıp ekrana eklenir
  fps.kareBitti();
}
dongu();
