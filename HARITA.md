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

1. **Harita / arazi** — ⏳ ŞU AN BURADAYIZ, tamamlanmadı (`harita.js`).
   - Zemin çeşitliliği: çayır, kuru bozkır, çıplak toprak, çakıl, tuzla, kumluk, bataklık; yol, patika, hayvan izi
   - Zemin şekli: küçük çukur ve sırtlar, kuru dere yatakları, oba düzlükleri, doku tekrarını kıran çeşitleme
   - Gökyüzü ve zaman: gökyüzü, bulut, pus, gece-gündüz, mevsim, kar, yağmurda ıslanma/çamur, büyüyen harita (parça parça)
   - Ayrıntı: su birikintisi, toz, kalıcı ayak izi (çamur/kar/kum), çatlak toprak, karınca yuvası, köstebek tümseği, kemik, kuru kütük
   - Oyuna etkisi: yüzeye göre hız ve adım sesi, kazıda katmanlar (toprak/kil/taş), kazıda eski eşyalar
   - Düzen: adlandırılmış bölgeler (yaylak, kışlak, kutlu alan), küçük harita ve pusula, güneş/yıldızla yön, yalnız ağaç ve dikili taş
   - Görsel: Sky gökyüzü, ACES ton eşleme ve pozlama, ortam ışığı, pus, yumuşak gölge, kodla normal/pürüzlülük, büyük ölçekli renk değişimi, yakın çakıl/ot kırıntısı, bulut gölgesi, polen/toz, çimde arkadan ışık; bloom/SSAO en sona (FPS)
2. **Bitki, böcek, küçük nesneler** — ⏸ beklemede.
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

## 5) Dosya haritası

- `index.html` — giriş noktası, three.js importmap'i.
- `ana.js` — sahne/kamera/ışık/render döngüsü kurulumu. Yeni aşama eklendikçe burada sadece bir `import` + `sahne.add(...)` satırı büyür.
- `harita.js` — arazi: prosedürel yükseklik (value noise) + prosedürel zemin dokusu. `yukseklik(x,z)` dışa açık — nesne/karakterleri zemine oturtmak için başka dosyalardan çağrılır.

## 6) Son durum (17.12.2026)

- Aşama 1 (harita/arazi) devam ediyor, tamamlanmadı. Mevcut taslak: 300×300 birimlik dalgalı bozkır zemini, prosedürel ot/toprak dokusu, güneş + dolgu ışığı, gölgeler aktif.
- Çalışma **aşama 1’den** devam ediyor; aşama 2 (bitki, böcek, küçük nesneler) beklemede.
- Sıraya ek yeni özellik: toprak kazma.
- Taş işi beklemede; başka bir sohbette yapılacak.

## 7) GitHub

- Depo: `gb7898945-wq/Boru-budun`
- Oyun: `https://gb7898945-wq.github.io/Boru-budun/` (yükleme sonrası birkaç dakika bekleyin).
- Yalnızca değişen/eklenen dosyalar yüklenir.
