# BOZKIR OBASI — DEVİR TESLİM (HARITA.md)
Son güncelleme: 17.12.2026 (taş-5)

## 0) OKUYAN YAPAY ZEKÂ / GELİŞTİRİCİ İÇİN: NE YAPACAKSIN
Kullanıcı sana büyük olasılıkla yalnızca bu deponun bağlantısını gönderdi. **SORU SORMA, sohbeti uzatma.**
1. Bu dosyayı oku. Başka dosya okuma; 3. bölüm hangi dosyanın ne verdiğini zaten anlatıyor. Yalnızca değiştireceğin dosyayı oku.
2. İşe başlamadan **10. bölümden** o aşamanın deposunu indir ve incele.
3. **6. bölümdeki "SIRADAKİ İŞ"i** yap.
4. Teslim et (7. bölüm), HARITA.md'yi güncelle (8. bölüm).
Önceki işin telefon testi sonucu yazılı değilse sorma; teslimde onu da test etmesini iste.

Depoya erişim (herkese açık): `git clone --depth 1 https://github.com/gb7898945-wq/Boru-budun.git`
Git yoksa ham dosya: `https://raw.githubusercontent.com/gb7898945-wq/Boru-budun/main/<dosya>`
Bazı ortamlar yalnızca kullanıcının mesajındaki ve daha önce açılmış sayfalardaki bağlantıları açar: bu dosya açıldığı için 3. bölümdeki ham bağlantılar da açılabilir (tahmin edilen bağlantı reddedilir). Yine açılmıyorsa kullanıcıdan dosyayı yüklemesini iste (tek istek).

## 1) Oyun
Göktürk/bozkır-oba temalı, tarayıcıda (masaüstü + mobil) çalışan, **gerçekçi** (stilize değil) 3B oyun.
Oynanabilir: https://gb7898945-wq.github.io/Boru-budun/ (yüklemeden 1-2 dk sonra güncellenir)

## 2) Sabit kurallar (bozma)
- three.js **0.160.0** (CDN, ES module importmap). Yeni bir THREE sınıfı/sabiti kullanmadan önce bu sürümde var olduğunu doğrula (`npm i three@0.160.0` + `grep`).
- Okunabilir **Türkçe** isimler; tek harfli/sıkıştırılmış kod yok. GLSL dizeleri içinde **yalnızca ASCII** (Türkçe karakter yok, yorumlarda bile).
- **Harici resim/doku/model yok.** Tüm dokular kodda üretilir. **Eğilen/uzayan yüzeylerde (kazı, çukur, duvar) Canvas dokusu da kullanılmaz:** renk gölgelendiricide dünya konumunun 3B gürültüsünden üretilir (doku uzamaz, bükülmez). Gerçek PBR (`MeshStandardMaterial`). İlgili her parçada `castShadow`/`receiveShadow`.
- Kullanıcı tek mesajda birkaç istek yazsa bile **yalnız biri** yapılır; kalanlar 5. bölüme ayrı maddeler olarak yazılır.
- Her seferinde **tek özellik**; çalışan işi bozma; `export` edilen ad değişmez (yalnızca yeni export eklenir).
- Mobil FPS: poligon/çizim çağrısı bilinçli tutulur (çok nesne → `InstancedMesh`/`InstancedBufferGeometry`; dokunmatikte daha az örnek: `matchMedia("(pointer: coarse)")`).
- Hazır depodan alınan kodun lisansı kontrol edilir; MIT ise telif notu dosya başına yazılır. Doku/model alınmaz, yalnızca teknik uyarlanır.

- **Parça parça yükleme (chunk streaming):** dünyadaki her nesne/yer/olay yalnızca oyuncu yaklaşınca kodla oluşur, uzaklaşınca kaldırılır; değişen durumu saklanır. Yeni her modül böyle yazılır.

