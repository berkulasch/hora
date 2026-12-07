# Hora — App Store Connect metinleri

Her alanın yanında Apple'ın karakter sınırı var. Metinler sınırların içinde (kontrol edildi).
Önce **English (U.S.)** ana dil olarak doldurulur, sonra sağ üstten **Turkish** dili eklenip TR metinler girilir.

---

## Genel bilgiler (App Information)

| Alan | Değer |
|---|---|
| Name (30) | `Hora: Watch Collection` — "Hora" tek başına alınmışsa bu kullanılır |
| Bundle ID | `com.wristshelf.app` |
| Primary category | Lifestyle |
| Secondary category | Social Networking |
| Content rights | "Does not contain, show, or access third-party content" **değil** → kullanıcılar fotoğraf yüklüyor; "Yes, I have the rights" seçilir |
| Price | Free. İleride **Hora Pro** aboneliği (uygulama içi satın alma) gelecek, aşağıdaki "Uygulama içi satın alma" bölümüne bak |
| Privacy Policy URL | https://hora.wristshelf.workers.dev/privacy/ |
| Support URL | https://hora.wristshelf.workers.dev/support/ |
| Terms (EULA) | Description'ın sonundaki link yeterli; ayrıca "License Agreement" alanına aynı Terms linki konulabilir |
| Copyright | `© 2026 Berk Koray Ulaş` |

---

## English (U.S.)

### Subtitle (30)
```
Your watch collector's shelf
```

### Promotional Text (170) — inceleme gerektirmeden her zaman değiştirilebilir
```
Photograph your watch, let Hora recognise it, and put it on your shelf. Follow collectors, discover real references and track what your collection is worth.
```

### Keywords (100) — virgülle, boşluksuz; isim/subtitle'daki kelimeler tekrar edilmez
```
horology,wristwatch,chronograph,timepiece,luxury,wishlist,portfolio,identify,vintage,diver,wis
```

### Description (4000)
```
Hora is a collector's shelf, not a catalog. Every watch here belongs to someone who photographed it.

PHOTOGRAPH IT, SHELVE IT
Snap a wrist shot or a box shot and Hora identifies the watch for you: brand, model and reference. No photo, no shelf. That's the whole rule.

YOUR COLLECTION, ORGANISED
• Keep purchase date, price, condition, warranty, box and papers in one place
• Group watches into your own collections with custom covers
• See an estimated value of your collection and how it changes over time
• Keep a wishlist with priorities and target prices
• Everything is private by default. You decide what to share

A COMMUNITY OF REAL COLLECTORS
• Follow collectors and browse their shelves
• Like, comment and review the watches you know
• Discover new references from real wrists, not marketing photos
• Join Rooms to talk about a brand, a style or your local scene, or create a private Room with an invite code

BUILT FOR ENTHUSIASTS
• A dark, distraction-free design made for watch photography
• Notifications for follows, likes, comments and Room activity
• Report and block tools to keep the community respectful
• No ads, no tracking

Whether you own one watch or fifty, Hora is where your collection lives.

Terms of Use: https://hora.wristshelf.workers.dev/terms/
Privacy Policy: https://hora.wristshelf.workers.dev/privacy/
```

### What's New (ilk sürümde gerekmez; sonraki sürümler için örnek)
```
Bug fixes and performance improvements.
```

---

## Turkish (Türkçe)

### Subtitle (30)
```
Saat koleksiyonun, tek rafta
```

### Promotional Text (170)
```
Saatini fotoğrafla, Hora tanısın ve rafına eklesin. Koleksiyonerleri takip et, gerçek referansları keşfet, koleksiyonunun değerini izle.
```

### Keywords (100)
```
saat,kol saati,koleksiyon,kronograf,lüks saat,istek listesi,portföy,vintage,dalış saati,saatçi
```

### Description (4000)
```
Hora bir katalog değil, bir koleksiyoner rafı. Buradaki her saat, onu fotoğraflayan birine ait.

FOTOĞRAFLA, RAFA KOY
Bileğindeki ya da kutusundaki saatin fotoğrafını çek; Hora markayı, modeli ve referansı senin için bulsun. Fotoğraf yoksa raf da yok. Tek kural bu.

KOLEKSİYONUN, DÜZENLİ
• Alış tarihi, fiyat, kondisyon, garanti, kutu ve belgeler tek yerde
• Saatlerini kendi kapak fotoğraflarınla koleksiyonlara ayır
• Koleksiyonunun tahmini değerini ve zaman içindeki değişimini gör
• Öncelik ve hedef fiyatla istek listeni tut
• Her şey varsayılan olarak gizli. Neyi paylaşacağına sen karar verirsin

GERÇEK KOLEKSİYONERLERDEN BİR TOPLULUK
• Koleksiyonerleri takip et, raflarına göz at
• Bildiğin saatleri beğen, yorumla, değerlendir
• Yeni referansları reklam fotoğraflarından değil, gerçek bileklerden keşfet
• Bir marka, bir tarz ya da şehrindeki saat sohbeti için Odalara katıl ya da davet koduyla özel Oda kur

TUTKUNLAR İÇİN
• Saat fotoğrafı için tasarlanmış, sade ve koyu bir arayüz
• Takip, beğeni, yorum ve Oda bildirimleri
• Topluluğu saygılı tutmak için şikayet ve engelleme araçları
• Reklam yok, takip yok

Tek saatin de olsa elli saatin de, koleksiyonunun yeri Hora.

Kullanım Koşulları: https://hora.wristshelf.workers.dev/terms/
Gizlilik Politikası: https://hora.wristshelf.workers.dev/privacy/
```

