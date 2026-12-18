# Pandacha ☁️🔥👻

Kompyuter ekranida yashaydigan kichik AI do'st. U ekran bo'ylab yuradi, kayfiyati o'zgaradi va savollaringizga javob beradi, ekraningizdagi narsalar haqida ham. Windows va macOS uchun.

## Kun rejasi (orolchada)

- **Ob-havo:** hozirgi harorat, havo holati va kunning eng issiq/sovuq darajasi. Ma'lumot Open-Meteo'dan olinadi, kalit kerak emas.
- **Namoz vaqtlari:**
  - Beshta vaqt va quyosh chiqishi ko'rsatiladi, keyingi namoz ajratib ko'rsatiladi.
  - Namozdan 10 daqiqa oldin personaj eslatadi.
  - Vaqtlar islomapi.uz'dan (O'zbekiston hududlari) olinadi. Sayt javob bermasa yoki shahar boshqa joyda bo'lsa, kompyuterda hisoblanadi: Bomdod va Xufton 15°, Asr Hanafiy mazhabi bo'yicha. Bunda bir necha daqiqa farq bo'lishi mumkin.
- **Kalendar:**
  - Sozlamalarga kalendaringizning maxfiy iCal (.ics) havolasini qo'yasiz (Google Calendar yoki Outlook). Shunda orolchada bugungi va ertangi uchrashuvlar chiqadi.
  - Uchrashuvdan 10 daqiqa oldin va boshlanganda personaj aytadi.
  - Takrorlanadigan uchrashuvlardan faqat har kungi va har haftalikilari hisobga olinadi.
