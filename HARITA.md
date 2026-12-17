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

1. **Harita / arazi** — ✅ ilk taslak bu teslimde (`harita.js`).
2. Bitki, böcek, küçük nesneler.
3. Yerleşim yerleri, dağlar, tepeler, nehirler.
4. Karakterler (insan, hayvan).
5. Olay hikâyeleri, konuşmalar, görevler.

Bir aşama telefonda temel haliyle denenip onaylanmadan bir sonrakine geçilmez.

## 4) Çalışma kuralları

1. Yeni sohbette önce yalnız bu dosya okunur, sonra yalnız o an üzerinde çalışılan tek dosya.
2. Her seferinde tek özellik; önceki çalışan işler bozulmaz.
3. Bir modülün dışa açtığı fonksiyon/değişken adı (`export` edilenler), onu çağıran başka dosyalar olduğu sürece değiştirilmez.
4. Mobil FPS için segment/poligon sayısı bilinçli tutulur (bkz. `harita.js` içindeki not).
5. Yeni bir THREE sınıfı/özelliği kullanılmadan önce bu three.js sürümünde gerçekten var olduğu doğrulanır.
6. Çıktı: gereksiz açıklamayla yer kaplamadan, yalnızca değişen/eklenen dosyaların eksiksiz hali verilir; bu dosya (HARITA.md) değiştiyse o da ayrı dosya olarak verilir.
7. Dosyalar GitHub'a yüklenmeden önce tarayıcıda/telefonda denenmesi gerektiği her seferinde açıkça belirtilir (bu geliştirme ortamında gerçek bir tarayıcı/WebGL çalıştırılamıyor, sadece JS söz dizimi doğrulanabiliyor).

## 5) Dosya haritası (şu an)

- `index.html` — giriş noktası, three.js importmap'i. Tarayıcı önbelleği sorunu için her açılışta modül adreslerine `?v=<zaman>` ekler; **yeni bir .js dosyası eklenince adı index.html'deki `moduller` listesine yazılmalı.**
- `ana.js` — sahne/kamera/ışık/render döngüsü kurulumu. Yeni aşama eklendikçe burada sadece bir `import` + `sahne.add(...)` satırı büyür.
- `kontrol.js` — birinci şahıs yürüme/bakma (masaüstü: WASD + fare, mobil: sol yarı joystick, sağ yarı bakış). `kontrolOlustur(kamera, alan, yukseklik)` → `{ guncelle(dt) }`.
- `cim.js` — çim (aşama 2'nin ilk parçası): kameranın çevresinde dönen, GPU'da sallanan çim alanı. MIT lisanslı GrassSystemThreeJS'ten (achrefelouafi) uyarlandı; telif notu dosya başında. `cimOlustur({gunesIsigi})` → `{ mesh, guncelle(kameraKonumu, zaman), yogunlukAyarla(oran) }`. Telefonda FPS düşükse `yogunlukAyarla` ya da `yaprakSayisi` düşürülür.
- `harita.js` — arazi: prosedürel yükseklik (value noise) + prosedürel zemin dokusu. `yukseklik(x,z)` dışa açık — ileride nesne/karakterleri zemine oturtmak için başka dosyalardan çağrılacak.

## 6) Son durum (17.12.2026)

- Yürüme (`kontrol.js`) ve çim (`cim.js`) eklendi, ikisi de **tarayıcıda/telefonda denenmedi** (gölgelendiriciler GLSL derleyicisiyle doğrulandı, ama gerçek WebGL'de çalışması test edilmedi).
- Aşağıdaki eski notlar arazi taslağı içindir:

- Aşama 1 (harita/arazi) ilk taslağı oluşturuldu: 300×300 birimlik dalgalı bozkır zemini, prosedürel ot/toprak dokusu, güneş + dolgu ışığı, gölgeler aktif. **Tarayıcıda/telefonda denenmedi.**
- Sırada: bu taslağın test edilmesi, ardından aşama 2 (bitki/böcek/küçük nesneler).

## 7) GitHub'a yükleme

- Depo temizlenip bu 4 dosyayla (index.html, ana.js, harita.js, HARITA.md) değiştirilecek: `gb7898945-wq/Boru-budun`.
- Oyun: `https://gb7898945-wq.github.io/Boru-budun/` (yükleme sonrası birkaç dakika bekleyin).
