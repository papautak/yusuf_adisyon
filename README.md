# 🍔 Beytuş Burger & Bowl — iPad POS & Sürekli Adisyon Uygulaması

Karavan içi iPad kullanımı için özel tasarlanmış, **tam ekran çalışan (PWA)**, **internet kopsa bile sipariş kaybetmeyen (çevrimdışı kuyruk)** ve tüm kayıtları **tek bir sürekli Google E-Tablo'ya** kaydedip **istediğiniz tek bir günün Gün Sonu Raporunu** incelemenizi sağlayan kasa uygulaması.

---

## ✨ Neler Yapabiliyor?

1. **Hızlı Dokunmatik Kasa (`🍔 Kasa`)**:
   - Menüdeki 23 ürün kategori renkleriyle tek ekranda büyük butonlar halinde yer alır.
   - Çoklu ürün siparişlerinde (örn. *2 Cheese burger + 1 Baharatlı Patates + 2 Ayran*) ürünlere dokunup en alttaki ödeme butonuna (`💵 Nakit`, `💳 Kart / POS`, `🏦 IBAN`, `🛵 Online`, `🎁 İkram`) basmak **3 saniye** sürer.
   - Ödeme butonu siparişi tamamladığı için **ödeme tipi boş kalma / ciro uyuşmazlığı** sorunu tamamen ortadan kalkar.
   - Yanlış dokunuşlara karşı her siparişten sonra 6 saniyelik **"Geri Al"** bildirimi çıkar.
2. **İndirim / Manuel Fiyat (`🏷️ Fiyat` & `Diğer`)**:
   - Sepetteki herhangi bir ürünün fiyat etiketine dokunarak dokunmatik tuş takımıyla özel fiyat / indirim girebilirsiniz (`-20 ₺`, `-40 ₺`, `-50 ₺` hazır çipleriyle).
   - `Diğer` ürününe basıldığında tutar ve açıklama sorulur.
3. **Açık Adisyon / Sonra Öde (`⏳ Açık Adisyon`)**:
   - Müşteri hemen ödemeyip oturacaksa veya yemek sırasında çay/su ekleyecekse **"⏳ Açık Adisyona Al"** butonuyla `Masa 1`, `Karavan Önü` veya müşteri adıyla hesabı açık bırakabilirsiniz.
   - Kalkarken tek dokunuşla `Nakit / Kart / IBAN` olarak kapatıp E-Tabloya yazdırabilirsiniz.
4. **Tek Sürekli Google E-Tablo + Tek Gün Rapor İnceleme (`📊 Gün Sonu`)**:
   - Her gün yeni dosya kopyalamaya gerek yoktur; tüm siparişler tarih sütunuyla **`Adisyon Kayıtları`** sekmesinde sürekli birikir ve günlük sipariş numarası her sabah `#1`'den başlar.
   - Hem iPad'deki **`📊 Gün Sonu`** ekranından tarih seçerek (veya alttaki **Günlük Ciro Geçmişi** tablosundan herhangi bir güne dokunarak), hem de Google E-Tablo'daki **`Gün Sonu Özeti`** sekmesinde **`B5` hücresindeki takvimden** istediğiniz günü seçerek tek bir günün raporunu tüm ürün/kategori detaylarıyla inceleyebilirsiniz.
   - Akşam kapatırken **"📋 Özeti Kopyala"** butonuyla WhatsApp formatında gün sonu raporunu tek tıkla kopyalayabilirsiniz.

---

## 🚀 Kurulum Rehberi (Adım Adım — ~5 Dakika)