## 3) Dosyalar (okumadan bilmen yeterli)
- **Ham bağlantılar** (bu dosya açılınca bunlar da açılabilir; yalnız değiştireceğin dosyayı aç):
  - `index.html`: https://raw.githubusercontent.com/gb7898945-wq/Boru-budun/main/index.html
  - `ana.js`: https://raw.githubusercontent.com/gb7898945-wq/Boru-budun/main/ana.js
  - `harita.js`: https://raw.githubusercontent.com/gb7898945-wq/Boru-budun/main/harita.js
  - `dunya.js`: https://raw.githubusercontent.com/gb7898945-wq/Boru-budun/main/dunya.js
  - `kontrol.js`: https://raw.githubusercontent.com/gb7898945-wq/Boru-budun/main/kontrol.js
  - `cim.js`: https://raw.githubusercontent.com/gb7898945-wq/Boru-budun/main/cim.js
  - `bitki.js`: https://raw.githubusercontent.com/gb7898945-wq/Boru-budun/main/bitki.js
  - `tas.js`: https://raw.githubusercontent.com/gb7898945-wq/Boru-budun/main/tas.js
  - `bocek.js`: https://raw.githubusercontent.com/gb7898945-wq/Boru-budun/main/bocek.js
  - `kazma.js`: https://raw.githubusercontent.com/gb7898945-wq/Boru-budun/main/kazma.js
