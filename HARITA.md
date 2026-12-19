# BOZKIR OBASI — v2 (sıfırdan, gerçekçi)

**Anahtar kelime:** `HARITA`

> Bu dosya projenin tek master metni. Yeni bir sohbete (hangi yapay zeka olursa olsun) başlarken bu dosyanın tam içeriğini yapıştırın ya da linkini verin, ardından "HARITA kurallarına göre devam et" deyin. Anahtar kelimenin tek başına bir anlamı yok; onu anlamlı kılan bu dosyanın o sohbete verilmiş olmasıdır.

Bu, v1'in (eski, stilize, tek harfli değişkenli kod) tamamen yerine geçer. v1'e veya eski HARITA.md/ANAYASA.md'ye referans vermeyin — proje hiç yapılmamış gibi kabul edilir.

## 1) Oyun

Göktürk / bozkır-oba temalı, tarayıcıda (masaüstü + mobil) çalışan 3B bir oyun. Görsel hedef: **gerçekçi**, stilize/karikatür değil.

## 2) Teknoloji

- three.js, CDN üzerinden tam (küçültülmemiş) ve sabitlenmiş sürüm: `three@0.160.0`, ES module importmap ile (`index.html`'e bakın). Sürüm yükseltilecekse bilinçli bir karar olarak yapılır, rastgele değil.
- Modüller okunabilir Türkçe isimlerle yazılır (`arazi`, `yukseklik`, `olustur` gibi) — v1'deki tek harfli/aşırı sıkıştırılmış stil **yok**.
- Harici resim/doku dosyası yok; her doku Canvas ile kodda üretilir (CanvasTexture).
- Gerçek PBR malzemeler kullanılır (`MeshStandardMaterial` vb.) — bu motorda mevcut, v1'deki "yok" kısıtı bu projeye taşınmaz.
- `castShadow` / `receiveShadow` her ilgili parçada aktif edilir.

## 3) İnşa sırası (bu sırayı bozma)

1. **Harita / arazi** — devam ediyor, **tamamlanmadı**.
2. Bitki, böcek, küçük nesneler — beklemede.
3. Yerleşim yerleri, dağlar, tepeler, nehirler.
4. Karakterler (insan, hayvan).
5. Olay hikâyeleri, konuşmalar, görevler.

### Alt başlık kuralı (HER AŞAMA İÇİN GEÇERLİ)

- Her aşama alt başlıklara bölünür; alt başlıklar **sırayla ve tek tek** yapılır.
- Bir alt başlık telefonda denenip kullanıcı onaylamadan sıradakine geçilmez.
- İlk taslak ya da teslim edilen kod "bitti" sayılmaz. Yalnızca kullanıcının onayladığı alt başlık ✅ işaretlenir.
- Bir aşama, tüm alt başlıkları ✅ olmadan tamamlanmış sayılmaz.
- Alt başlıkları henüz yazılmamış bir aşamaya geçilince önce alt başlıklar belirlenip buraya eklenir.

### 1. aşama alt başlıkları

- [x] 1.1 Zemin çeşitliliği (yollar / patikalar dahil) ✅
- [x] 1.2 Zemin şekli ✅
- [x] 1.3 Gökyüzü / zaman / hava ✅ (hava durumu henüz yapılmadı)
- [x] 1.4 İnce detaylar ✅
  - ✅ Zemin döküntüleri (çakıl, taş, dal, saman, yaprak, ot öbekleri, tezek, kemik; basınca kırılan dallar)
  - ✅ Ayak izleri (`ayakizi.js`)
  - ✅ Rüzgârda toz ve yaprak (`ruzgar.js`)
  - ✅ Bozkır kalıntıları (`kalinti.js`): ocak yeri, kafatası, kaburga
- [x] 1.5 Oynanış etkileri (yüzeye göre hız/ses, kazma katmanları) ✅
  - **Not (ses):** Şu anki ayak sesleri geçici, kodla üretilmiş ve beğenilmedi. Kullanıcı ileride TÜM sesler için ses dosyası yükleyecek; o zaman "harici dosya yok" kuralı yalnız sesler için esner ve `yuzey.js` içindeki üretilmiş sesler dosyalarla değiştirilir. O zamana kadar sesle uğraşılmaz.
  - ✅ 1.5.1 Yüzeye göre yürüme hızı (`yuzey.js`): hız onaylandı; ses geçici (yukarıdaki nota bakın)
  - ✅ 1.5.2 Kazma katmanları (`kazma.js`): humus / löss / kil / ayrışmış taban / taş; kalınlık ve kil rengi bölgeye göre değişir, geçişler yumuşak
  - ✅ 1.5.3 Gömülü buluntular (`buluntu.js`): gerçek 3B, toprağa gömülü, kazdıkça ortaya çıkar (yazı yok); taş, kök, kireç yumrusu, kömür/kül, çömlek kırığı, kemik, hayvan iskeleti, nadir insan iskeleti; metal eşya yok
- [ ] 1.6 Yerleşim düzeni (genişletilmiş)
  - ✅ 1.6.1 Adlı bölgeler (`bolgeler.js`): her bölgeye Göktürk temalı ad; girince adı ekranda kısa süre görünür
  - ✅ 1.6.2 Pusula (`pusula.js`): gece ve gündüz okunur, yönü akıcı gösterir; ince ve gerçekçiliği bozmayan çizgi. Yönler harfle değil Türk geleneğindeki renklerle: kuzey kara, güney kızıl, doğu gök, batı ak, merkez sarı; ara yönler iki rengin karışımı ve iki adla (Kara Gök, Kızıl Gök, Kızıl Ak, Kara Ak); şerit baktığın yönün rengine yumuşakça geçer
  - ✅ 1.6.3 Mini harita (`minharita.js`): köşede küçük harita, dokununca tam ekran; oyuncunun yeri ve bölgeler
  - ❌ 1.6.4 Yer işaretleri: denendi, düşük poligonlu ve gerçekçi durmadığı için iptal edildi (kod kaldırıldı)
  - [x] 1.6.5 Dünya planı (`yerler.js`) ✅: obanın, otlakların, su yerlerinin ve yolların nerede olacağını tek dosyada belirleyen görünmez plan; sonraki aşamalar buradan okur
  - [x] 1.6.6 Patika ağı planı (`patika.js`) ✅: obadan `yerler.js`'teki gerçek yerlere (su, otlak, ~900 m içindeki uzak yerler) kıvrılarak uzanan yeni patikalar; `harita.js`'teki eski iki sabit "ana yol" kalıcı ticaret/geçiş yolu olarak duruyor, yeni ağla birleştirilip (`Math.max`) aynı `yolAgirligi`/`yolDaireleri` üzerinden tüm dosyalara yansıyor
  - [x] 1.6.7 Yaşam izleri ✅ (ikinci tur düzeltmeden sonra 19.12.2026'da telefonda onaylandı) (`yasam.js` plan, `yasamortak.js` ortak fizik/toz, `kul.js`, `tezek.js`, `yasamizi.js` birleştirici): oba çevresinde çiğnenmiş zemin + çimsiz yamalar; 30–62 m halkasında GERÇEK KÜL yığınları (dokulu tümsek + tek tek kül kırıntıları + kömür + yanık dal; ayakla ve güçlü rüzgârda dağılır, yığın erir) ve KURU TEZEK yığınları (tek tek fizikli kekler; çarpınca devrilir, üstündekiler dökülür, hızlı çarpan/basılan kırılır, parçalar ve toz kalır)
    - **2. tur düzeltmeler (19.12.2026, telefon geri bildirimi):** (1) Tezek keki artık AĞIR: tekme en çok 2,6 m/sn, kısa sıçrar, yüksek sürtünme, sönük sekme, yavaş dönüş; hızla yere durur. (2) Yığın dağılınca altta çıplak koni kalmıyordu → çekirdek koni kalan keklere göre alçalır, küçülür ve kekler azalınca tamamen kaybolur. (3) Kül: toz gölgelendiricisinde renk dönüşümü eksikti (toz koyu/silik kalıyordu) → düzeltildi; her ADIMDA ayağın altından kül bulutu kalkar; ayak dibindeki kırıntılar kısa sıçrar (uçuşmaz, hızla düşer); BULAŞMA: külün içine basınca ayakkabıya kül yapışır, yığından çıkınca ~5 adım boyunca her adımda ince toz kalkar ve yerde silik açık gri kül izi (35 sn'de silinir) çıkar, her adımda azalır.
  - [x] 1.6.8 Yapı zemini hazırlığı ✅ (tesviye-1 onaylanmadı; gerçekçilik turu tesviye-2 19.12.2026'da telefonda onaylandı) (`tesviye.js`, `tesviyedoku.js`; `harita.js`, `tas.js`, `yuzey.js`, `ayakizi.js`, `ana.js`, `index.html` küçük bağlantılar): yapıların altını düzleyen (tesviye) ve çimi kaldıran GÖRÜNMEZ altyapı; Aşama 3 için gerekli. Yapının kendisi çizilmez; Aşama 3 yalnız `tesviyeEkle({...})` ile bir tanım ekler.
    - Her alan üç bölgeden oluşur: **taban** (ayak izi + pay 1 m: zemin tam düz, çim yok, sıkışmış çıplak toprak rengi), **şev** (`gecis` m genişliğinde yumuşak kazı/dolgu; fark büyükse şev kendiliğinden genişler, en çok 12 m), **doğal zemin**. Şekiller: `daire` ve dönebilen `dikdortgen`.
    - Taban yüksekliği ayak izinin içinden alınan 9 örneğin ortalamasıdır (kazı ile dolgu dengeli); istenirse `yukseklik` ile sabit verilebilir.
    - Zemin yüksekliği tek yerden düzlenir (`harita.js` `yukseklik()`), bu yüzden arazi, uzak parçalar (`dunya.js`), çim yüksekliği, kazma, buluntu, bitki, böcek, mini harita ve hepsi aynı düz zemini görür. Çim, `yolDaireleri` üzerinden kalkar; bitki ve döküntü kaba dairelerle dışlanır; taş yapı tabanına konmaz; taban patika gibi sert toprak sayılır (yürüme hızı/ses, ayak izi).
    - **Tesviye alanları dünya kurulmadan ÖNCE eklenmelidir** (`ana.js`'te `araziOlustur()`'dan önce); sonradan eklenen görünmez.
    - **Sınama:** adrese `?tesviye=dene` eklenince üç alan kurulur (normal oyunda yok): Kurgan tabanı (9, 36; 0,8 m yükseltilmiş, yuvarlak), Otağ tabanı (66, -9; yuvarlak, eğimde), Ağıl tabanı (-39, 60; 14x9 m dönük dikdörtgen, eğimde). Konsolda konumlar yazılır; mini haritada da kahverengi leke olarak görünür.
    - **2. tur (tesviye-2, gerçekçilik):** (1) Kenar artık cetvelle çizilmiş gibi değil: her alanın kenarı kendi gürültüsüyle -0,2 / +0,55 m oynar (yapının ayak izi + 0,8 m payı hep düz tabanda kalır). (2) Şev kazıda ve dolguda farklı: kazı tarafı dik duvar ve yuvarlak köşe, dolgu tarafı yatık şev. (3) Çim kenarı: düz daire yerine düzensiz kenarlı dairelerle kalkar, dışında 2,4 m boyunca seyrekleşen küçük çıplak yamalar kalır. (4) Arazi ağı 1,9 m aralıklı olduğu için ince ayrıntı arazi malzemesine eklenen ekran kartı kodundadır (`tesviyedoku.js`; poligon eklemez, yüksekliği değiştirmez): oyuncu çevresindeki 80 m'lik pencere için 10 cm çözünürlüklü maske; yalnız ~16-28 m içinde çalışır. Yırtık toprak kenarı, nemli/tozlu lekeler, ince kum tanesi, seyrek küçük çakıl, yalnız bazı yerlerde ince kıvrımlı çatlak, yumuşak ayak izi lekeleri, kazı duvarında açık alt toprak, dolgu şevinde gevşek kesekli toprak, kazı duvarının dibinde su olugu, kenarda ince toz hâlesi, ışıkta çatlak/leke eğimi (bump). (5) `tesviyedoku.js`, `tas.araziyeBagla(arazi)`'dan SONRA `baglan(arazi)` ile bağlanır (onun `onBeforeCompile`'ını zincirler).
    - Bilinen sınır: `kalinti.js`'in sabit kalıntı noktaları tesviye alanlarından kaçınmaz; Aşama 3'te yapı yeri seçilirken kalıntı noktalarından ve kül/tezek yığınlarından uzak durulur.
  - [x] 1.6.9 İşaret koyma ✅ (isaret-1, 19.12.2026'da telefonda onaylandı) (`isaret.js`; `ana.js`, `minharita.js`, `pusula.js`, `index.html` küçük bağlantılar): oyuncu kazık ya da taş yığını dikip yerini hatırlayabilir
    - **Kazık:** elle yontulmuş, hafif eğri/eğik, çatlaklı yıpranmış ahşap (Canvas dokusu + kabartma), üstü yamuk kesik; dibinde bölge renginde sıkıştırılmış toprak ve dayanmış küçük taşlar. **Taş yığını:** 5-6 yassı taş; her taşın üstü/altı düz, bir sonraki taş öncekinin düz yüzüne gerçekten oturur, yukarı küçülür, hafif kayık; dibi zeminin en alçak noktasına göre gömülür (eğimde altı boş kalmaz); tabanda dayanmış küçük taşlar. Her işaretin kayıtlı tohumu var: şekil her açılışta aynı. Gerçek 3B, PBR, gölge; fizik yok (sabit), yürürken içinden geçilmez.
    - **Kullanım:** sağ altta "Kazık" ve "Yığın" düğmeleri oyuncunun 1,7 m önüne diker; 3,2 m içinde işaret varsa "Sök" düğmesi çıkar (en yakını söker). Masaüstü: F kazık, G yığın, X sök. En çok 10 işaret; iki işaret arası en az 1,1 m; küçük bildirim yazısı çıkar.
    - **Kalıcılık:** tarayıcıda saklanır (`localStorage`, anahtar `bozkirObasi.isaretler.v1`, tur/x/z/tohum); oyun kapatılıp açılınca aynı yerde durur. Özel pencerede yalnız o oturum.
    - **Görünürlük:** mini haritada (küçük ve tam ekran; kazık baklava, yığın üçgen, sıcak sarı) ve pusula şeridinde (şeritte simge, altında uzaklık "m"; pusula yüksekliği 34 -> 40). `miniHaritaOlustur({ isaretler })` ve `pusulaOlustur({ isaretler })`, ikisi de `isaret.liste`'yi okur. Çim, bitki ve döküntü işaretin altından kalkar (`isaret.daireler`).
- [x] 1.7 Görsellik ✅ (1.7.1–1.7.5 onaylandı)
  - Mevcut durum: ACES ton eşleme, PCF yumuşak gölge (2048, 80 m pencere), düz renkli sis (60-300 m), yarım küre dolgu ışığı. Gölge, sis ve renk ayarı var; yumuşak ışıma, ortam gölgesi ve renk düzeltme yok.
  - [x] 1.7.1 Sis ve hava derinliği ✅ (sis-1 onaylanmadı; gerçekçilik turu sis-2 19.12.2026'da telefonda onaylandı) (`sis.js`; `gokyuzu.js`, `ana.js`, `index.html` küçük bağlantılar): sis rengi gökyüzüyle (güneşe doğru sıcak, karşıya soğuk) uyumlu; uzak arazi ve bitki daha toz-mavi, ufukta yumuşak geçiş
    - **Ne değişti:** three.js'in düz doğrusal sisi (60-300 m) yerine üç katman: (1) uzaklığa göre ince üstel pus (100 m'de ~%13, 300 m'de ~%34); (2) dünya kenarını gizleyen yumuşak kapanış (80 m'de başlar, 310 m'de tam); (3) yükseklik: çukur ve vadide pus yoğun, tepede seyrek. Sis mesafesi artık görüş yönüne göre dönmez (düz derinlik yerine gerçek uzaklık).
    - **Renk:** güneşe doğru bakınca sis sıcak, ters yöne soğuk-mavimsi (hava mavisi); gece bu fark söner. Gökyüzü ufuk bandı AYNI çarpanı kullanır, uzak arazi ile gök arasında dikiş kalmaz. Sis rengi, gökyüzü ufkunun ekranda görünen (ACES ton eşlemeli) rengidir; eskiden sis düz ufuk rengiydi, bu yüzden ufukta hafif renk farkı olabiliyordu.
    - **2. tur (sis-2, gerçekçilik):** (1) Hava perspektifi: düz renk karışımı yerine kanal kanal geçirgenlik; uzaktaki nesnenin kendi rengi mavi kanalda daha çok söner, yerine mavimsi pus eklenir (uzak yeşillik ve toprak kendiliğinden toz-mavi). (2) Güneşe doğru ileri saçılma parlaması (Henyey-Greenstein, yükseklik dahil gerçek 3B yön): güneşe bakınca pus sıcak ışıldar; gökyüzü ufuk bandı aynı parlamayı ekler (dikiş yok). (3) Sabah sisi: gün doğumundan ~8:20'ye kadar, yere yapışık (e-katlanma ~8 m), yamalı (gürültü ile 0,45–1,55 kat), alçak yerlerde yoğun; güneş yükselince erir; ince gri-beyaza çalar. Gün batımında ve gece yok.
    - **Ayarlar:** `sis.js` başındaki `SIS_AYAR` (sis-2: `gecirgenlik`, `parlamaGucu`, `parlamaYonlulugu`, `sabahSisi`) (pus yoğunluğu, yükseklik katsayısı, kenar başı/sonu). Telefonda denerken buradan oynanır.
    - **Dikkat (sıra dışı kullanım):** `sahne.fog` artık THREE.Fog (doğrusal) kalmalıdır; `near` = güneş yönünün x'i, `far` = z'si olarak shader'a güneş yönünü taşır (`gokyuzu.js` her karede yazar). `FogExp2` kullanılmaz. `sisKur()` ilk çizimden önce çağrılmalıdır (`ana.js`). Sabah sisi güneşin x ve y'sinden türetilir (x > 0 ve alçak = sabah), ek bir kanal gerekmez.
  - [x] 1.7.2 Gölge kalitesi ✅ (golge-1, 19.12.2026'da telefonda onaylandı) (`golge.js`; `ana.js`, `index.html` küçük bağlantılar): pencere kenarında yumuşak solma, bakılan yöne uzanan pencere, güneşe göre derinlik payı; mobilde ucuz kalır
    - **Ne değişti:** (1) Gölge penceresinin kenarında (±40 m) gölge artık düz çizgiyle kesilmez, son %22'lik kuşakta yumuşakça söner (`shadowmap_pars_fragment` yamalanır, gölge alan her malzemeye otomatik uygulanır). (2) Pencere oyuncunun ~16 m önüne kayar (bakılan yönde gölge daha uzağa uzanır); kayma yumuşak izlenir, pencere hep doku pikseli adımlarıyla kaydığı için gölge titremez ve yüzmez (eski piksel hizalama korundu, `golge.js`'e taşındı). (3) Derinlik payı güneş yüksekliğine göre: öğlen ~4 cm (temas noktalarında ışık sızması azalır: kazık dibi, taş altı, ayak izi), güneş alçakken ~12 cm (eski sabit değer; yüzey çizgisi/akne çıkmasın diye).
    - **Bilerek yapılmayanlar:** Yakında keskin uzakta yumuşak gölge yapılmadı: dokunun piksel boyu pencere boyunca sabit (~4 cm), yumuşaklık yapay olurdu; gerçek yumuşaklık (temas keskinliği) PCSS ile mümkün ama mobilde pahalı, gerekirse sonra. İkinci (uzak) gölge katmanı yok: arazi alçak (1,6–8,2 m), uzak gölge Aşama 3'te dağlar yapılınca ele alınır.
    - **Ayarlar:** `golge.js` başındaki `GOLGE_AYAR` (`solmaBasi`, `oneKayma`, `kaymaHizi`, `payTaban`, `payEk`).
    - **Sınanacaklar:** gün saati düğmesiyle sabah/öğlen/akşam; gölge kenarında (40 m) solma doğal mı, dönerken gölge zıplıyor mu, alçak güneşte yüzeyde çizgi/benek (akne), öğlen taş/kazık dibinde ışık sızıyor mu, FPS.
  - [x] 1.7.3 Renk ve ton ✅ (renk-1, 19.12.2026'da telefonda onaylandı) (`renk.js`; `ana.js`, `index.html` küçük bağlantılar): ton eşleme/pozlama ayarı, gün batımı-doğumunda sıcak, öğlen doğal renk; hafif vinyet ve çok ince film tanesi
    - **Ne değişti:** (1) Renk düzeltme: ACES ton eşlemeden hemen sonra tüm malzemelere (arazi, çim, taş, gökyüzü) uygulanır (`tonemapping_fragment` yamalanır, `sis.js`/`golge.js` ile aynı yöntem): gölgede çok az soğuk, ışıkta çok az sıcak (kuru bozkır, toz ve deri tonu), doygunluk x1,05, yumuşak S eğrisi (algısal uzayda, gölgeler çökmesin). (2) Pozlama gün saatine göre: öğlen 0,97 (beyaz patlamasın), doğuş/batış 1,08 (güneş yüksekliğinden türetilir), gece 1,0; geçişler yumuşak (anlık sıçrama yok). (3) Vinyet: kenarlarda hafif kararma, öğlen az (0,16), alacakaranlık 0,28, gece 0,32; doğuş/batışta renk sıcak kahve, gece soğuk koyu mavi. (4) Film tanesi: 128 px, kodla üretilen sıfır ortalamalı beyaz/siyah benek (kararma/solma yapmaz), %3,5 görünürlük, saniyede 10 kez yer değiştirir, `prefers-reduced-motion` açıksa durur. Vinyet ve tane iki ince HTML katmanıdır, arayüzün altında (z-index 1), dokunmayı engellemez; ekstra render geçişi yok.
    - **Sınama (A/B):** adrese `?renk=kapali` eklenince 1-4 tamamen kapalıdır (eski görünüm); aynı yerde iki adresi yan yana denemek için. Bu geliştirme ortamında WebGL çalıştı (yazılım çizici): shader derleniyor, oyun açılıyor, sekiz gün saatinde açık/kapalı görüntüler karşılaştırıldı (telefon FPS'i ölçülemedi).
    - **Ayarlar:** `renk.js` başındaki `RENK_AYAR` (`doygunluk`, `golgeTonu`, `isikTonu`, `kontrast`, `pozlama`, `vinyet`, `tane`). Tane çok görünürse `tane.guc` düşür, 0 yapınca katman hiç kurulmaz.
    - **Sınanacaklar:** sabah, öğlen, akşam ve gece renkler doğal mı (özellikle gün batımında toprak ve gök), öğlen beyaz patlama var mı, gölgeler çökmüş mü, tane telefonda fazla mı (yüksek DPI ekranda daha ince görünür), vinyet köşelerde rahatsız ediyor mu, FPS düştü mü (`?renk=kapali` ile karşılaştır), arayüz düğmeleri/pusula/mini harita etkilenmiyor mu.
    - **Dikkat:** `renkKur()` ilk çizimden ÖNCE çağrılmalıdır (`ana.js`). Sonraki bir aşama toneMapping'i değiştirirse `RENK_ISLEVI` içindeki doygunluk/ton değerleri yeniden gözden geçirilir. Sis rengi ekranda görünen renktir (`sis.js`) ve renk düzeltmeden SONRA uygulanır, bu yüzden uzak sis/ufuk dikişi renk düzeltmeden etkilenmez.
  - [x] 1.7.4 Ortam gölgesi (SSAO benzeri) ✅ (ao-1, 19.12.2026'da onaylandı) (`ao.js`; `ana.js`, `index.html` küçük bağlantılar): yalnız masaüstü ve güçlü telefonlarda, kapatılabilir
    - **Ne yapar:** Taşın dibi, kazık dibi, kazılan çukur, tesviye şevi, kül/tezek yığını dibi gibi köşe ve çatlaklarda yumuşak temas gölgesi (ortam ışığının az ulaştığı yerler hafifçe kararır).
    - **Nasıl (mevcut zincire dokunmaz):** (1) Ana çizim eskisi gibi ekrana yapılır (ton eşleme, sis, renk düzeltme aynen). (2) Sonra sahne, yarım çözünürlüklü hedefe yalnız derinlik olarak ikinci kez çizilir; gölge haritası yenilenmez (`shadowMap.autoUpdate` o sırada kapalı). Çim, bitki, böcek, rüzgâr tozu, ayak izi, gökyüzü ve her saydam/özel gölgelendiricili şey çizilmez. Arazinin çukur deliği (`tas.js`) derinlik malzemesine de uygulanır, yoksa kazılan çukurun üstünü arazi kapatırdı. (3) Derinlikten görünür-uzay konumu ve yüzey eğimi (ekran türevleri) çıkarılır; piksel başına 10 örnek, yarıçap 0,9 m, eğim eşiği 0,14 (düz zeminde sahte karartma yok); ardından derinliğe duyarlı 4x4 yumuşatma. (4) Sonuç ekrana ÇARPMA karışımıyla bindirilir; 35-85 m arasında söner.
    - **Açma/kapama:** Sol üstte "AO açık/kapalı" düğmesi ya da **O** tuşu. Varsayılan: masaüstünde AÇIK, dokunmatik cihazda KAPALI (`pointer: coarse`). Seçim tarayıcıda saklanır (`localStorage`, `bozkirObasi.ao.v1`). Adrese `?ao=ac` ya da `?ao=kapali` eklenirse o oturumda her şeyi geçersiz kılar (saklanmaz).
    - **Maliyet:** Kapalıyken sıfır iş yapar (kaynaklar ilk açılışta kurulur). Açıkken sahne ikinci kez (yalnız derinlik) çizilir + yarım çözünürlüklü üç tam ekran geçişi. Telefon FPS'i ölçülemedi; ağırsa `AO_AYAR.olcek` 0,35'e, `ornek` 8'e indirilir.
    - **Ayarlar:** `ao.js` başındaki `AO_AYAR` (`yaricap`, `guc`, `esik`, `solmaBasi`, `solmaSonu`, `olcek`, `ornek`).
    - **Sınama (bu ortamda gerçek WebGL, yazılım çizici):** shader derleniyor, konsolda hata yok; taş yığını aralarında ve diplerinde, kazık dibinde yumuşak temas gölgesi çıktı; kazılan çukurun üstü kapanmadı; ufukta ve gökyüzü kenarında hâle yok; düğme ve O tuşu çalışıyor.
    - **Sınanacaklar (telefon/masaüstü):** taş, kazık, çukur ve kül yığını diplerinde gölge doğal mı (fazla koyu/lekeli mi); yürürken ve dönerken titreme ya da benek var mı; nesne kenarında koyu/açık hâle var mı; FPS (`?ao=kapali` ile karşılaştır); düğme dokunmada rahat mı, sol üstte başka bir şeyle çakışıyor mu.
    - **Dikkat:** Derinlik geçişinde çizilmeyen şeyler (çim, bitki...) AO'ya katılmaz ve AO'dan etkilenir (çarpma tüm görüntüye uygulanır). Aşama 3'te yeni özel gölgelendiricili/delikli bir yüzey eklenirse (ör. çukur deliği gibi `discard` yapan) derinlik malzemesine de aynısı eklenmelidir (`ao.js` içindeki `arazDerinlikMalzemesi` örneği).
  - [x] 1.7.5 Işıma / bloom (güneş ve ay) ✅ (bloom-1, 19.12.2026'da onaylandı) (`bloom.js`; `ana.js`, `index.html` küçük bağlantılar): kapatılabilir
    - **Bölme kararı:** Ateş ve gece ışıkları henüz yok (1.9), bu yüzden onların ışıması 1.9'a taşındı. 1.7.5 yalnız altyapıyı ve güneş/ay ışımasını yapar; 1.9'daki ateş/meşale/ocak ışığı aynı eşiği kendiliğinden yakalar, gerekirse eşik orada ayarlanır.
    - **Ne yapar:** Ekranda eşiğin üstündeki çok parlak yerlerin (güneş ve ay diski, hemen çevresindeki parlak hâle) çevresine yumuşak, ince bir ışıma ekler. Ufuk pusu, gökyüzü, zemin ışımaz.
    - **Nasıl (mevcut zincire dokunmaz, ao.js ile aynı kalıp):** (1) Ana çizim ve AO eskisi gibi ekrana yapılır. (2) Ekran görüntüsü `copyFramebufferToTexture` ile bir dokuya kopyalanır; sahne ikinci kez çizilmez. (3) Parlak geçiş: yalnız eşiğin üstü kalır, rengi korunur, yarım çözünürlükte (dokunmatikte 0,33). (4) Dört kademe çift Kawase bulanıklığı: aşağı örnekle, sonra aynı yoldan yukarı topla (kademe ağırlığı 0,6). (5) Sonuç ekrana TOPLAMA karışımıyla bindirilir. Yarım duyarlıklı hedef varsa onu kullanır (bantlanma olmaz), yoksa 8 bit.
    - **Açma/kapama:** Sol üstte AO düğmesinin altında "Işıma açık/kapalı" düğmesi ya da **B** tuşu. Varsayılan: her yerde AÇIK (dokunmatikte daha düşük çözünürlük). Seçim tarayıcıda saklanır (`localStorage`, `bozkirObasi.bloom.v1`). Adrese `?bloom=ac` ya da `?bloom=kapali` eklenirse o oturumda her şeyi geçersiz kılar (saklanmaz).
    - **Ayarlar:** `bloom.js` başındaki `BLOOM_AYAR` (`esik`, `diz`, `guc`, `kademeAgirligi`, `kademe`, `olcek`, `dokunmatikOlcek`). Gün batımında ölçülen ekran parlaklıkları: güneş diski ~1,0; diskin 25 px yanı ~0,87; ufuk pusu 0,80-0,89; gökyüzü tepesi ~0,61; zemin ~0,35. İlk deneme eşik 0,8 idi: ufuk pusu da ışıdı ve ufuk beyazladı, bu yüzden eşik 0,93'e çıkarıldı.
    - **Sınama (bu ortamda gerçek WebGL, yazılım çizici):** gün batımında güneşe bakınca disk çevresinde yumuşak ışıma çıktı, ufuk ve gökyüzü değişmedi; konsolda hata yok. Telefon FPS'i ÖLÇÜLEMEDİ.
    - **Sınanacaklar (telefon/masaüstü):** güneşe bakınca ışıma doğal mı (fazla büyük/beyaz mı); öğlen ve gün doğumunda güneşe bakınca pus ışıyor mu (eşik bu saatlerde denenmedi); gece ay ışıması; yürürken titreme/benek; FPS (`?bloom=kapali` ile karşılaştır; ağırsa `kademe` 3'e, `dokunmatikOlcek` 0,25'e indirilir); "Işıma" düğmesi AO düğmesiyle ve sağ üstteki saat düğmesiyle çakışıyor mu.
    - **Dikkat:** Işıma ekran görüntüsünden (ton eşleme, vinyet ve renk düzeltme SONRASI) hesaplandığı için yalnız ekranda zaten parlak görünen şeyleri yakalar; HDR yoktur. Yeni çok parlak bir yüzey eklenirse (beyaz kar, parlak kemik) eşiğe takılıp ışıyabilir.
  - Not: 1.7.4 ve 1.7.5 FPS'i düşürebilir; telefonda ölçülüp gerekirse yalnız "yüksek kalite" seçeneğinde açılır.
- [ ] 1.8 Hava durumu (1.3'te "henüz yapılmadı" diye bırakılan iş): alt başlıklara bölündü, sırayla ve tek tek yapılır
  - [x] 1.8.1 Bulutlu gökyüzü ve ışık ✅ (hava-1, 19.12.2026'da "sıradaki" denilerek onaylandı) (`hava.js`, `gokyuzu.js`; `ana.js`, `index.html` küçük bağlantılar)
    - **Ne yapar:** Tek bir sayı vardır: bulutluluk (0 bulutsuz, 1 tam kapalı). Durumlar: Açık (0,16), Parçalı bulutlu (0,45), Bulutlu (0,75), Kapalı (1,0). Bulutluluk arttıkça: (1) gökyüzünde gerçek bulut katmanı belirir (güneşten ışık alan, kendi gölgesi olan, rüzgârla kayan, ufukta küçülüp sise karışan bulutlar; güneş ve yıldızlar bulutun arkasında kalır, kapalı havada güneş diski görünmez); (2) gök griye ve biraz koyuya döner, sis/ufuk rengi de buna uyar (uzak arazi aynı gri ufka karışır); (3) doğrudan güneş en çok %78 azalır, gökyüzü ışığı %22 artar; bu azalma `gokyuzu.isikGucu()` üzerinden çim parıltısı, toz, kül gibi güneşe bağlı şeylere de yansır.
    - **Çalışma:** Varsayılan OTOMATİK: hava 90-240 sn'de bir komşu duruma geçer, geçiş ~35 sn sürer, sıçrama yok. Sol üstte (AO ve Işıma düğmelerinin altında) "Hava" düğmesi ya da **H** tuşu: Otomatik -> Açık -> Parçalı -> Bulutlu -> Kapalı. Elle seçilen durum sabit kalır; seçim saklanmaz. Adrese `?hava=acik|parcali|bulutlu|kapali` eklenirse o durumda sabit açılır, `?hava=otomatik` otomatik.
    - **Ayarlar:** `hava.js` başındaki `HAVA_DURUMLARI` ve `HAVA_AYAR` (`gecisSuresi`, `otomatikEnAz/EnCok`, `baslangic`); bulut yoğunluğu, ölçeği, rüzgâr hızı ve renkleri `gokyuzu.js` içindeki bulut bölümünde (shader ve `guncelle`).
    - **Sınama (bu ortamda gerçek WebGL, yazılım çizici, gün batımı):** Parçalı bulutlu: dağınık, güneşten ışık alan bulutlar, güneş disk arada görünüyor. Kapalı: gökyüzü bulutla örtülü, güneş diski yok, zemin koyuldu; konsolda hata yok. Telefon FPS'i ÖLÇÜLEMEDİ (bulut gölgelendiricisi gökyüzü küresinde piksel başına 8 gürültü örneği; gerekirse `bFbm` 3 katmana indirilir). Kapalı havada ilk denemeden sonra bulut kontrastı biraz artırıldı (görsel olarak yeniden denenmedi).
    - **Sınanacaklar (telefon):** bulutlar gerçekçi mi (fazla büyük/küçük/hızlı mı); öğlen, gün doğumu, gün batımı ve gecede renkleri; kapalı havada güneş yönünde hâlâ parlak bir pus var mı (aşağıdaki sınır); geçişler sıçrıyor mu; FPS; "Hava" düğmesi sol üstte başka şeyle çakışıyor mu.
    - **Bilinen sınırlar (sonraki alt başlıklara bırakıldı):** (1) Sis yoğunluğu ve pus parlaması havadan etkilenmiyordu; 1.8.2'de çözüldü. (2) Gölgeler kapalı havada da keskin kalıyor (yalnız şiddetleri azalıyor; güneş %78'e kadar kısıldığı için zaten silik). (3) Ses yok.
  - [ ] 1.8.2 Sis ve pus havası ← **sıradaki, yazıldı (hava-2), onay bekliyor** (`hava.js`, `sis.js`, `gokyuzu.js`; `index.html` küçük bağlantı)
    - **Ne yapar:** (1) Yeni durum: **Sisli** (bulut 0,9, pus 1,0). Her duruma bir pus seviyesi eklendi: Açık 0, Parçalı 0,03, Bulutlu 0,09, Kapalı 0,16, Sisli 1,0; seviye bulutluluk gibi yumuşakça değişir. (2) Pus yoğunluğu çarpanı = 1 + 22 x seviye^1,5: Kapalı ~2,3 kat (uzak arazi daha pusludur), Sisli 23 kat (uzak nesneler 60-100 m'de kaybolur, yakınlar görünür). (3) Kapalı/sisli havada güneşe doğru pus parlaması söner (seviye 0,25'te %15'i kalır); gökyüzü ufuk bandındaki parlama da aynı çarpanla söner. (4) Yoğun sisli günde gökyüzü alçak açılarda sis rengine karışır, arazi ile gök arasında dikiş kalmaz.
    - **Teknik (önemli):** three.js'in yerleşik malzemelerine sis için ortak bir değişken göndermenin yolu olmadığı için pus seviyesi `fog.near` içine paketlenir: `near = güneşX + 4 x kademe` (kademe 0-63 tam sayı). `sis.js` shader'ında `kademe = floor((near + 1) / 4)`, `güneşX = near - 4 x kademe - 1` olarak çözülür. JS tarafı: `sisYonKodla(gunesX, seviye)` (`sis.js`); gökyüzü shader'ı seviyeyi `uSisHava` ile ayrıca alır. `fog.near`'ı doğrudan okuyan/yazan başka kod yazılmamalıdır. Pus seviyesi 1,6% adımlıdır; geçişte fark edilmez.
    - **Ayarlar:** `sis.js` başında `SIS_AYAR` (`havaPusCarpani`, `havaPusUssu`, `havaParlamaSonu`); `hava.js`'te `HAVA_DURUMLARI` içindeki `sis` değerleri. Sabah sisi (1.7.1) ayrıdır ve havadan bağımsız çalışır.
    - **Sınama (bu ortamda gerçek WebGL, yazılım çizici, gündüz):** İlk denemede shader derlenmedi (pus seviyesi kullanılmadan önce tanımlanmamıştı), düzeltildi. Sisli: ufuk eriyor, uzak çalılar ve tepeler siliniyor, gök gri-beyaz ve ufukla dikişsiz; yakın nesneler net. Konsolda hata yok. Kapalı/bulutlu havada pus oranı ve gün batımı görüntüde denenmedi. Telefon FPS'i ölçülemedi (pus çarpanı yalnız birkaç çarpma/üs ekler; ek maliyet küçük).
    - **Sınanacaklar (telefon):** Sisli günde görüş mesafesi doğru mu (çok mu yoğun, çok mu seyrek); kapalı/bulutlu günde pus fazla mı; sisli havada gün batımı/gece; güneş yönünde parlama gerçekten söndü mü; geçişte sıçrama ya da titreme var mı; sabah sisiyle birlikte (sabahın erken saatlerinde sisli) aşırı koyulaşıyor mu.
    - **Bilinen sınır:** Sis hâlâ yer seviyesinde yoğun, yükseldikçe seyrek (e-katlanma ~83 m); sisli gün için daha alçak/yüksek bir sis katmanı ayrıca denenmedi. Gölgeler için ayrı iş yapılmadı (güneş kısıldığı için zaten silikler).
  - [ ] 1.8.3 Yağmur: damlalar, ıslak toprak ve çamur (zemin rengi/parlaklığı, yürüme hızı, ayak izi, kazma katmanları), su birikintilerinin başlangıcı (1.10 ile birlikte düşünülür)
  - [ ] 1.8.4 Kar: kar örtüsü, ayak izi, kazma, yürüme hızı
  - [ ] 1.8.5 Fırtına: rüzgâr artışı (`ruzgar.js`), şimşek, gök gürültüsü (ses dosyaları gelince)
- [ ] 1.9 Gece ve ışık: ocak ışığı, meşale, aya göre gece görüşü; ateş ve meşale ışıması (bloom) da burada bağlanır (1.7.5'ten taşındı)
- [ ] 1.10 Zemin dolgusu: su birikintileri, çatlak toprak, kurumuş dere yatağı izleri

### 3. aşamaya taşınanlar (başlıkları Aşama 3'e geçilince ayrıca derinleştirilir)

- Yurt / otağ
- Ağıllar
- At bağlama yerleri
- Balbal sırası
- Kurgan
- Kutsal ağaç
- Tuğ direği
- Demirci ocağı
- Deri / kürk işlik alanı
- Terk edilmiş oba
- Pınar ve su kaynağı

**Liste dışı:** toprak kazma özelliği eklendi (17.12.2026). Taş işi beklemede, başka sohbette yapılacak.

### Yön ve renk kuralı (HER AŞAMA İÇİN GEÇERLİ)

- Eski Türk dünya düzeninde yönler renkle anılır: **kuzey kara, güney kızıl (al), doğu gök (mavi/yeşil), batı ak, merkez sarı (altun)**. Yön gösteren her şey (pusula, mini harita, yer adları, ileride oba düzeni) bu renkleri kullanır; K/D/G/B harfleri kullanılmaz. Ara yönler iki rengin adıyla söylenir: kuzeydoğu Kara Gök, güneydoğu Kızıl Gök, güneybatı Kızıl Ak, kuzeybatı Kara Ak.

## 4) Çalışma kuralları

1. Yeni sohbette önce yalnız bu dosya okunur, sonra yalnız o an üzerinde çalışılan tek dosya.
2. Her seferinde tek özellik; önceki çalışan işler bozulmaz.
3. Bir modülün dışa açtığı fonksiyon/değişken adı (`export` edilenler), onu çağıran başka dosyalar olduğu sürece değiştirilmez.
4. Mobil FPS için segment/poligon sayısı bilinçli tutulur (bkz. `harita.js` içindeki not).
5. Yeni bir THREE sınıfı/özelliği kullanılmadan önce bu three.js sürümünde gerçekten var olduğu doğrulanır.
6. Çıktı: gereksiz açıklamayla yer kaplamadan, yalnızca değişen/eklenen dosyaların eksiksiz hali verilir; bu dosya (HARITA.md) değiştiyse o da ayrı dosya olarak verilir.
7. Dosyalar GitHub'a yüklenmeden önce tarayıcıda/telefonda denenmesi gerektiği her seferinde açıkça belirtilir (bu geliştirme ortamında gerçek bir tarayıcı/WebGL çalıştırılamıyor, sadece JS söz dizimi doğrulanabiliyor).

## 5) Dosya haritası (şu an)

- `index.html` — giriş noktası, three.js importmap'i.
- `ana.js` — sahne/kamera/ışık/render döngüsü kurulumu. Yeni aşama eklendikçe burada sadece bir `import` + `sahne.add(...)` satırı büyür.
- `gokyuzu.js` — gökyüzü, güneş/ay, yıldızlar, gün döngüsü. (1.7.1) Sis rengini ufkun ekranda görünen rengine eşler (`ufukGoruntuRengi`), güneş yönünü `sahne.fog.near/far` ile sis shader'ına verir, ufuk bandında `sisCarpani` ile sıcak/soğuk tonu uygular.
- `golge.js` — (1.7.2) gölge penceresi: `golgeKur()` (three.js gölge shader'ına kenar solması yaması; ilk çizimden önce), `golgeOlustur({ gunes, gunesYonu, gunesUzakligi })` -> `{ guncelle(kamera, gecen) }` (pencereyi piksel adımlarıyla taşır, bakış yönüne kaydırır, derinlik payını günceller; `ana.js` döngüsünde `gokyuzu.guncelle`'den SONRA çağrılır), `GOLGE_AYAR`. Gölge kamerası ve harita boyu `ana.js`'te kurulur, bu dosya oradan okur.
- `hava.js` — (1.8.1-1.8.2) hava durumu: `havaOlustur()` -> `{ guncelle(gecen), bulut(), sis(), durumAdi() }` (bulutluluk 0-1, otomatik/elle durumlar, sol üstte "Hava" düğmesi / H tuşu; `gokyuzu.js` ve `gokyuzuOlustur({ hava })` okur; `hava.guncelle` `gokyuzu.guncelle`'den ÖNCE çağrılır); `HAVA_DURUMLARI`, `HAVA_AYAR`
- `bloom.js` — (1.7.5) ışıma: `bloomOlustur({ olusturucu })` -> `{ ciz(), acikMi(), ayarla(bool) }` (`ciz` ana çizimden ve `ao.ciz()`'den SONRA her karede çağrılır; ekran görüntüsünü kopyalar, parlak yerlerden bulanık ışıma çıkarıp ekrana ekler); sol üstte "Işıma" düğmesi / B tuşu; `BLOOM_AYAR`
- `ao.js` — (1.7.4) ortam gölgesi: `aoOlustur({ olusturucu, sahne, kamera, arazi, gizle })` -> `{ ciz(), acikMi(), ayarla(bool) }` (`ciz` ana çizimden SONRA her karede çağrılır; derinlik geçişi + kapalılık + yumuşatma + çarpma bindirme), `AO_AYAR`. Sol üstte "AO" düğmesi, O tuşu, `?ao=ac|kapali`. Shader içine ASCII dışı karakter yazılmaz, yorumlar bile ASCII olmalıdır.
- `renk.js` — (1.7.3) renk ve ton: `renkKur()` (three.js `tonemapping_fragment` ve `tonemapping_pars_fragment` shader parçalarına renk düzeltme ekler; ilk çizimden önce), `renkOlustur({ olusturucu, gunesYonu, isikGucu })` -> `{ guncelle(gecen) }` (gün saatine göre `toneMappingExposure`, vinyet ve film tanesi katmanları; `ana.js` döngüsünde `gokyuzu.guncelle`'den SONRA çağrılır), `RENK_AYAR`, `RENK_ACIK` (`?renk=kapali` ile kapanır). Shader içine ASCII dışı karakter yazılmaz.
- `sis.js` — (1.7.1) sis ve hava derinliği: `sisKur()` three.js'in `fog_*` shader parçalarını değiştirir (sis kullanan tüm malzemeler otomatik etkilenir); `SIS_AYAR`, `SIS_ISLEVI` (GLSL `sisCarpani`, gökyüzü de kullanır), `ufukGoruntuRengi(ufuk, hedef)` dışa açık. Shader içine ASCII dışı karakter (Türkçe harf) yazılmaz, yorumlar bile ASCII olmalıdır.
- `yuzey.js` — zemin türüne göre yürüme hızı çarpanı + üretilmiş ayak sesi; `kontrol.js` ona iki kanca ile bağlanır (`hizCarpani`, `adimOlunca`).
- `dokuntu.js` — zemin döküntüleri; sert nesneler iç içe girmez, kuru dallar basınca kırılır.
- `kazma.js` — toprak kazma + bölgeye göre katmanlı toprak; `kazildiginda(x, z)` kancasıyla `buluntu.js`'e bağlanır.
- `buluntu.js` — gömülü buluntular (konumları dünya konumundan türetilir, her açılışta aynı).
- `bolgeler.js` — adlı bölgeler (~300 m'lik Voronoi bölgeleri, Göktürk temalı adlar); girilen bölgenin adı ekranda kısa süre görünür. `bolgeBul(x, z)` dışa açık (pusula/mini harita için).
- `pusula.js` — ekranın üst ortasında ince yatay pusula çizgisi; renkten oluşan ince şerit (ana yönde saf renk, arada geçiş), ana yönler Kara/Gök/Kızıl/Ak, ara yönler Kara Gök/Kızıl Gök/Kızıl Ak/Kara Ak adıyla; kuzey = -z, doğu = +x. `YON_RENKLERI`, `ARA_YONLER`, `renkAl(derece)` dışa açık.
- `minharita.js` — sağ üstte düğme + küçük harita + tam ekran harita (M tuşu); yukarısı kuzey (kara), yön renkli halka, bölge adları, oyuncu oku.
- `yerler.js` — görünmez dünya planı: oba (0,0), obanın suyu (200–450 m) ve iki otlağı, hücre başına (600 m) en alçak noktada pınar/göl ve düz yerde otlak. `OBA`, `yerleriBul`, `yerBul(x,z)`, `enYakinYer(tur,x,z)` dışa açık. Ekranda bir şey çizmez; `ana.js` henüz kullanmıyor, sonraki aşamalar okur.
- `patika.js` — görünmez patika ağı: `yerler.js`'ten okuduğu gerçek yerlere (oba hariç, ~900 m içinde) obadan birer kıvrımlı patika çizer, uçlarda düz girer/çıkar. `yolAgirligi(x,z)`, `yolDaireleri(x0,z0,boy)` dışa açık; bunları `harita.js` kendi (eski, sabit) ana yollarıyla birleştirip aynı adla dışa aktarır, böylece başka hiçbir dosya değişmeden yeni ağı görür. Döngüsel yüklemeden kaçınmak için `harita.js`'teki `yukseklik()` zemin çökmesinde yalnız eski sabit yolları (`anaYolAgirligi`) kullanır, bu dosyaya başvurmaz.
- `tesviye.js` — görünmez yapı zemini planı (1.6.8): `tesviyeEkle(tanim)`, `tesviyeler()`, `tesviyeYukseklik(x,z,dogal,ornekle)`, `tesviyeAgirligi(x,z)`, `tesviyeIcinde(x,z,pay)`, `tesviyeDaireleri(x0,z0,boy)` (çim için ince daireler), `tesviyeKabaDaireleri()` / `tesviyeYakinDaireleri(x,z,menzil)` (alan başına tek büyük daire: bitki ve döküntü için), `tesviyeDenemesiKur(yukseklikFn)`. THREE ve başka dosya içe aktarmaz (döngü yok). `harita.js` içinde `yukseklik()` artık doğal yüksekliği (`dogalYukseklik`, dışa açık değil) tesviyeden geçirir; alan yoksa değer birebir eskisiyle aynıdır. `bolgeRengi` taban rengini (`RENK_TESVIYE`) karıştırır, `yolDaireleri` çimsiz daireleri ekler.
- `tesviyedoku.js` — (1.6.8 2. tur) oyuncu çevresinde 80 m'lik, 10 cm/piksel maske dokusu (R sıkışma, G alt toprak, B kabartma, A gevşek toprak; `tesviye.js` `tesviyeDetay`'dan) ve arazi malzemesine eklenen ekran kartı kodu. `tesviyeDokusuOlustur()` -> `{ baglan(arazi), guncelle(konum) }`. Ana döngüde `guncelle` çağrılır; pencere 16 m'lik adımlarla kayar.
- `isaret.js` — (1.6.9) oyuncunun dikebildiği kazık ve taş yığını: `isaretOlustur({ degisince })` -> `{ mesh, daireler, liste(), guncelle(kamera) }`. Düğmeler, tuşlar (F/G/X), bildirim ve kayıt (`localStorage`) bu dosyadadır. `zemin()` (yasamortak.js) ile çizilen arazi yüzeyine oturur.
- `yasam.js` — görünmez yaşam izi planı: `yasamAgirligi(x,z)` (çiğnenmişlik 0-1; `harita.js` `bolgeRengi`'ne karışır), `yasamDaireleri(x0,z0,boy)` (çimsiz yamalar + yığın altları; `harita.js` `yolDaireleri` içinden `cim.js`'e gider), `yasamYerleri()` (kül/tezek yığını yerleşimi, her açılışta aynı). THREE kullanmaz. `harita.js` ile karşılıklı içe aktarır: harita fonksiyonları yalnız gövdede kullanılır.
- `yasamortak.js` — kül/tezek için ortak: `zemin(x,z)` (çizilen arazi yüksekliği), `ruzgarDurumu(x,z,t,hedef)` (ruzgar.js `hamle`/`YON` ile aynı rüzgâr), `tozBulutuOlustur(kapasite)` (yumuşak toz/kül bulutu, rüzgârla sürüklenir), `parcaHavuzu({...})` (tek InstancedMesh üzerinde basit fizikli parçalar: durum 0 boş/1 yığında/2 uçuyor/3 yerde; ortamdan `sekme`, `yatayKorunum`, `duruHizi` ayarlanabilir), `kesekGeometrisi`, `tilGurultu`.
- `kul.js` — kül yığınları: dokulu tümsek (morph ile aşınır) + kül kırıntıları + kömür parçaları + yanık dallar. ADIM tabanlı: her adımda (yürüme 0,8 m, koşma 1,2 m) ayak altından kül bulutu, ayak dibindeki kırıntı/kömür sıçraması, yığın aşınması; bulaşma sayacı (yığından sonra ~5 adım toz + kül ayak izi, `izGeometrisi` ayakizi.js'ten). `hamle > 0.8` güçlü rüzgârda kırıntılar kalkıp savrulur, yığından 9 m'den uzağa düşen kaybolur. `kulSistemiOlustur({yerler,bulut,dokunmatik})` -> `{mesh, guncelle(oyuncu,gecen,simdi,isik)}`.
- `tezek.js` — tezek yığınları: yığın başına çekirdek koni (kekler gidince alçalıp kaybolur) + tek tek kek (fizikli, ağır). Çarpınca devrilir, desteği giden üst kekler dökülür, hızlı çarpan kırılır (parça + ufak kırıntı + toz), yerdeki parçalar basılınca ezilir. Hız eşikleri oyun ölçeğine göredir (yürüme 5 m/sn, koşma 11 m/sn, `kontrol.js`). `tezekSistemiOlustur(...)` -> `{mesh, guncelle(oyuncu,gecen,simdi)}`.
- `yasamizi.js` — üçünü birleştirir, oyuncu hızını kamera farkından hesaplar; `yasamIziOlustur()` -> `{ mesh, daireler, yakin(konum, menzil), guncelle(konum, gecen, simdi, isik) }`. `ana.js` döngüsünde `guncelle` çağrılır, `dokuntu.guncelle`'ye `yakin(...)` verilir.
- `harita.js` — arazi: prosedürel yükseklik (value noise) + prosedürel zemin dokusu. `yukseklik(x,z)` dışa açık — ileride nesne/karakterleri zemine oturtmak için başka dosyalardan çağrılacak.

## 6) Son durum (19.12.2026)

- Aşama 1 devam ediyor. İlk taslak: 300×300 birimlik dalgalı bozkır zemini, prosedürel ot/toprak dokusu, güneş + dolgu ışığı, gölgeler.
- 1.1–1.5 onaylandı (hava durumu yapılmadı). 1.5 tamamlandı: 1.5.1, 1.5.2 ve 1.5.3 onaylandı (ses geçici, dosyalar sonra). 1.6.1 (adlı bölgeler) onaylandı; 1.6.2 (pusula) onaylandı; 1.6.3 (mini harita) onaylandı; 1.6.4 (yer işaretleri) denendi, beğenilmedi, iptal edildi; 1.6.5 (dünya planı, `yerler.js`) onaylandı. 1.6.6 (patika ağı, `patika.js`) onaylandı. 1.6.7 (yaşam izleri: kül ve tezek, fizikli; `yasam.js`, `yasamortak.js`, `kul.js`, `tezek.js`, `yasamizi.js`; `ruzgar.js`'te yalnız `hamle` ve `YON` dışa açıldı; `ayakizi.js`'te yalnız `izGeometrisi` dışa açıldı) ikinci turdan sonra onaylandı. 1.6.9 (işaret koyma, `isaret.js`) telefonda onaylandı. 1.6.8 (yapı zemini hazırlığı, `tesviye.js`) ilk turda (tesviye-1) onaylanmadı; gerçekçilik turu (tesviye-2: düzensiz kenar, kazı/dolgu şevi, seyrekleşen çim, `tesviyedoku.js` ile ince toprak ayrıntısı) yazıldı ve telefonda onaylandı. 1.6.9 onaylandı (19.12.2026). 1.7.1 (sis ve hava derinliği, `sis.js`) 2. turdan sonra onaylandı (19.12.2026). 1.7.2 (gölge kalitesi, `golge.js`) telefonda onaylandı (19.12.2026). 1.7.3 (renk ve ton, `renk.js`) telefonda onaylandı (19.12.2026). 1.7.4 (ortam gölgesi, `ao.js`) onaylandı (19.12.2026). 1.7.5 (ışıma, `bloom.js`) onaylandı (19.12.2026). 1.8 hava durumu alt başlıklara bölündü; 1.8.1 (bulutlu gökyüzü ve ışık, `hava.js`) onaylandı (19.12.2026). 1.8.2 (sis ve pus havası, `sis.js`) yazıldı (hava-2), onay bekliyor; sonra 1.8.3 yağmur.
- Aşama 1 genişletildi: 1.6 dokuz alt başlığa ayrıldı (1.6.1–1.6.9), 1.8 hava durumu, 1.9 gece ve ışık, 1.10 zemin dolgusu eklendi; yurt, ağıl, kurgan gibi yapılar Aşama 3'e taşındı.

## 7) GitHub

- Depo: `gb7898945-wq/Boru-budun`
- Oyun: `https://gb7898945-wq.github.io/Boru-budun/` (yükleme sonrası birkaç dakika bekleyin).