- **Yoqish/o'chirish:** Sozlamalar → Kun rejasi bo'limida namoz vaqtlari, namoz eslatmasi va ob-havoni alohida yoqib-o'chirsa bo'ladi.
- **Fokus taymeri:**
  - Orolchadagi 🎯 tugmasi bilan ishga tushadi (sukut bo'yicha 25 daqiqa). Yig'iq orolchada qolgan vaqt ko'rinib turadi.
  - Fokus paytida personaj hazil qilmaydi.
  - YouTube, Telegram, Instagram kabi dasturlar ochilsa, "Hozir fokus vaqti-ku!" deb eslatadi.
  - Oxirida necha marta chalg'iganingizni aytib, dam olishni taklif qiladi.

## Arvohcha 👻

Uchinchi personaj: kichkina, yarim shaffof arvoh. U yerga tegmaydi: havoda suzib, tebranib turadi, etagi to'lqinlanadi, qo'llari silkinadi.
- **Xarakteri:** uyatchan, lekin sho'x. "Buu!" deb qo'rqitgan bo'ladi, aslida esa umuman qo'rqinchli emas.
- **Kayfiyatlari:**
  - Xafa bo'lsa, xiralashib ko'rinmay boradi. Arazlasa, deyarli shaffof bo'lib qoladi.
  - Jahli chiqsa, binafsha rangga kiradi va qo'llarini ko'taradi. Uxlasa, juda xira bo'ladi.
- **Tanlash:** tray menyusidan yoki Sozlamalar → Personaj bo'limidan.

![Arvohcha kayfiyatlari](assets/arvohcha.png)

## Hamroh (NotchIsland'dagi Bulutcha kabi)

- **Ushlab olish va uloqtirish:** personajni sichqoncha bilan ushlab sudrasangiz osilib keladi ("Qo'ying meni!"). Tez silkitib qo'yib yuborsangiz, ekran bo'ylab uchadi, devorlardan qaytadi va pastga tushadi. Qattiq tushsa "Voy, qattiq tushdim!" deydi.
- **Qitiqlash:** sichqonchani ustida tez-tez silkitsangiz, kuladi.
- **Ekranga qarab hazil:** har 7–14 daqiqada qaysi dasturda nima qilayotganingizga qarab bitta qisqa hazil yoki dalda aytadi (AI). Sozlamalarda o'chirsa bo'ladi. Oynaning rasmiga qarashi ham alohida yoqiladi, bu sukut bo'yicha o'chiq. Kuniga ko'pi bilan 40 ta AI so'rovi yuboriladi.
- **Ishlagan vaqt:** qaysi dasturda qancha faol ishlaganingizni hisoblaydi. Bu faqat shu kompyuterda saqlanadi (`companion.json`, 14 kunlik).
- **Kun xulosasi:** soat 18:00 dan keyin kuniga bir marta kun haqida qisqa xulosa aytadi: bugun nima bo'ldi, eng ko'p vaqt ketgan dasturlar, yutuqlar va ertaga birinchi navbatda nima qilish kerak.
- **Ovoz:**
  - Windows'da chat oynasida 🎤 tugmasi bor. Gapirsangiz, Windows'ning o'z nutqni tanish tizimi orqali matnga aylanadi. Bu tizim rus va ingliz tilini taniydi, o'zbek tilini tanimaydi.
  - "Javoblarni ovoz chiqarib o'qisin" yoqilsa, javoblar ovoz bilan o'qiladi.

## Orolcha (NotchIsland'dagi notch o'rniga)

Ekran tepasining o'rtasida qora orolcha turadi:
- **Yig'iq holatda:** soat, musiqa chalinayotgan bo'lsa to'lqin va muqova, aks holda batareya.
- **Sichqoncha ustiga kelsa kengayadi:** katta soat va sana, batareya, hozir nima chalinayotgani (muqova, nomi, ijrochi, vaqt chizig'i, ⏮ ⏯ ⏭) va qo'shiq matni qo'shiq bilan sinxron (lrclib.net).
- **Windows'da musiqa:** Windows media tizimidan olinadi, ya'ni Spotify, brauzerdagi Yandex Music/YouTube va boshqa pleyerlarni ko'radi. To'lqin kompyuter chalayotgan tovush darajasiga mos tebranadi (hech narsa yozib olinmaydi).
- **Sozlamalar → Orolcha:** yoqish/o'chirish, qo'shiq matni, soniyalar.

## Personajlar

Sozlamalardan istalganini tanlaysiz. Ikkalasi ham NotchIsland'dagi bulutcha o'lchamida (~45 px), kattaligini sozlamalardan o'zgartirish mumkin.

| | Bulutcha | Uchqun |
|---|---|---|
| Ko'rinishi | Moviy, yaltiroq jele bulutcha (NotchIsland'dagi) | Kichkina tirik olovcha: lipillaydi, uchqun sochadi |
| Xarakteri | Yumshoq, mehribon, dam olishingiz haqida qayg'uradi | Sho'x, qiziquvchan, tez alangalanadi |
| Ko'p ursangiz | Xafa bo'ladi, keyin arazlaydi | Jahli chiqib qizarib alangalanadi, keyin arazlaydi |
| Xafa bo'lsa | Ko'zlari osiladi, rangi xiralashadi | Olovi pasayib, so'nib qoladi |

## Nimalar qiladi

- **Urilsa javob beradi.** Har chertishda siqilib, ko'zini qisadi, yon tomonga uchib ketadi va gapiradi:
  - avval "Voy!", "Ayy!";
  - yana ursangiz "Urmang!", "Og'riydi-ku…", boshi ustida yulduzchalar aylanadi;
  - keyin "Sizdan xafaman 😢" deb xafa bo'ladi;
  - oxiri arazlaydi (Bulutcha) yoki jahli chiqadi (Uchqun).
  - Urishlarni ~8 soniyada unutadi.
- **Silasangiz kechiradi.** Sichqonchani uning ustida sekin u yoq-bu yoqqa yurgizsangiz, "Hi-hi, qitiq!" deb xursand bo'ladi va xafaligi o'tadi.
- **Ekran bo'ylab yuradi.** Vaqti-vaqti bilan pastki chetda yuradi. Sudrab istagan joyga qo'yish mumkin.
- **Kayfiyati bor:** xursand, xafa, arazlagan, jahli chiqqan, o'ylayotgan, uxlagan.
  - E'tiborsiz qolsa xafa bo'ladi, keyin arazlaydi.
  - Kompyuterdan uzoqlashsangiz uxlab qoladi; qaytsangiz cho'chib uyg'onadi (uxlab yotganda ursangiz "Voy! Uxlab yotgan edim-ku!").
  - Kechasi yoki uzoq ishlaganingizda dam olishni eslatadi.
- **Ko'zi sichqonchani kuzatadi,** yozayotganingizni sezadi, kun oxirida charchaydi.
- **AI bilan gaplashadi.** Ikki marta bossangiz chat ochiladi. Javoblari qisqa, personaj xarakterida va kayfiyatiga mos chiqadi (o'zbek, rus, ingliz).
- **Ekran haqida savol.** Chatdagi 🖥 tugmasini yoqib so'rasangiz, ekraningizni ko'rib javob beradi. Surat faqat shu savol bilan yuboriladi va saqlanmaydi; sozlamalardan o'chirish mumkin.
- **Trey/menyu ikonkasi:** personajni almashtirish, yashirish, sozlamalar, chiqish.
- **Avtomatik ishga tushish** (sozlamalarda yoqiladi).

## Boshqarish

| Harakat | Natija |
|---|---|
| Bir marta bosish | Uradi — u "Voy!" deydi |
| Ikki marta bosish | Chatni ochadi / yopadi |
| Ustida sichqonchani sekin yurgizish | Silaydi — kechiradi |
| Sudrash | Boshqa joyga ko'chiradi |
| O'ng tugma | Sozlamalar |
| Esc | Chatni yopadi |

## AI ulash

AI uchun ikki xil xizmatdan birini tanlaysiz (Sozlamalar → AI → Model):

- **Google Gemini (bepul tarifi bor, standart):** [aistudio.google.com](https://aistudio.google.com) saytida "Get API key" bosib bepul kalit oling va Sozlamalardagi "Gemini API kaliti" maydoniga kiriting. Bepul tarifda kunlik so'rov limiti bor; limit tugasa personaj "Bugungi bepul limit tugadi" deydi. Google bepul tarifdagi so'rovlarni o'z mahsulotlarini yaxshilash uchun ishlatishi mumkin, shuning uchun ekran rasmini yuborishda ehtiyot bo'ling.
- **Anthropic Claude (pullik):** quyidagicha ulanadi.

Claude uchun ikki yo'l bor:

1. **Sozlamalarda kalit:** Sozlamalar → AI → "API kalit" maydoniga kalitni kiriting. Kalitni [platform.claude.com](https://platform.claude.com) Console'da olasiz. U faqat sizning kompyuteringizdagi sozlamalar faylida saqlanadi.
2. **`ant auth login`** (dasturchilar uchun): terminalda Claude Console'ga kirsangiz, kalit kiritmasdan ham ishlaydi. Ikkinchi variant sifatida `ANTHROPIC_API_KEY` muhit o'zgaruvchisini o'rnatish ham mumkin.

- Claude modellari: Opus 5.5 (eng aqlli). Sozlamalarda Sonnet 5.5 yoki arzonroq Haiku 5.5 ni tanlash mumkin.
- Server tomonidagi fallback yoqilgan: model so'rovni rad etsa, javobni boshqa model avtomatik beradi.

## Ishga tushirish (dasturchilar uchun)

Kerak bo'ladi: Node.js 20+ va Rust (`rustup`). Windows'da qo'shimcha ravishda Visual Studio C++ Build Tools va WebView2 kerak (Windows 11 da WebView2 tayyor turadi).

```bash
npm install
npm run tauri dev          # sinov rejimida ishga tushirish
npm run tauri build        # o'rnatuvchi fayl yasash
```

Natijalar:
- Windows: `src-tauri/target/release/bundle/msi/*.msi` va `nsis/*.exe`
- macOS: `src-tauri/target/release/bundle/dmg/*.dmg`

Faqat ko'rinishni brauzerda tekshirish uchun `npm run dev` ni ishga tushirib, `http://localhost:5173/?character=spark&clip=sad` manzilini oching. `character` qiymatlari: blob, spark. `clip` qiymatlari: laugh, sad, angry, sulk, sleep, hit, think. Konsolda `__pet.hit(1)` urishni sinaydi.

### Windows o'rnatuvchisini GitHub'da yig'ish

`.github/workflows/build.yml` Windows (.msi va .exe) hamda macOS (.dmg) uchun avtomatik yig'adi:

- Loyihani GitHub'ga yuklang, so'ng Actions → build → **Run workflow** tugmasini bosing.
- Yoki `v0.1.0` kabi teg qo'ying: shunda o'rnatuvchilar biriktirilgan qoralama reliz yaratiladi.

## Bilib qo'ying

- **Imzo yo'q.** Dastur hali raqamli imzolanmagan. Shuning uchun Windows birinchi ishga tushirishda "Windows protected your PC" (SmartScreen) oynasini ko'rsatadi: "More info" → "Run anyway" ni bosing. macOS'da esa ilovani o'ng tugma → Open orqali oching.
- **Faqat vaqt kuzatiladi.** Dastur oxirgi harakatdan beri qancha vaqt o'tganini biladi, xolos. Qaysi tugmalar bosilganini u o'qimaydi.
- **macOS'dagi ruxsat.** Ekran haqida savol berish uchun macOS'da "Screen Recording" ruxsati so'raladi.

## Loyiha tuzilmasi

```
src/pet/        personajlar (Three.js), miya, kayfiyat, chat
src/settings/   sozlamalar oynasi
src-tauri/src/  Rust: oyna, trey, sozlamalar, AI (ai.rs), ekran surati va bo'sh vaqt (sys.rs)
```