- `index.html` — importmap + her açılışta `?v=<zaman>` ile önbellek aşma. **Yeni .js dosyası eklenince adını `moduller` listesine yaz.**
- `ana.js` — sahne/kamera/ışık/döngü. Değişkenler: `sahne, kamera, olusturucu, gunes (DirectionalLight), saat (THREE.Clock)`. Güneş gölgesi `golgeyiTasi` ile oyuncuyu izler; ışık yönü için `gunesYonu` kullan (`gunes.position` yön değildir). Döngü: `kontrol.guncelle(saat.getDelta()); cim.guncelle(kamera.position, saat.elapsedTime); render`. Yeni modül = `import` + `sahne.add(...)` + gerekiyorsa döngüye `guncelle`.
- `dunya.js` — `dunyaOlustur({arazi, menzil})` → `{ mesh, guncelle(konum, enCok) }`; merkez dışı zemin parçaları.
- `harita.js` — `yukseklik(x,z)` (zemin yüksekliği, her yerden çağrılır), `araziOlustur({genislik=300, derinlik=300, segment=160})`. Harita x,z ∈ [-150,150], yükseklik ≈ 0–10 m. **Bölgeler:** `bolgeAgirliklari(x,z,hedef)` → `{kuru, ciplak, cakil}` (0-1; kalanı çayır), `bolgeRengi(x,z,THREE.Color)` (doğrusal renk, doku düzeltmesi dahil). Renk köşe rengi (`vertexColors`) olarak araziye yazılır; zemin dokusu nötr griye çevrildi (yalnız ince detay). Oba çevresi (r<18 m) çayır.
- `kontrol.js` — `kontrolOlustur(kamera, domElement, yukseklikFn)` → `{ guncelle(dt) }`. Birinci şahıs, göz 1.7 m; mobil: sol yarı joystick, sağ yarı bakış; masaüstü: WASD + fare. Harita sınırı yarıçap 140.
- `bitki.js` — `bitkiOlustur({haritaBoyutu, tasDaireleri})` → `{ mesh, guncelle(oyuncuKonumu), engelle(konum, oncekiKonum), mevsimYenile() }` (grup: çalı + 3 renk çiçek; `mesh.children` sırası değişmez, `bocek.js` okuyor). Merkez 300×300 sabit tohumla (1071) kurulur ve hiç silinmez; dışı 50 m'lik hücrelerle parça parça (hücre başına sabit tohum, merkezle aynı yoğunluk; menzil içinde kurulur, uzaklaşınca silinir, karede en çok 8 hücre). Ezilen çiçek hücre silinse de ezik kalır (`ezikKayit`); çalıya takılma dışarıda da çalışır. Çim ezilmesi `cim.js` içinde. Mevsim döngüsü gelince `cim.mevsimYenile()` ve `bitki.mevsimYenile()` çağrılacak.
- Taş alanı: `tas.daireler` (`{x,z,yaricap}`) → `cim.engelAyarla(daireler)` (taş hareket edince yeniden çağır) ve `bitkiOlustur({tasDaireleri})`.
- `tas.js` — `tasOlustur({haritaBoyutu})` → `{ mesh, daireler, izler, araziyeBagla(arazi), guncelle(konum, oncekiKonum, dt) }` (true dönerse çim maskesi yenilenir). Temas/devrilme/yuvarlanma **Rapier** (`@dimforge/rapier3d-compat@0.14.0`, Apache-2.0). **Taşın görünen yüzeyi = çarpışma yüzeyi:** gürültülü noktaların dışbükey zarfı (`three/addons/geometries/ConvexGeometry.js`, MIT; `index.html` importmap'te `three/addons/` var) hem çizilir hem fizik gövdesi olur; `oturmaPayi` yalnız 3 mm. Tek taş ilk yüklenirken **ağırlık merkezi desteklenen bir yüzünün üstüne** yatırılır (`kararliDurusHesapla`: merkezden inen düşey çizgi yüzün içine düşmeli, eğimli zeminde gerçek yerçekimi yönüyle). Yığın taşları **ayrı küçük fizik dünyasında** (`yiginIsiBaslat/yiginIsiIlerlet`; arazi yaması ana zeminle aynı üçgenler) kare başına 3 ms'lik dilimle oturtulur, duruşları saklanır; açılışta yalnız 30 m içindeki yığınlar hemen oturur. Yarıçap ≥0.3 m oyuncuyu durdurur. Instanced, ~900 (dokunmatik ~500), yığın (3,-11)'de.
- `bocek.js`: https://raw.githubusercontent.com/gb7898945-wq/Boru-budun/main/bocek.js
  - `kazma.js`: https://raw.githubusercontent.com/gb7898945-wq/Boru-budun/main/kazma.js
- `index.html` — importmap + her açılışta `?v=<zaman>` ile önbellek aşma. **Yeni .js dosyası eklenince adını `moduller` listesine yaz.**
- `ana.js` — sahne/kamera/ışık/döngü. Değişkenler: `sahne, kamera, olusturucu, gunes (DirectionalLight), saat (THREE.Clock)`. Güneş gölgesi `golgeyiTasi` ile oyuncuyu izler; ışık yönü için `gunesYonu` kullan (`gunes.position` yön değildir). Döngü: `kontrol.guncelle(saat.getDelta()); cim.guncelle(kamera.position, saat.elapsedTime); render`. Yeni modül = `import` + `sahne.add(...)` + gerekiyorsa döngüye `guncelle`.
- `dunya.js` — `dunyaOlustur({arazi, menzil})` → `{ mesh, guncelle(konum, enCok) }`; merkez dışı zemin parçaları.
- `harita.js` — `yukseklik(x,z)` (zemin yüksekliği, her yerden çağrılır), `araziOlustur({genislik=300, derinlik=300, segment=160})`. Harita x,z ∈ [-150,150], yükseklik ≈ 0–10 m. **Bölgeler:** `bolgeAgirliklari(x,z,hedef)` → `{kuru, ciplak, cakil}` (0-1; kalanı çayır), `bolgeRengi(x,z,THREE.Color)` (doğrusal renk, doku düzeltmesi dahil). Renk köşe rengi (`vertexColors`) olarak araziye yazılır; zemin dokusu nötr griye çevrildi (yalnız ince detay). Oba çevresi (r<18 m) çayır.
- `kontrol.js` — `kontrolOlustur(kamera, domElement, yukseklikFn)` → `{ guncelle(dt) }`. Birinci şahıs, göz 1.7 m; mobil: sol yarı joystick, sağ yarı bakış; masaüstü: WASD + fare. Harita sınırı yarıçap 140.
- `bitki.js` — `bitkiOlustur({haritaBoyutu, tasDaireleri})` → `{ mesh, guncelle(oyuncuKonumu), engelle(konum, oncekiKonum), mevsimYenile() }` (grup: çalı + 3 renk çiçek; `mesh.children` sırası değişmez, `bocek.js` okuyor). Merkez 300×300 sabit tohumla (1071) kurulur ve hiç silinmez; dışı 50 m'lik hücrelerle parça parça (hücre başına sabit tohum, merkezle aynı yoğunluk; menzil içinde kurulur, uzaklaşınca silinir, karede en çok 8 hücre). Ezilen çiçek hücre silinse de ezik kalır (`ezikKayit`); çalıya takılma dışarıda da çalışır. Çim ezilmesi `cim.js` içinde. Mevsim döngüsü gelince `cim.mevsimYenile()` ve `bitki.mevsimYenile()` çağrılacak.
- Taş alanı: `tas.daireler` (`{x,z,yaricap}`) → `cim.engelAyarla(daireler)` (taş hareket edince yeniden çağır) ve `bitkiOlustur({tasDaireleri})`.
- `tas.js` — `tasOlustur({haritaBoyutu})` → `{ mesh, daireler, izler, araziyeBagla(arazi), guncelle(konum, oncekiKonum, dt) }` (true dönerse çim maskesi yenilenir). Temas/devrilme/yuvarlanma **Rapier** fizik motoruyla (`@dimforge/rapier3d-compat@0.14.0`, Apache-2.0, `index.html` importmap). Her taş dışbükey gövde; yığınlar açılışta benzetilip oturtulur; yarıçap ≥0.3 m oyuncuyu durdurur. Instanced, ~900 (dokunmatik ~500), yığın (3,-11)'de.
- `bocek.js` — `bocekOlustur({haritaBoyutu, cicekler})` → `{ mesh, guncelle(oyuncuKonumu, zaman) }`. Kelebek 30 (dokunmatik 15), çekirge 25 (12); oyuncunun çevresinde tutulur.
- `cim.js` — `cimOlustur({gunesIsigi})` → `{ mesh, guncelle(kameraKonumu, zaman), yogunlukAyarla(oran) }`. Çim kameranın çevresinde döner (toroidal), boy `uBoy` (m), sınırsız. Yükseklik/engel/ezik dokuları oyuncuyu izleyen 96 m'lik pencerede; ezik izler 16 m'lik karolarda saklanır.

## 4) Durum
- `taş-5`: taşlar havada/üst üste temas etmiyordu. Neden: görünen yüzey ile fizik gövdesi farklıydı (köşeli kayada %14'e kadar boşluk), 7 cm'lik gömme taşları birbirine geçiriyordu, tek taşlar eğik ve tek köşede başlıyordu, yığın hareket ederken uyutulup havada donuyordu. Düzeltildi (3. bölüm). Ekransız Rapier ölçümü + masaüstü Chromium ekran görüntüsüyle doğrulandı; **telefon testi bekliyor** (taş zemine/komşusuna değiyor mu, yığın doğal mı, tekmelenen taş ağırlık merkezine göre devriliyor mu, uzak yığın birkaç sn sonra beliriyor mu, FPS, açılış). Bilinen: küçük yuvarlak taşların ~%3'ü ilk dokunuşta 2-25 cm daha yuvarlanıp ikinci kararlı yüzüne oturabilir.
- `dunya-3`: çalı ve çiçekler merkez dışında da çıkıyor (`bitki.js`). Merkez yerleşimi birebir aynı (eski/yeni matris karşılaştırması 0 fark). Node'da sahte canvas ile denendi: yoğunluk merkezle eşit, aynı yer aynı bitkiler, ezik çiçek uzaklaşıp dönünce ezik. Gerçek tarayıcıda/telefonda denenmedi. Telefon testi bekliyor: 150 m sınırında çalı/çiçek sürekliliği, uzağa gidip dönünce ezik çiçek, yürürken takılma, FPS (çalı kapasitesi arttı: masaüstü 517). Böcekler hâlâ yalnız merkezde (`bocek.js` `kirp`).
- `dunya-2`: açık dünya 2. adım. Çim merkez dışında da çıkıyor (`cim.js`). Headless Chromium'da çizdirildi (merkez, eski sınır, 700 m uzak; uzaklaşıp dönünce ezik iz duruyor). Telefon testi bekliyor: eski sınırda kesilme, yürürken ~10-20 m'de bir takılma, çimin zemine oturması, FPS.
- `dunya-1`: açık dünya 1. adım. Merkez 300×300 dışında zemin 150 m parçalarla yüklenip siliniyor (`dunya.js`), yürüme sınırı kalktı, sis sonu 300 m. Çim, çiçek, çalı, taş ve kazma henüz yalnız merkezde. Telefon testi bekliyor: ek yeri, yürürken takılma, FPS.
- `bolge-1`: arazi bölgelere ayrıldı (`harita.js`): çayır ~%52, kuru bozkır ~%20, çıplak toprak ~%17, çakıl ~%10; geçişler yumuşak. `kazma.js` aynı `bolgeRengi` ile köşe rengi alır (kazılan kare çevresiyle aynı renkte kalır; `customProgramCacheKey` `kazma-toprak-5`). Henüz yalnız zemin rengi değişti: çim/çiçek her yerde yeşil ve aynı boyda. Telefon testi bekliyor: bölge renkleri, geçişler, kazılan karenin kenarında renk atlaması, FPS.
- `kazma-3`: kazılan yer artık resim/Canvas dokusu olmadan, gölgelendiricide 3B prosedürel toprakla boyanıyor (duvarda uzama/bükülme yok); toprak oranı piksel başına derinlikten hesaplanıyor (dik duvarda çim çizgisi kalmadı); en derin sınır 1.2 m → 4.8 m (4 kat). Vuruş başına kazı (0.15 m) aynı. Telefon testi bekliyor (görünüm, derin çukurda yürüme, FPS).
- `kazma-2`: kazılan yerde ayrı kesekli toprak dokusu ve pütürlü yüzey (`kazma.js`). `kazma-1` telefonda kazıyor; `kazma-2` testi bekliyor (çizgiler, pütür, FPS).
- `kazma-1`: toprak kazma (`kazma.js`; `kazmaOlustur` → `mesh, daireler, zemin`; Kaz düğmesi / E tuşu). Kazılanlar sayfa yenilenince sıfırlanır; taş ve çiçek henüz çukura uymuyor. Telefon testi bekliyor.
- `bitki-1`: çalı ve çiçekler parça parça yükleniyor (`bitki.js`; dokunmatik çalı 100 m, çiçek 50 m). Telefon testi bekliyor: belirme, ezilen çiçeğin ezik kalması, FPS.
- `çim-2` telefonda: kullanıcı "çok daha iyi, FPS sorunsuz" dedi.
- `çim-2`: çim artık toplu büyüyüp küçülmüyor (`cim.js`), uzak zemin ot rengine yaklaştırıldı (`harita.js`). Telefon testi bekliyor: büyüme dalgası, uzakta çıplaklık, zemin rengi, FPS.
- `çim-1`: çime uzak halka eklendi (`cim.js`; dokunmatik +36 bin geniş yaprak, 64 m alan). Telefon testi bekliyor: ileride boşluk, halka geçişi, FPS. FPS düştüyse `uzakYaprak` azaltılır.
- `taş-4`: taş gövdeleri ve çizimi parça parça yüklenir (dokunmatik 70 m, masaüstü 100 m); açılışta yalnız hafif tarif listesi çıkar. Telefon testi bekliyor.
- Telefonda doğrulandı: arazi, yürüme/bakma. Çim ve çiçek, kullanıcı geri bildirimiyle (çok uzun, seyrek, bazı yerler çıplak) yeniden ayarlandı: çim ~10-24 cm, her yerde var (maske asla 0 değil), ~255/m² (dokunmatik ~125/m²); çiçek ~20-33 cm, baş ~5-8 cm. Yeniden telefon testi bekliyor.
- Telefon testi bekliyor: çalı ve çiçekler (`bitki.js`), taş ve kayalar (`tas.js`; bakılacak: taşlar zemine oturuyor mu, kümeler doğal mı, FPS düştü mü; düştüyse `tas.js` içindeki `hedefSayi` ve `yiginSayisi` azaltılır).
- Telefon testi bekliyor: kelebek ve çekirgeler (`bocek.js`; bakılacak: kanat çırpma, boyut, yaklaşınca zıplama, FPS).
- Telefon testi bekliyor: zemindeki çizik izleri için gölge düzeltmesi (`ana.js`; bakılacak: iz kayboldu mu, gölge titriyor mu).
- Telefon testi bekliyor: taş altında ot/çiçek yok, kenardaki otlar dışa eğik (`cim.js`, `bitki.js`).
- Telefon testi bekliyor: taş itme/tekmeleme, yığından düşen taşlar, büyük kayada durma, hareket sonrası takılma (`tas.js`).
- Telefon testi bekliyor: taş kalkınca toprak izi (nemli/kuru tonlar, zemine oturuyor mu, üstünde çim yok).
- Telefon testi bekliyor: çimde dalga dalga rüzgâr hamlesi (`cim.js`, `uHamleGuc`/`uHamleHiz`; bakılacak: dalga görünüyor mu, FPS).
- Headless Chromium + SwiftShader varsa sahne gerçekten çizdirilebilir (FPS ölçülemez). Yoksa yalnızca JS söz dizimi (`node --check` için dosyayı `.mjs` kopyala) ve gölgelendirici derlemesi (`glslangValidator`, `apt-get update && apt-get install glslang-tools`) doğrulanabilir. Bunu her teslimde belirt.

## 5) Kuyruk (sırayla, bitenler silinir; her alt iş tek tek yapılır)
1. **Harita / arazi (dünya)** ← SIRADAKİ
   - Zemin çeşitliliği: tuzla, kumluk, bataklık; yol, patika, hayvan izi (çayır/kuru bozkır/çıplak toprak/çakıl `bolge-1` ile yapıldı)
   - Zemin şekli: küçük çukur ve sırtlar, kuru dere yatakları, oba düzlükleri, doku tekrarını kıran çeşitleme
   - Gökyüzü ve zaman: gökyüzü, bulut, pus, gece-gündüz, mevsim, kar, yağmurda ıslanma/çamur, büyüyen harita (parça parça)
   - Ayrıntı: su birikintisi, toz, kalıcı ayak izi (çamur/kar/kum), çatlak toprak, karınca yuvası, köstebek tümseği, kemik, kuru kütük
   - Oyuna etkisi: yüzeye göre hız ve adım sesi, kazıda katmanlar (toprak/kil/taş), kazıda eski eşyalar
   - Düzen: adlandırılmış bölgeler (yaylak, kışlak, kutlu alan), küçük harita ve pusula, güneş/yıldızla yön, yalnız ağaç ve dikili taş
   - Görsel: `Sky` gökyüzü, ACES ton eşleme ve pozlama, ortam ışığı, pus, yumuşak gölge, kodla normal/pürüzlülük, büyük ölçekli renk değişimi, yakın çakıl/ot kırıntısı, bulut gölgesi, polen/toz, çimde arkadan ışık; bloom/SSAO en sona (FPS)
2. **Bitki, böcek, küçük nesneler (aşama 2 ayrıntıları)** — yapılmış: çalı, 3 renk çiçek, kelebek, çekirge, taş
   - Bitki çeşitliliği: kılçıklı/tüylü bozkır otu (rüzgârda dalgalanan başak), ak yavşan, geven (dikenli yastık çalı), adaçayı, kekik, sığırkuyruğu, devedikeni; gelincik, papatya/çobanyastığı, yabani lale, mor çan çiçeği; kuşburnu, alıç, yabani erik, böğürtlen; mantar, yosun, taş üstünde liken, yosunlu kütük; küçük ağaçlar (ardıç, söğüt, kavak, huş) çoğunlukla aşama 3 ile; bölgeye göre bitki (çayırda yeşil, kuru bozkırda sarı, çakılda seyrek)
   - Bitki yaşam döngüsü: filiz, genç, olgun, kuruma, tohum bırakma; rüzgârla yayılan tohum/karahindiba tüyü ve yeni bitki çıkması; sık basılan yerde ot seyrelsin, patika kendiliğinden oluşsun; kazılan yerde zamanla ot çıkması; taş kalkınca altındaki soluk otun yeşermesi
   - Rüzgâr ve mevsim: çalı/çiçek rüzgârda sallansın (şimdi yalnız çim); ilkbaharda çiçek, yazın kuruma, sonbaharda sararma, kışın kar altında kuru sap; yağmurda çiçek başını eğsin, yağmur sonrası mantar ve ıslak parlaklık; don sabahı kırağı; kuraklıkta çatlak toprak ve solan çiçek; savrulan ot yumağı; gece çiçekler kapansın; yanma (ateş sistemi gelince)
   - Böcek ve küçük canlılar: arı, bombus, yusufçuk, sinek, ateşböceği (gece), karınca (sıra halinde, koloni), uğur böceği, gübre böceği, kara böcek, örümcek ve ağı (çiy damlalı); cırcır böceği, çekirge ve arı sesleri (gece/gündüze göre); sıcak akşam sivrisinek/tatarcık bulutu (nemli yerde yoğun); çiçekten çiçeğe konan arı, kaçan çekirge, ışığa gelen güve, yağmurda saklanma; kertenkele/fare/köstebek aşama 4'e ait, burada yalnız izleri
   - Etkileşim: çekirge/kelebeği kovalayıp yakalama, kelebeğin elde durması, böcek yaklaşınca kaçsın, çiçekten uçurma; çiçekten bal alan arıya yaklaşınca kızıp kovalaması; çalıya girince yaprak sallanması/dökülmesi; utangaç (küsküsen) bitki yaprağını kapatsın; ezilen otun yavaş doğrulması, çalı dalı kırılması
   - Küçük nesneler: kuru dal/çalı yığını, kütük, kesik ağaç dibi, ot yumağı, kemik, boynuz, kuş tüyü, yumurta kabuğu, kuş yuvası, yaban arısı kovanı; hayvan izi ve dışkısı, kurumuş çamur çatlağı, su kenarı çamuru; kuru ot demeti, otlanmış alan, eski ateş yeri (kül, yanık taş); yosunlu taş, taş altı böceği, taş arasında biten ot
   - Oyuna etkisi: çiçek/kekik toplama, çanta, bitki rehberi (ad, özellik, nerede biter); şifalı otla iyileşme, zehirli/dikenli bitkiye değince yavaşlama veya can kaybı; boya, ip, ok sapı, çıra; yenebilir (kuşburnu, mantar), kuru otla ateş; uzun otta çömelince gizlenme; çiçeğin güneşe dönmesi ve böcek sesinden saat/yön anlama; hayvanın yediği otu izleyip yem bulma (aşama 4 ile)
   - Oba ve kültür: obaya yakın yenmiş ot, çiğnenmiş patika, toplanmış çalı izi; kuru ot yığını ve kışlık yem deposu; adak bağlanmış çalı/ağaç (tüy, bez), kutlu ağaç; kımız için bozkır otları, yavşan otu, ardıç dumanı, kekik
   - Görsel: yaprak/çiçekte ışık geçirme, sabah çiyi, polen/toz parçacığı, çiçek/böcek gölgeleri, yakın plan detay (yaprak damarı, çiçek tozu, kanat şeffaflığı); mobil FPS için uzaklık kademeleri (yakında ayrıntılı, uzakta sade)
   - Sistem: ayarlar menüsü (bitki yoğunluğu, uzaklık, gölge kalitesi), FPS düşünce yoğunluğu kendiliğinden azalsın, ezilen/toplanan yerlerin kaydı, zemine göre ses (otta, taşta, kuru dalda) ve ot hışırtısı
3. **Dağlar/tepeler**
   - Şekil: kenarda halka dağ (40–60 m), tırmanılabilir tepeler, geçit/vadi, yamaç boyaması (ot/kaya/kar), dik yamaç engeli ve yavaşlama
   - Görsel ve doğa: uzak sıradağ silueti, kaya çıkıntısı ve döküntü, ardıç/çam, sabah sisi, şelale/pınar, tepede sert rüzgâr, kartal, taş yuvarlama
   - Kültür ve oynanış: gözetleme tepesi, kutsal dağ, mağara ağzı, nehir vadileri, oba taş yığını, yazıt, balbal/kurgan, kaya resmi, gizli vadi, patika, haberleşme ateşi
4. Nehirler
5. Yerleşim yerleri
6. Karakterler (insan, hayvan)
7. Olay hikâyeleri, konuşmalar, görevler
Bir aşamanın bütün parçaları telefonda doğrulanmadan sonraki aşamaya geçilmez.

## 6) SIRADAKİ İŞ: Açık dünya 4. adım, taşlar merkez dışında da çıksın (`tas.js`)
- Yalnız bu alt iş: taşlar (instanced, Rapier gövdeleri, yığınlar) 300×300 dışında da parça parça üretilsin; hücre başına sabit tohum, uzaklaşınca silinsin, itilen/kalkan taşın durumu saklansın. `tas.daireler`/`izler` `cim.engelAyarla` ve `bitkiOlustur({tasDaireleri})` ile uyumlu kalsın; merkez yerleşimi değişmesin. `taş-5` yapısı korunur: yığınlar `tasi.mx/mz` anahtarıyla birlikte oturtulur (`oturtmaIsleri`), tek taş duruşu `duruTohumu`ndan türer (rastgele diziyi kaydırma).
- Sonraki adımlar (tek tek): kazma merkez dışında; böcekler merkez dışında (`bocek.js`: `kirp` sınırı ve `cicekKonumlari` canlı listeden); ardından çim ve bitkiyi bölgeye uydurma (`bolgeAgirliklari`).
- Teslimde bekleyen telefon testlerini de iste (özellikle `dunya-3`, `dunya-2`, `bolge-1`).

## 7) Teslim biçimi
- Yalnızca değişen/eklenen dosyaların **eksiksiz** hali (parça/diff değil), ayrıca güncel HARITA.md. Dosyaları indirilebilir olarak ver.
- Kullanıcıya en fazla ~8 satır: ne yapıldı, hangi dosyalar GitHub'a yüklenecek, telefonda neye bakılacak (her seferinde "gerçek tarayıcıda denenmedi" uyarısı). Uzun açıklama yok.
- Kullanıcı sesle yazıyor: yazım hataları olabilir, niyeti anla. Kullanıcı telefondan GitHub web arayüzüyle yüklüyor; kaç dosya değiştiyse hepsini açıkça say.

## 8) HARITA.md'yi güncelleme kuralı (iş bitince)
- 3. bölüme yeni/değişen dosya ve export'ları ekle; 4. bölümde durumu güncelle (neyin telefonda doğrulandığı, neyin beklendiği).
- 5. bölümden bitmiş işi **sil**, sıradakini "← SIRADAKİ" yap, 6. bölümü yeni sıradaki işin ayrıntılı tarifiyle **değiştir** (bu dosyada tamamlanmış işlerin geçmişi tutulmaz).
- Yeni .js dosyası eklenirse 3. bölümdeki ham bağlantı listesine ve `index.html` `moduller` listesine adını yaz.
- Dosyayı kısa tut (hedef ≲ 6 KB); gereksiz hiçbir şey ekleme.

## 9) Bilinen tuzaklar
- Yarım-kayan (half float) doku: `unpackAlignment = 2` olmalı (satır genişliği 4'ün katı değilse).
- `onBeforeCompile` ile `MeshStandardMaterial` yamalarken `customProgramCacheKey` ver; `frustumCulled=false` gerekebilir.
- GitHub Pages ve tarayıcı önbelleği: `index.html` aşıyor, yine de eski görüntü varsa gizli sekmede aç.
- Çim modülü MIT: GrassSystemThreeJS © 2026 mohamedachrefelouafi (telif notu `cim.js` başında durmalı).

## 10) Hazır depolar (hepsi MIT, 17.12.2026'da kontrol edildi)
İndirme: `git clone --depth 1 https://github.com/<sahip/depo>.git /tmp/<depo>` (oyun deposunun içine klonlama, yükleme yapılmasın). Yalnızca gereken dosyayı oku; 2. bölümdeki lisans ve doku/model kuralı geçerli.

| İş | Depo | Ne alınır |
|---|---|---|
| Taş, çalı, çiçek dağıtımı | `mrdoob/three.js` (`examples/jsm/`) | `math/SimplexNoise.js`, `math/ImprovedNoise.js`, `math/MeshSurfaceSampler.js`, `geometries/ConvexGeometry.js`, `utils/BufferGeometryUtils.js` |
| Çalı/ağaç | `dgreenheck/ez-tree` (`src/lib/`) | Yalnızca dallanma tekniği; dokularını alma |
| Dağ/tepe | `IceCreamYou/THREE.Terrain` | Yalnızca yükseklik algoritmaları (eski kod, doğrudan ekleme) |
| Nehir, gökyüzü | `mrdoob/three.js` | `objects/Water.js`, `objects/Sky.js` (normal dokusu Canvas ile üretilir) |
| Çarpışma | `gkjohnson/three-mesh-bvh` | Işın/çarpışma hızlandırma (gerekirse) |
| Hayvan/insan davranışı | `Mugen87/yuka` 0.7.8 | Sürü, takip, durum makinesi |
| Yerleşimde yol bulma | `donmccurdy/three-pathfinding` | Navmesh (navmesh kodda üretilmeli) |
| Karakter kopyalama | `mrdoob/three.js` | `utils/SkeletonUtils.js` |

- three.js eklentileri depodan **r160** sürümünden kullanılır (ana dal farklıdır): `git fetch --depth 1 origin tag r160 && git checkout r160`.
- Eklentiyi oyunda `three/addons/...` ile çağırmak için `index.html` `eslemeler`e ekle: `"three/addons/": "https://unpkg.com/three@0.160.0/examples/jsm/"`.
- Diğer kütüphaneler CDN'den sabit sürümle bağlanır; eklemeden önce 0.160.0 uyumunu doğrula.
