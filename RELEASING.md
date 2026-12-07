# Yayın prosedürü (iOS)

Hora, Expo EAS ile build alınıp App Store Connect'e gönderiliyor. Mağaza metinleri, gizlilik anketi ve inceleme notları: [store/app-store-listing.md](store/app-store-listing.md).

## Önemli bilgiler

| | |
|---|---|
| EAS hesabı / proje | `ulasch` / `wristshelf` |
| Bundle ID | `com.wristshelf.app` |
| Apple Team | V5P6AQ7Q5F |
| Sürüm (marketing) | `app.json` → `expo.version` (elle artırılır) |
| Build numarası | EAS'te uzaktan tutulur (`appVersionSource: remote`), her production build'de **otomatik** artar |
| Env değişkenleri | EAS "production" ortamında: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Lokal `.env` build'e **gitmez** |
| OTA güncelleme | EAS Update (`expo-updates`), production build'ler `production` kanalını dinler. **Build 4'ten itibaren** geçerli (build 3'te yok) |
| Runtime version | `fingerprint`: native taraf değişirse otomatik olarak yeni runtime oluşur, eski binary'lere uyumsuz OTA gitmez |
| Uygulama içi satın alma | RevenueCat altyapısı kurulu, şimdilik kapalı. Açma adımları: [store/app-store-listing.md](store/app-store-listing.md) |

`ios/` ve `android/` klasörleri git'te değil; EAS her build'de `app.json`'dan yeniden üretir. Native ayar (izin metni, plugin, Info.plist) değişikliği **`app.json`'da** yapılır.

---

## 1. Yayın öncesi kontrol

```bash
npm run typecheck
```

```bash
npm run lint
```

- [ ] Değişiklikler commit'lendi (EAS build, commit'i kayda geçiriyor)
- [ ] Supabase migration'ları canlı veritabanına uygulandı (elle uygulanıyor; build bunu yapmaz)
- [ ] Edge function değiştiyse deploy edildi (`delete-account`, `identify-watch`, `push-notify`, `username-sign-in`)
- [ ] Yeni bir izin / üçüncü taraf servis eklendiyse gizlilik politikası (legal-site) ve App Privacy anketi güncellendi
- [ ] Yeni sürümse `app.json` → `version` artırıldı (örn. `1.0.0` → `1.0.1`). Aynı sürüme sadece yeni build eklemek için artırmaya gerek yok

## 2. Build + TestFlight'a gönderim

```bash
npx eas-cli@latest build --platform ios --profile production --auto-submit
```

- Apple girişi sorulursa: Evet → Apple ID (Keychain'den şifre gelir) → 2FA.
- Sertifika / provisioning / push key sorularına: mevcut olanı kullan ya da oluştur → Evet.
- Build ~10 dk sürer. Ardından gönderim **ücretsiz plan kuyruğuna** girer; bekleme 1 saati bulabilir. Normal.
- Durum: https://expo.dev/accounts/ulasch/projects/wristshelf/submissions

**Terminalde `getaddrinfo ENOTFOUND api.expo.dev` hatası** → internet koptu, sadece takip durdu; build ve gönderim sunucuda devam eder. Yukarıdaki sayfadan kontrol et.

**Gönderim hiç oluşmadıysa / başarısızsa**, aynı build'i tekrar gönder (yeniden build almadan):

```bash
npx eas-cli@latest build:list --platform ios --limit 3
```

```bash
npx eas-cli@latest submit --platform ios --id <BUILD_ID>
```

**Hızlı yol:** Kuyrukta beklemek istemezsen build sayfasından `.ipa`'yı indir, Apple'ın **Transporter** uygulamasıyla yükle, EAS'teki gönderimi iptal et.

## 3. TestFlight

App Store Connect → Hora → **TestFlight**. Build 10–30 dk "Processing"de kalır.

- **Internal grup** (ekip, App Store Connect kullanıcısı olanlar): build eklenince anında test eder, inceleme yok.
- **External grup "Beta"** (herkes, public link): build'i gruba ekle → "What to Test" yaz → **Submit for Review**.
  - İlk build için Beta App Review birkaç saat – 1 gün sürer. Sonrakiler genelde anında geçer.
  - "Ready to Submit" = henüz gönderilmedi. "Waiting for Review" = sırada. "Testing" = açık.
  - Public link "yeni tester kabul etmiyor" diyorsa build henüz "Testing" değildir ya da tester limiti dolmuştur.
- Build'ler **90 gün** sonra TestFlight'ta expire olur.

## 4. App Store'a yayın

App Store Connect → Hora → **Distribution** → sol üstte sürüm (örn. 1.0.0).

1. Metinler, ekran görüntüleri, anahtar kelimeler → `store/app-store-listing.md`'den (ilk sürümde bir kez; sonraki sürümlerde sadece **What's New**).
2. **Build** bölümünde **(+)** → TestFlight'ta test edilmiş build'i seç.
3. **App Review Information**: demo hesap + notlar (dosyada hazır). Demo hesabın şifresini değiştirme, hesabı silme.
4. **Version Release**: "Manually release" önerilir — onay gelince yayını sen başlatırsın.
5. Sağ üstte **Add for Review → Submit**.
6. İnceleme genelde 24–48 saat. Onaylanınca **Release This Version**.

İlk sürümde ayrıca (bir kez): App Information (kategori, yaş derecelendirmesi, content rights), App Privacy anketi, Pricing (Free).

## 5. Reddedilirse

- App Store Connect → **App Review** mesajını oku; Resolution Center'dan cevap verilebilir.
- Sadece metadata sorunuysa (açıklama, ekran görüntüsü, notlar) yeni build gerekmez: düzelt → tekrar Submit.
- Kod sorunuysa: düzelt → 2. adımdan yeni build → sürüme yeni build'i seç → tekrar Submit.

## 6. Yayından sonra: OTA mı, yeni build mi?

**Sadece JS/TS, görsel ya da metin değiştiyse → OTA (inceleme yok, dakikalar içinde):**

```bash
npx eas-cli@latest update --channel production --message "Kısa açıklama"
```

Kullanıcılar güncellemeyi uygulamayı bir sonraki açışta indirir, ondan sonraki açılışta görür.

Önce kendin denemek istersen aynı komutu `--channel preview` ile çalıştırıp preview build'de test edebilirsin.

**Geri almak (OTA bir şeyi bozduysa):**

```bash
npx eas-cli@latest update:rollback
```

**Şunlardan biri değiştiyse → yeni build + App Store incelemesi şart:**
- Yeni npm paketi native kod içeriyorsa (çoğu `expo-*`, `react-native-*`)
- `app.json`'da izinler, plugin'ler, ikon, splash, bundle ayarları
- Expo SDK yükseltmesi
- İlk kez uygulama içi satın alma ürünü açmak

Emin değilsen: `fingerprint` politikası sayesinde native değişiklik varsa OTA o binary'ye zaten gitmez. Yeni build alıp `version`'ı artır.

**Apple kuralı (2.5.2 / 3.3.1):** OTA ile hata düzeltme, metin, tasarım ve küçük özellikler serbest. Uygulamanın amacını değiştiren büyük özellikleri ya da incelemeden kaçırılan içerikleri OTA ile göndermek yasak, hesabın kapatılmasına kadar gidebilir.

**Yeni build gerektiğinde:** `version` artır (1.0.1) → 2. adımdan itibaren tekrarla.
- Promotional Text inceleme gerektirmeden istenildiği zaman değiştirilebilir.
- Şikayetleri (reports) 24 saat içinde incele; bu söz Terms, Support sayfası ve inceleme notlarında var.