### Adım 1: Google E-Tablo (Backend) Kurulumu
1. Mevcut `23.12.2026 Adisyon` Google E-Tablonuzun bir kopyasını açın (veya yeni bir Google E-Tablo oluşturup adını **`Beytuş Burger & Bowl — Ana Adisyon`** yapın).
2. Üst menüden **Uzantılar (Extensions) → Apps Script**'e tıklayın.
3. Açılan editördeki mevcut kodu silin ve bu klasördeki [`google-apps-script/Code.gs`](./google-apps-script/Code.gs) dosyasının tamamını kopyalayıp yapıştırın, ardından **Kaydet (Ctrl+S)** simgesine basın.
4. Üstteki fonksiyon seçme kutusundan **`kurulumYap`** fonksiyonunu seçip **Çalıştır (Run)** butonuna basın:
   - İlk seferde Google izin isteyecektir: **İzinleri İncele → Google hesabınızı seçin → Gelişmiş (Advanced) → "... (güvenli değil) sayfasına git" → İzin Ver (Allow)** adımlarını onaylayın.
   - Bu işlem otomatik olarak `Gün Sonu Özeti`, `Günlük Geçmiş`, `Adisyon Kayıtları` ve `Fiyat Listesi` sekmelerini hazırlar (dosyada eski `Günlük Adisyon` sekmesi varsa verilerini de yeni yapıya aktarır!).
5. Sağ üstteki **Dağıt (Deploy) → Yeni dağıtım (New deployment)** butonuna tıklayın:
   - Sol üstteki çark simgesinden **Tür seçin → Web uygulaması (Web app)** seçin.
   - **Şu kişi olarak çalıştır (Execute as):** `Ben (Me)`
   - **Erişimi olanlar (Who has access):** `Herkes (Anyone)` *(iPad tam ekran modunda Google giriş engeline takılmaması için gereklidir)*
   - **Dağıt (Deploy)** butonuna basın ve ekranda çıkan `https://script.google.com/macros/s/.../exec` **Web Uygulaması URL'sini kopyalayın**.

---

### Adım 2: Uygulamayı Ücretsiz Yayınlama (iPad'den Açmak İçin)

Bu klasörde hiçbir derleme (build) gerektirmeyen saf web dosyaları (`index.html`, `styles.css`, `app.js`, `manifest.json`, `sw.js`, `icons/`) bulunur. İki kolay ücretsiz yöntemden birini seçebilirsiniz:

#### Yöntem A — GitHub Pages (Önerilen, Ücretsiz & Kalıcı)
1. GitHub'da yeni bir repo oluşturun (örn. `beytus-pos`) ve bu klasördeki dosyaları yükleyin.
2. Reponuzda **Settings → Pages → Build and deployment → Branch: `main` / `(root)` → Save** seçin.
3. 1 dakika içinde `https://<kullanici-adiniz>.github.io/beytus-pos/` adresiniz hazır olur.

#### Yöntem B — Cloudflare Pages veya Netlify Drop (Sürükle-Bırak, 30 Saniye)
1. [Cloudflare Pages](https://pages.cloudflare.com/) ("Create project → Direct Upload") veya [Netlify Drop](https://app.netlify.com/drop) sayfasını açın.
2. `yusuf_adisyon` klasörünü doğrudan tarayıcıya sürükleyip bırakın. Size anında bir `https://...` adresi verir.

---

### Adım 3: iPad Ana Ekranına Uygulama Olarak Ekleme
1. Karavandaki iPad'de **Safari**'yi açıp yayınladığınız `https://...` adresine girin.
2. Sağ üstteki **Paylaş (Share)** simgesine dokunun ve **"Ana Ekrana Ekle" (Add to Home Screen)** seçeneğine basın.
3. Artık iPad ana ekranında **🍔 Beytuş POS** ikonu oluşacaktır — dokunduğunuzda adres çubuğu olmadan tam ekran uygulama olarak açılır.
4. Uygulamanın sağ üstündeki **⚙️ (Ayarlar)** butonuna dokunun, **Adım 1'de kopyaladığınız Google Apps Script URL'sini** yapıştırıp **"💾 Kaydet & Bağlantıyı Test Et"** butonuna basın.

---

## 💻 Bilgisayarda Hemen Test Etmek İçin

Bilgisayarınızda Python yüklüyse klasör içinde yerel sunucu başlatıp tarayıcıdan hemen deneyebilirsiniz:

```powershell
python -m http.server 8080
```

Ardından tarayıcıda `http://localhost:8080` adresini açın. (Ayarlar menüsündeki **"📥 23.12.2026 Gerçek Verisini Örnek Yükle"** butonuyla mevcut 24 siparişi yükleyip Gün Sonu Raporunu anında test edebilirsiniz.)