---

## App Privacy (Data Types)

"Do you or your third-party partners collect data from this app?" → **Yes**.
Tracking: **No** (reklam, reklam kimliği ve üçüncü taraf analitik yok).

| Data type | Kullanım amacı | Linked to user | Tracking |
|---|---|---|---|
| Contact Info → Email Address | App Functionality | Yes | No |
| User Content → Photos or Videos | App Functionality | Yes | No |
| User Content → Other User Content (gönderi, yorum, değerlendirme, bio, konum metni, koleksiyon detayları) | App Functionality | Yes | No |
| Identifiers → User ID (kullanıcı adı / hesap ID) | App Functionality | Yes | No |
| Identifiers → Device ID | **İşaretlenmez**: push token, Apple'ın tanımında "Device ID" sayılmaz | — | — |

İşaretlenMEYENLER: Location (GPS kullanılmıyor, kullanıcı elle yazıyor), Financial Info, Health, Contacts, Browsing/Search History, Usage Data, Diagnostics, Purchases.

---

## Age Rating

Anket cevapları (diğer her şey **None / No**):
- User-Generated Content: **Yes**
- Messaging and Chat: **Yes** (yorumlar ve Odalar)
- Unrestricted Web Access: **No**
- Gambling / Contests: **No**

Beklenen sonuç: **13+** (gizlilik politikası da 13 yaş altını kapsam dışı tutuyor).

---

## App Review Information

- **Sign-in required:** ✅ Demo hesabın e-posta + şifresi (içinde birkaç saat, bir gönderi ve bir Oda olsun)
- **Contact:** ad, telefon, horawatchapp@gmail.com
- **Notes** (kopyala-yapıştır):
```
Hora is a social app for watch collectors. A demo account is provided above; it already has a few watches, a post and a Room.

Key flows:
- Add a watch: Collection tab > "+" > take or choose a photo. The watch is identified automatically.
- Watch identification sends only the chosen photo to a third-party AI service (DeepSeek) through our server. The app asks for the user's explicit consent before the first photo is sent and links to the privacy policy.

User-generated content safeguards (Guideline 1.2):
- Users must accept the Terms of Use, which prohibit objectionable content.
- Posted text is filtered automatically against a list of offensive terms.
- Every post, photo, comment and user can be reported from its "..." menu; reports are reviewed by us within 24 hours.
- Users can block other users (Settings > Blocked users manages the list); blocked users' content is hidden immediately.

Account deletion (Guideline 5.1.1(v)): Settings > Delete account.
```

> Notlardaki her iddia uygulamada ve Terms/Support sayfalarında karşılığı olan şeyler (kayıtta Terms kabulü, ··· → Report, 24 saat inceleme sözü, Settings → Blocked users / Delete account). Bunlardan biri değişirse notu da güncelle.

---

## Uygulama içi satın alma (Hora Pro, ileride)

Altyapı hazır: RevenueCat SDK (`react-native-purchases`) binary'de, `src/services/purchases.ts`. `EXPO_PUBLIC_REVENUECAT_IOS_KEY` tanımlanana kadar kapalı.

Açarken yapılacaklar:
1. **Paid Apps Agreement**: App Store Connect → Business → banka + vergi bilgileri (bunu sen doldurmalısın). Bu olmadan IAP çalışmaz.
2. **Subscription Group** "Hora Pro" → ürünler, örn. `hora_pro_monthly`, `hora_pro_yearly`. Her birine fiyat, görünen ad, açıklama ve **inceleme ekran görüntüsü** (paywall'ın görüntüsü).
3. **RevenueCat**: proje + iOS app, App Store Connect API key / In-App Purchase key bağla, entitlement `pro`, offering `default`.
4. RevenueCat **public iOS SDK key**'ini EAS'e ekle:
   `npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_REVENUECAT_IOS_KEY --value <appl_...> --visibility plaintext`
5. Paywall ekranı: fiyat, süre, otomatik yenileme açıklaması, **Restore Purchases** butonu, Terms + Privacy linkleri (Apple'ın 3.1.2 kuralı).
6. **İlk abonelik ürünleri bir uygulama sürümüyle birlikte incelemeye gönderilmek zorunda.** Version sayfasında "In-App Purchases and Subscriptions" bölümünden ürünleri seç. Yani paywall'ın ilk açılışı OTA ile değil, normal incelemeyle olur. Sonraki fiyat/metin değişiklikleri incelemesiz.
7. App Privacy anketine **Purchases → Purchase History** (App Functionality, linked) eklenir. Description'ın sonuna abonelik bilgisi eklenir.

---

## Ekran görüntüleri

- Zorunlu boyut: **6.9" iPhone** — 1320 × 2868 (veya 1290 × 2796). En az 3, en fazla 10.
- iPad gerekmez (`supportsTablet: false`).
- Önerilen sıra:
  1. Ana sayfa / akış — "Your shelf. Real collectors."
  2. Fotoğrafla saat ekleme / tanıma sonucu — "Photograph it. Hora knows it."
  3. Koleksiyon + tahmini değer — "Your collection, organised."
  4. Saat detay sayfası (değerlendirme, topluluk fotoğrafları)
  5. Odalar — "Talk watches in Rooms."
  6. Profil / takip
- Demo hesapla, gerçek görünen saatlerle çekilir. Placeholder, "lorem ipsum" ya da test verisi görünmemeli.
