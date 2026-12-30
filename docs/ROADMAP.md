# LEO: audit va yo‘l xaritasi

- Mahsulot: LEO, shaxsiy bilim va o‘rganish platformasi ("Learn. Organize. Grow.")
- Jonli sayt: https://leo-platform-orpin.vercel.app
- Tekshirilgan kod: `origin/main`, `8e8a607`. Avtomatik testlar `d794c41` da ishga tushirildi; keyingi `8e8a607` faqat landing rasmlarini o‘zgartirgan.
- Sana: 2026-yil 27-dekabr, 15:45 (Toshkent vaqti, UTC+5)
- Bosqich: faqat 1-bosqich. Kod o‘zgartirilmadi.

## Qisqa xulosa

LEO’ning asosiy oqimi ishlaydi: ro‘yxatdan o‘tish, yozuvlar, kutubxonalar, fayllar, qidiruv, AI yordamchi va ovozdan matn. `docs/LIVE_REPORT.md` dagi yaroqsiz `AI_API_KEY` muammosi endi kuzatilmadi: jonli saytda AI javobi, embedding va transkripsiya 200 qaytardi.

Eng shoshilinch muammolar:

1. Yozuv sahifasi ochiq turganda `POST /api/dashboard/recent` so‘rovi to‘xtovsiz takrorlanadi.
2. Kitob eksporti kirill yoki o‘zbekcha `‘` belgisi bo‘lgan matnda 500 xato beradi.
3. 100 tadan ortiq yozuv interfeysda ko‘rinmaydi va ochilmaydi; kutubxonasi o‘chirilgan yozuvni saqlab bo‘lmaydi.
4. Kitob studiyasida matn yo‘qolishi yoki so‘rovsiz almashishi mumkin.
5. Kirish urinishlari va Kitob studiyasidagi AI chaqiruvlari cheklanmagan.

## Tekshiruv usuli

- **Kod:** backend va frontend manba kodi o‘qildi.
- **Avtomatik testlar:** 96 ta backend testi, 32 ta Playwright testi, ESLint va frontend yig‘ilishi o‘tdi.
- **Mahalliy:** PostgreSQL 16 + pgvector, Redis, FastAPI va Next.js ishlab chiqarish yig‘ilishi. Ovoz va Telegram uchun `frontend/e2e/speech-stub.mjs` ishlatildi. Brauzer tekshiruvi Playwright Chromium’da 1440×900 va 360×740 o‘lchamlarda, o‘zbek tilida o‘tkazildi.
- **Jonli:** bitta sinov hisobi bilan API va brauzer tekshirildi. Yaratilgan yozuv, kutubxona, kitob va fayllar o‘chirildi. Hisob va ikki AI suhbati qoldi, chunki ularni o‘chirish imkoni yo‘q.

## Hozir bajarilayotgan ishlar

Bu ishlar yo‘l xaritasida qayta rejalashtirilmaydi va bog‘liqlik sifatida hisobga olinadi.

| Ish | Holat | Yo‘l xaritasiga ta’siri |
| --- | --- | --- |
| Landing sahifasini yangilash | Birinchi natija `origin/main` da (`49722b7`, `8e8a607`), ish davom etmoqda | Landing alohida qayta ishlanmaydi. Yangi logotip va harakat uslubi ilovaga o‘tkaziladi. `frontend/app/globals.css` va `frontend/locales/*.ts` umumiy fayllar. |
| Umumiy kutubxonalar | Qurilmoqda | Shaxsiy, tanlangan va ommaviy ko‘rinish, taklif havolalari, ko‘ruvchi va tahrirlovchi rollari, layk va xatcho‘plar, Explore sahifasi, shikoyat va bloklash, yagona ruxsat funksiyasi. Kutubxona, yozuv, fayl, qidiruv, AI va eksportga tegishli ishlar shu ruxsat funksiyasidan foydalanadi. |
| Onboarding’da maqsad tanlash | Navbatda, umumiy kutubxonalardan keyin | "Shaxsiy xotiralar", "O‘qish" yoki "Ikkalasi" tanlovi bosh sahifa va asosiy kutubxonani belgilaydi. Bosh sahifa, tez yozish va kundalik ishlari shu tanlovga tayanadi. |

## 1. Audit jadvali

Holatlar: **works** (ishlaydi), **partial** (qisman), **mockup** (maket), **missing** (yo‘q), **broken** (buzilgan), **not tested** (tekshirilmagan).

| Funksiya | Holat | Kuzatilgan holat | Fayllar | Qanday tekshirildi |
| --- | --- | --- | --- | --- |
| Ro‘yxatdan o‘tish, kirish, chiqish | works | Hisob yaratiladi, sessiya saqlanadi, refresh token almashadi, chiqishda token bekor qilinadi. | `backend/app/api/auth.py`, `frontend/components/auth/auth-card.tsx`, `frontend/lib/client.ts` | Kod, `backend/tests/test_auth.py`, `frontend/e2e/auth-dashboard.spec.ts`, jonli API |
| Parolni tiklash | missing | `POST /api/auth/forgot-password` va `POST /api/auth/reset-password` doim 503 qaytaradi. Kirish sahifasida havola yo‘q. SMTP sozlamalari ishlatilmaydi. | `backend/app/api/auth.py`, `frontend/app/forgot-password/page.tsx`, `frontend/app/reset-password/page.tsx` | Kod, mahalliy API |
| Google orqali kirish | mockup | Tugma faqat xabar ko‘rsatadi. `POST /api/auth/google` doim 503. | `backend/app/api/auth.py`, `frontend/components/auth/auth-card.tsx` | Kod, mahalliy API, jonli `/api/health` |
| Onboarding | partial | 5 qadam ishlaydi. Tanlangan maqsadlar (`uses`) hech qayerda ishlatilmaydi. Taklif qilinadigan kutubxona nomlari faqat inglizcha. O‘zbek tilida ro‘yxatdan o‘tilsa, onboarding inglizchaga qaytadi. | `frontend/app/onboarding/client-page.tsx`, `frontend/components/providers/app-provider.tsx`, `backend/app/api/auth.py` | Kod, mahalliy brauzer, jonli API |
| Bosh sahifa | partial | Vidjetlar va ularni yashirish ishlaydi. Jonli saytda salomlashuv rasmi yuklanmaydi (`/_next/image` 404). AI vidjeti kalit bo‘lsa ham "AI kaliti sozlanmagan" deb yozadi. Tez yozish maydonida Enter ishlamaydi. Salomlashuv ikki marta chiqadi. | `frontend/app/(app)/dashboard/client-page.tsx`, `backend/app/api/dashboard.py` | Kod, mahalliy va jonli brauzer |
| Tez yozish | works | Sarlavhadagi oyna va bosh sahifa maydoni yozuvni Inbox’ga saqlaydi. Kutubxona tanlash yo‘q. | `frontend/components/layout/app-shell.tsx`, `frontend/app/(app)/dashboard/client-page.tsx` | Kod, mahalliy brauzer |
| Yozuvlar CRUD | partial | Yaratish, tahrirlash, sevimli qilish va o‘chirish ishlaydi. Faqat oxirgi 100 yozuv yuklanadi. Kutubxonasi o‘chirilgan yozuvni saqlash 422 beradi. To‘plamdagi yozuvni muharrirdan boshqa kutubxonaga ko‘chirish 400 beradi. | `backend/app/api/thoughts.py`, `frontend/components/notes/note-editor.tsx`, `frontend/app/(app)/knowledge/client-page.tsx`, `frontend/components/providers/app-provider.tsx` | Kod, `backend/tests/test_crud.py`, mahalliy brauzer va API, jonli API |
| Yozuvni ko‘rish tarixi | broken | Yozuv ochilganda `POST /api/dashboard/recent` cheksiz yuboriladi: mahalliyda 3 soniyada 473 ta so‘rov. | `frontend/app/(app)/knowledge/[id]/client-page.tsx`, `frontend/components/providers/app-provider.tsx` | Kod, mahalliy brauzer, jonli brauzerda so‘rovni ushlab qolish |
| Xotiralar, sevimlilar, yaqinda ko‘rilganlar | partial | Ro‘yxatlar ishlaydi. Xotira oddiy yozuv turi, sana bo‘yicha guruhlash yo‘q. Yaqinda ko‘rilganlarda tur inglizcha chiqadi va o‘chirilgan obyektlar qoladi. | `frontend/app/(app)/memories/client-page.tsx`, `frontend/app/(app)/favorites/client-page.tsx`, `frontend/app/(app)/recent/client-page.tsx` | Kod, mahalliy brauzer |
| Kutubxonalar CRUD | partial | Yaratish, tahrirlash, sevimli qilish, o‘chirish va yozuv ko‘chirish ishlaydi. Belgi oddiy matn maydoni va ko‘rsatilmaydi. Rang tanlanmaydi. "Yashirin" ko‘rinish amalda shaxsiy bilan bir xil. | `backend/app/api/libraries.py`, `frontend/app/(app)/libraries/client-page.tsx`, `frontend/app/(app)/libraries/[id]/client-page.tsx` | Kod, mahalliy brauzer va API |
| To‘plamlar | partial | API’da to‘liq CRUD bor. Interfeysda faqat yaratish mumkin; ochish, yozuv qo‘shish, nomini o‘zgartirish va o‘chirish yo‘q. | `backend/app/api/libraries.py`, `frontend/app/(app)/libraries/[id]/client-page.tsx` | Kod, mahalliy brauzer va API |
| Umumiy kutubxonalar | missing | Hozircha faqat egasi kira oladi. Alohida qurilmoqda. | `backend/app/api/helpers.py`, `backend/app/api/libraries.py` | Kod |
| Fayl yuklash | partial | PDF, DOCX, TXT, rasm va audio saqlanadi va qaytariladi. PDF, DOCX va TXT matni ajratiladi. Jonli saytda 5 MB fayl Vercel tomonidan 413 bilan rad etiladi, interfeys esa 25 MB deydi. Buzilgan PDF 500 beradi. Jarayon ko‘rsatkichi yo‘q. | `backend/app/api/documents.py`, `backend/app/services/storage.py`, `backend/app/services/extraction.py`, `frontend/components/notes/note-editor.tsx` | Kod, mahalliy brauzer va API, jonli API |
| Hujjatni ko‘rish va o‘chirish | partial | Kutubxonadagi hujjat kartasi bosilmaydi; sahifa faqat qidiruv yoki AI manbasi orqali ochiladi. O‘chirish API’da bor, interfeysda yo‘q. Rasm uchun "Bu kutubxonada hali hujjat yo‘q" chiqadi. | `frontend/app/(app)/documents/[id]/client-page.tsx`, `frontend/app/(app)/libraries/[id]/client-page.tsx`, `backend/app/api/documents.py` | Kod, mahalliy brauzer |
| Ovozdan matn | works | Yozib olish yoki audio yuklash, rozilik, til tanlash, jarayon ko‘rsatkichi, tahrirlash va kutubxonaga saqlash bor. Vercel’da audio 4 MB bilan cheklangan. | `frontend/components/notes/voice-to-text.tsx`, `frontend/components/notes/use-recorder.ts`, `frontend/lib/voice.ts`, `backend/app/api/voice.py`, `backend/app/services/transcription.py` | Kod, `backend/tests/test_voice.py`, `frontend/e2e/voice-to-text.spec.ts`, jonli `POST /api/transcriptions` 200. Haqiqiy nutq sifati tekshirilmadi. |
| AI yordamchi | partial | Jonli saytda saqlangan yozuv asosida javob va manba qaytardi. Model har manbadan faqat dastlabki 280 belgini ko‘radi. Suhbat tarixi modelga yuborilmaydi. Yangi suhbat ochish va o‘chirish yo‘q. Qator uzilishlari yo‘qoladi. | `backend/app/api/assistant.py`, `backend/app/services/retrieval.py`, `backend/app/services/ai.py`, `frontend/app/(app)/assistant/client-page.tsx` | Kod, mahalliy brauzer, jonli API va brauzer |
| Kunlik AI limitlari | partial | Yordamchi (50) va transkripsiya (30) cheklangan. Kitob studiyasi AI chaqiruvlari va embeddinglar cheklanmagan. | `backend/app/services/usage.py`, `backend/app/api/studio.py`, `backend/app/services/embeddings.py` | Kod, `backend/tests/test_limits.py`, jonli `GET /api/assistant/models` |
| Kitob studiyasi | partial | Kitob va bob CRUD, tartiblash, avtosaqlash, material biriktirish, versiyalar ishlaydi. 700 ms ichida sahifadan chiqilsa matn saqlanmaydi. Bob tasdiqsiz o‘chadi. AI qoralama va tahrir matnni so‘rovsiz almashtiradi; tahrir natijasiga "Title: ..." qo‘shildi. | `backend/app/api/books.py`, `backend/app/api/studio.py`, `frontend/app/(app)/books/client-page.tsx`, `frontend/app/(app)/books/[id]/client-page.tsx` | Kod, `backend/tests/test_product.py`, mahalliy brauzer, jonli AI chaqiruvlari |
| Kitob eksporti | broken | Lotin ASCII matnda ishlaydi. Jonli saytda `O‘zbekcha` matnli PDF 500 beradi. Sarlavhada kirill yoki `‘` bo‘lsa PDF va DOCX 500 beradi. Xato foydalanuvchiga ko‘rsatilmaydi. | `backend/app/api/studio.py`, `backend/app/services/export.py`, `frontend/app/(app)/books/[id]/client-page.tsx` | Kod, mahalliy va jonli API |
| O‘qish makoni | partial | Lug‘at, kartochka, test, maqsadlar va mashq saqlash bor. Faqat IELTS’ga mo‘ljallangan. Takrorlash muddati ishlatilmaydi. Saqlangan mashqlarni qayta ko‘rib bo‘lmaydi. So‘z va maqsadni o‘chirib bo‘lmaydi. To‘g‘ri javobga "Saqlangan" chiqadi. | `backend/app/api/learning.py`, `frontend/app/(app)/learning/client-page.tsx`, `frontend/components/providers/app-provider.tsx` | Kod, mahalliy brauzer, jonli API |
| Qidiruv | partial | 7 turdagi material bo‘yicha qidiradi. Standart rejim aloqasiz so‘rovga ham yozuvlarni qaytaradi. Bir nechta so‘z faqat aynan shu ketma-ketlikda topiladi. Parcha ko‘rsatilmaydi, tur filtri yo‘q. | `backend/app/api/search.py`, `backend/app/services/embeddings.py`, `frontend/app/(app)/search/client-page.tsx` | Kod, mahalliy brauzer va API, jonli API |
| Bilim bog‘lanishlari | partial | Graf o‘rniga ro‘yxat. Takliflar faqat sarlavhadagi umumiy so‘zlarga asoslangan. O‘chirilgan yozuvga bog‘lanish qoladi. Takroriy bog‘lanish 500 beradi. | `backend/app/api/graph.py`, `frontend/app/(app)/connections/client-page.tsx` | Kod, mahalliy API va brauzer, jonli API |
| Telegram bot | partial | Jonli webhook ro‘yxatdan o‘tgan. Mahalliy testlarda ulash, matn, ovoz, `/ask` va til ishlaydi. Hamma narsa Inbox’ga tushadi. Rasm va hujjat qabul qilinmaydi. | `backend/app/api/telegram.py`, `backend/app/services/telegram.py`, `backend/app/services/telegram_text.py`, `frontend/components/settings/telegram-connection.tsx` | Kod, `backend/tests/test_telegram.py`, `frontend/e2e/telegram-settings.spec.ts`, jonli `GET /api/telegram/webhook-status` |
| Telegram’dagi jonli suhbat | not tested | Jonli Telegram hisobi bilan suhbat o‘tkazilmadi. | `backend/app/api/telegram.py` | Tekshirilmadi |
| Telegram Mini App | missing | Bot faqat sayt bosh sahifasini `web_app` tugmasi bilan ochadi. Telegram WebApp integratsiyasi, avtomatik kirish, xavfsiz hududlar va Telegram mavzusi yo‘q. | `backend/app/api/telegram.py`, `frontend/app/layout.tsx` | Kod |
| Yozuvni botga yuborish | missing | Bunday amal yo‘q. | `backend/app/api/telegram.py`, `frontend/app/(app)/knowledge/[id]/client-page.tsx` | Kod |
| Kundalik va "Shu kuni" | missing | Alohida kundalik yoki sana bo‘yicha eslash yo‘q. | `frontend/app/(app)/memories/client-page.tsx`, `backend/app/api/thoughts.py` | Kod |
| Bildirishnomalar | mockup | Qo‘ng‘iroqcha doim "Hali bildirishnoma yo‘q" deydi. | `frontend/components/layout/app-shell.tsx` | Kod |
| Sozlamalar | partial | Ism, til, mavzu va Telegram ishlaydi. Parolni almashtirish, ma’lumotni eksport qilish va hisobni o‘chirish yo‘q. Texnik matn ("FastAPI backend ulangan") ko‘rsatiladi. | `frontend/app/(app)/settings/client-page.tsx`, `backend/app/api/auth.py` | Kod, mahalliy brauzer |
| Mobil ko‘rinish | partial | 17 sahifadan 16 tasi 360 px ga sig‘adi. O‘qish makoni 428 px gacha chiqib ketadi. Yuqori panel 119 px. Menyuning pastki qismi 740 px balandlikda kesiladi va aylantirilmaydi. | `frontend/components/layout/app-shell.tsx`, `frontend/app/(app)/learning/client-page.tsx` | Mahalliy brauzer, 360×740 |
| Interfeys izchilligi | partial | Umumiy komponentlar bor, lekin `globals.css` dagi `a` va `font: inherit` qoidalari Tailwind uslublarini bekor qiladi: faol menyu matni binafsha fonda to‘q, tugmalar 16 px va oddiy qalinlikda. Bo‘sh holatda bo‘sh kvadrat. Chromium’da o‘zbekcha sana "M12 27, Sun" ko‘rinishida. | `frontend/app/globals.css`, `frontend/components/ui/button.tsx`, `frontend/components/ui/empty-state.tsx`, `frontend/lib/format.ts`, `frontend/locales/uz.ts` | Kod, brauzerda hisoblangan uslublar |
| Xatolar bilan ishlash | partial | Vaqt tugashi va sessiya xatolari yaxshi ishlangan. Ko‘p amallar (o‘chirish, sevimli, eksport, o‘qish) xatoni ko‘rsatmaydi. Server xatolari inglizcha. Xato va 404 sahifalari tarjima qilinmagan. Noto‘g‘ri kiritishlar 500 beradi. | `frontend/lib/client.ts`, `frontend/components/ui/timeout-notice.tsx`, `frontend/app/error.tsx`, `frontend/app/(app)/error.tsx`, `frontend/app/not-found.tsx`, `backend/app/schemas.py` | Kod, `frontend/e2e/request-timeout.spec.ts`, mahalliy API |
| Xavfsizlik | partial | Argon2 parol, refresh token xeshlash, egalik tekshiruvi, Telegram webhook maxfiy kaliti bor. Kirish urinishlari cheklanmagan. Tokenlar `localStorage` da. CSP va freym himoyasi yo‘q. Jonli API `http://localhost:3000` ga CORS ruxsatini beradi. Fayl turi faqat brauzer aytgan MIME bo‘yicha tekshiriladi. | `backend/app/core/security.py`, `backend/app/api/helpers.py`, `backend/app/core/config.py`, `backend/app/main.py`, `frontend/lib/client.ts`, `frontend/next.config.ts` | Kod, `backend/tests/test_deploy_config.py`, jonli javob sarlavhalari |
| Unumdorlik | partial | Jonli landing FCP 0,2 s, JS 281 KB. Bosh sahifa 1,4 s da ochildi. Oddiy API so‘rovlari taxminan 0,3 s. Har bir yozuv o‘zgarishi, hatto sevimli belgisi ham, embeddingni qayta hisoblaydi. Kitoblar va hujjatlar to‘liq matni bilan yuklanadi. | `frontend/components/providers/app-provider.tsx`, `backend/app/api/thoughts.py`, `backend/app/api/books.py`, `backend/app/api/documents.py` | Kod, jonli o‘lchovlar |

## 2. G‘oyalarni baholash

| G‘oya | Qaror | Hozir nima bor | Tavsiya |
| --- | --- | --- | --- |
| Qisqa matn, abzas o‘rniga chiplar, bir xil illyustratsiyalar | O‘zgartirish | Ilova matnlari asosan qisqa, chiplar ba’zi joylarda bor. Landing yangilanishi matnni qisqartirgan. | Avval texnik va noto‘g‘ri matnlarni olib tashlash. Chiplarni faqat filtr va tezkor amallar uchun ishlatish. Bo‘sh kvadrat o‘rniga bitta uslubdagi oddiy illyustratsiyalar. |
| Telegram Mini App: ixcham sarlavha, xavfsiz hududlar, mavzu | O‘zgartirish | Bot saytni `web_app` tugmasi bilan ochadi, xolos. | Mini App’ni alohida rejim sifatida qurish: Telegram ma’lumotini tekshirib kirish, `/dashboard` dan boshlash, so‘ng ixcham sarlavha, xavfsiz hududlar va mavzu. |
| Yozuvdan "Botga yuborish" | Saqlash | `users.telegram_id` va `sendMessage` mijozi bor. | Faqat foydalanuvchining o‘z ulangan chatiga yuborish. Ulanmagan bo‘lsa Sozlamalarga yo‘naltirish. |
| Tanlangan kutubxonaga tez yozish | Saqlash | Tez yozish bor, `POST /api/thoughts` `library_id` qabul qiladi. Ovoz oqimida kutubxona tanlovi bor. | Backend o‘zgarishisiz qo‘shish. Kutubxona ichida o‘sha kutubxona, boshqa joyda onboarding’dagi asosiy kutubxona tanlansin. |
| "To‘xtagan joydan davom etish" kartasi | O‘zgartirish | Bosh sahifada faqat kitoblar uchun "Yozishni davom ettirish" bor. `dashboard_preferences.recent_views` saqlanadi. | Yangi karta qo‘shmasdan mavjud vidjetni kengaytirish: oxirgi ochilgan yozuv, kitob bobi yoki o‘qish. |
| Yuklash jarayoni va oldindan ko‘rish | Saqlash | `onUploadProgress` va ovoz oqimidagi ko‘rsatkich bor. Yozuv muharriri rasm va audioni ko‘rsatadi. | Mavjud mexanizmni barcha fayl yuklashlarga qo‘llash, fayl turi va hajmini oldindan tekshirish. |
| Kundalik | O‘zgartirish | `memory` turidagi yozuvlar va `/memories` sahifasi bor. | Alohida bo‘lim ochmasdan Xotiralar ichida "Bugungi kun" yozuvi va sana bo‘yicha ro‘yxat. |
| "Shu kuni" | O‘zgartirish | Yo‘q. Yangi mahsulotda bir yillik tarix hali yo‘q. | Keyinga qoldirish. Avval "Bir oy oldin" kabi eslatma, faqat mos yozuv bo‘lsa ko‘rsatish. |
| Bilim grafi | O‘zgartirish | `/connections` ro‘yxati va `knowledge_links` jadvali bor. | Katta interaktiv graf o‘rniga yozuv yonida "Aloqador yozuvlar" va kichik 2D ko‘rinish. |
| Kitob studiyasini yaxshilash | Saqlash | Asosiy imkoniyatlar bor, lekin ishonchlilik va qulaylik past. | Avval eksport va matn xavfsizligi, keyin muharrir tuzilmasi va AI natijasini tasdiqlash. |
| O‘qish markazini yaxshilash | Saqlash | Lug‘at, kartochka, test va maqsadlar bor. | IELTS bilan cheklanmaslik, oraliqli takrorlash va mashqlar tarixi. |
| Umumiy kutubxonalar | Saqlash | Alohida qurilmoqda. | Yo‘l xaritasida takrorlanmaydi. Chiqqandan keyin ruxsatlar va maxfiylik matnlari qayta tekshiriladi. |

## 3. Dizayn yo‘nalishi

- **Kimlik:** LEO’ning binafsha urg‘usi (`--accent: #6d28d9`), to‘q matn rangi, Manrope va Outfit shriftlari hamda yangi `frontend/public/leo-logo/logo-mark.png` logotipi saqlanadi.
- **Yorug‘ va iliq:** fon va chegaralar biroz iliqroq tusga keltiriladi. Binafsha faqat asosiy amal va faol holat uchun. Qorong‘i mavzu ixtiyoriy bo‘lib qoladi.
- **Minimalizm:** har ekranda bitta asosiy amal. Kam ishlatiladigan maydonlar (tur, teglar, fayl) "Yana" ostiga olinadi.
- **Haqiqiy mahsulot ko‘rinishlari:** ilova ichida stok foto o‘rniga foydalanuvchining o‘z ma’lumoti. Landing’da haqiqiy ekranlarga mos namunalar.
- **Illyustratsiya:** bo‘sh holatlar uchun bir xil chiziqli yoki yumshoq shaklli kichik to‘plam, logotip uslubiga mos.
- **Harakat:** mavjud `frontend/components/motion/reveal.tsx` asosida yengil paydo bo‘lish. `prefers-reduced-motion` hurmat qilinadi. Yangi 3D qo‘shilmaydi.

## 4. Yo‘l xaritasi

Yangi backend amallari nomi bilan emas, vazifasi bilan yozilgan. Aniq manzil va ustun nomlari ishlab chiqish paytida belgilanadi.

### P0. Ishonchlilik, ma’lumot xavfsizligi va himoya

#### P0.1 Yozuv sahifasidagi cheksiz so‘rovni to‘xtatish

- **Muammo:** `rememberView` har renderda yangidan yaratiladi va effekt uni qayta chaqiradi.
- **Foydalanuvchi uchun qiymat:** yozuv sahifasi yengil ishlaydi, trafik va server yuklamasi kamayadi.
- **Ekranlar:** `/thoughts/[id]`.
- **Backend va baza:** o‘zgarish yo‘q. Frontendda effekt faqat yozuv identifikatoriga bog‘lanadi.
- **Bog‘liqliklar:** yo‘q.
- **Qabul mezonlari:** yozuv ochilganda `POST /api/dashboard/recent` bir marta yuboriladi; buni tekshiruvchi Playwright testi bor.

#### P0.2 Kitob eksportini barcha tillarda ishlatish

- **Muammo:** `Content-Disposition` sarlavhasi Unicode nomni qabul qilmaydi, Vercel’da esa PDF uchun Unicode shrift topilmaydi.
- **Foydalanuvchi uchun qiymat:** o‘zbek va rus tilidagi kitoblarni yuklab olish mumkin.
- **Ekranlar:** `/books/[id]`.
- **Backend va baza:** fayl nomi `backend/app/api/documents.py` dagi kabi kodlanadi; backend bilan birga Unicode shrift yetkaziladi. Baza o‘zgarmaydi.
- **Bog‘liqliklar:** umumiy kutubxonalardagi eksport ruxsati bilan muvofiqlashtirish.
- **Qabul mezonlari:** uz, ru va en sarlavha va matnli kitob jonli saytda PDF va DOCX bo‘lib yuklanadi; xato bo‘lsa foydalanuvchi xabar ko‘radi.

#### P0.3 Barcha yozuvlarni ochish va saqlash

- **Muammo:** interfeys 100 ta yozuv bilan cheklangan; kutubxonasiz yoki to‘plamdagi yozuvni saqlash xato beradi.
- **Foydalanuvchi uchun qiymat:** eski yozuvlar yo‘qolmaydi va har qanday yozuvni tahrirlash mumkin.
- **Ekranlar:** `/thoughts`, `/thoughts/[id]`, `/memories`, `/favorites`, `/libraries/[id]`.
- **Backend va baza:** frontend mavjud `GET /api/thoughts` sahifalashidan va `GET /api/thoughts/{id}` dan foydalanadi. `PUT /api/thoughts/{id}` kutubxona almashganda eski to‘plamni tozalaydi. Baza o‘zgarmaydi.
- **Bog‘liqliklar:** umumiy kutubxonalar ruxsat funksiyasi.
- **Qabul mezonlari:** 100 dan ortiq yozuv ro‘yxatda ko‘rinadi va qidiruvdan ochiladi; kutubxonasi o‘chirilgan yozuv saqlanadi; to‘plamdagi yozuv boshqa kutubxonaga ko‘chadi.

#### P0.4 Kitob studiyasida matnni himoyalash

- **Muammo:** sahifadan tez chiqilganda avtosaqlash bekor bo‘ladi, bob tasdiqsiz o‘chadi, AI natijasi matnni so‘rovsiz almashtiradi.
- **Foydalanuvchi uchun qiymat:** yozilgan matn yo‘qolmaydi.
- **Ekranlar:** `/books/[id]`.
- **Backend va baza:** AI tahriri faqat bob matnini qaytaradi. Baza o‘zgarmaydi. Frontend chiqishda qoralamani saqlaydi, `confirmAction` ishlatadi va AI natijasini oldin ko‘rsatadi.
- **Bog‘liqliklar:** yo‘q.
- **Qabul mezonlari:** yozib darhol chiqilganda matn saqlangan bo‘ladi; bobni o‘chirish tasdiq so‘raydi; AI natijasi faqat "Qabul qilish" dan keyin qo‘llanadi.

#### P0.5 AI xarajatlarini nazorat qilish

- **Muammo:** Kitob studiyasi AI chaqiruvlari limitsiz; har bir yozuv yangilanishi embedding chaqiradi.
- **Foydalanuvchi uchun qiymat:** xizmat barqaror va arzon qoladi, yozuvlar tezroq saqlanadi.
- **Ekranlar:** `/books/[id]`.
- **Backend va baza:** studiya chaqiruvlari `backend/app/services/usage.py` orqali hisoblanadi. Embedding faqat sarlavha yoki matn o‘zgarganda yangilanadi. Matn uzunligi cheklanadi. Mavjud `transcription_usage` jadvali yetarli.
- **Bog‘liqliklar:** yo‘q.
- **Qabul mezonlari:** limit tugaganda studiya 429 va tushunarli xabar beradi; sevimli belgisi embedding chaqirmaydi.

#### P0.6 Hisob va brauzer himoyasi

- **Muammo:** kirish va ro‘yxatdan o‘tish cheklanmagan, xavfsizlik sarlavhalari yo‘q, production’da localhost CORS ruxsati bor.
- **Foydalanuvchi uchun qiymat:** shaxsiy yozuvlar yaxshiroq himoyalanadi.
- **Ekranlar:** `/login`, `/signup`.
- **Backend va baza:** kirish va ro‘yxatdan o‘tishga urinish limiti; production CORS faqat haqiqiy manzillar bilan; kiritish uzunliklari va `null` qiymatlar tekshiruvi. Limit uchun saqlash joyi kerak bo‘lishi mumkin. Frontendga CSP va freym cheklovi qo‘shiladi, Telegram Mini App uchun istisno hisobga olinadi.
- **Bog‘liqliklar:** freym siyosati P2.1 bilan muvofiqlashtiriladi.
- **Qabul mezonlari:** ko‘p noto‘g‘ri urinishdan keyin 429; noto‘g‘ri kiritishlar 500 o‘rniga 4xx; production javoblarida xavfsizlik sarlavhalari bor.

#### P0.7 Fayl yuklashdagi xatolar

- **Muammo:** buzilgan fayl 500 beradi va saqlash joyida ortiqcha fayl qoldiradi; hajm chegarasi noto‘g‘ri ko‘rsatiladi.
- **Foydalanuvchi uchun qiymat:** foydalanuvchi nima uchun fayl yuklanmaganini tushunadi.
- **Ekranlar:** `/thoughts/new`, `/thoughts/[id]`, `/libraries/[id]`.
- **Backend va baza:** matn ajratish xatosi ushlanadi, fayl imzosi tekshiriladi, xatoda saqlangan fayl o‘chiriladi. Vercel’dagi haqiqiy chegara frontendga uzatiladi. Baza o‘zgarmaydi.
- **Bog‘liqliklar:** umumiy kutubxonalar ruxsat funksiyasi.
- **Qabul mezonlari:** buzilgan PDF 4xx yoki matnsiz saqlanadi; interfeys jonli saytdagi haqiqiy chegarani ko‘rsatadi.

### P1. Kundalik foydalanish sifati

#### P1.1 Interfeys asosini tuzatish

- **Muammo:** global CSS uslublarni bekor qiladi, bosh sahifa rasmi buzilgan, logotip faqat landing’da.
- **Foydalanuvchi uchun qiymat:** o‘qilishi oson va bir xil ko‘rinish.
- **Ekranlar:** barcha ilova ekranlari.
- **Backend va baza:** o‘zgarish yo‘q. Frontendda `globals.css` qoidalari `@layer base` ga olinadi, `frontend/components/brand/logo.tsx` yangi logotipni ishlatadi, rasmlar statik beriladi.
- **Bog‘liqliklar:** landing yangilanishi tugashi.
- **Qabul mezonlari:** faol menyu matni kontrast talabiga javob beradi; jonli saytda buzilgan rasm yo‘q; landing testlari o‘tadi.

#### P1.2 Mobil qobiq

- **Muammo:** baland yuqori panel, kesilgan menyu, O‘qish makonida gorizontal siljish, ishlamaydigan bildirishnoma tugmasi.
- **Foydalanuvchi uchun qiymat:** telefonda bir qo‘l bilan qulay ishlash.
- **Ekranlar:** ilova qobig‘i, `/learning`.
- **Backend va baza:** o‘zgarish yo‘q.
- **Bog‘liqliklar:** P1.1.
- **Qabul mezonlari:** 360 px da hech bir sahifa gorizontal siljimaydi; menyuning barcha bandlari ochiladi; asosiy bo‘limlar va tez yozish pastki navigatsiyada.

#### P1.3 Til va matnlar

- **Muammo:** ro‘yxatdan o‘tishda tanlangan til yo‘qoladi, o‘zbekcha sanalar buziladi, texnik va tarjimasiz matnlar bor.
- **Foydalanuvchi uchun qiymat:** LEO foydalanuvchi tilida tushunarli gapiradi.
- **Ekranlar:** `/signup`, `/onboarding`, `/dashboard`, `/settings`, `/search`, `/recent`, xato sahifalari.
- **Backend va baza:** `POST /api/auth/register` tanlangan til va mavzuni qabul qiladi. Mavjud `users.preferred_language` va `users.theme` ishlatiladi.
- **Bog‘liqliklar:** onboarding maqsad tanlovi bilan bir vaqtda muvofiqlashtirish.
- **Qabul mezonlari:** uz tilida boshlangan ro‘yxatdan o‘tish uz tilida davom etadi; Chromium’da sana to‘g‘ri; ilovada texnik atamalar qolmaydi.

#### P1.4 Yagona xato va tasdiqlash

- **Muammo:** ko‘p amallar jimgina muvaffaqiyatsiz bo‘ladi, o‘chirishda brauzer oynasi ishlatiladi.
- **Foydalanuvchi uchun qiymat:** har bir amal natijasi aniq.
- **Ekranlar:** barcha ilova ekranlari.
- **Backend va baza:** asosiy xatolarga tarjima qilinadigan kod qo‘shiladi. Baza o‘zgarmaydi. Frontend mavjud `toast` va `confirmAction` ni ishlatadi.
- **Bog‘liqliklar:** P0.6.
- **Qabul mezonlari:** har bir saqlash va o‘chirish xatosi ko‘rsatiladi; `window.confirm` qolmaydi; refresh paytidagi vaqtinchalik server xatosi foydalanuvchini chiqarib yubormaydi.

#### P1.5 Tanlangan kutubxonaga tez yozish

- **Muammo:** tez yozish faqat Inbox’ga saqlaydi.
- **Foydalanuvchi uchun qiymat:** fikr darhol kerakli joyga tushadi.
- **Ekranlar:** tez yozish oynasi, `/dashboard`, `/libraries/[id]`, `/thoughts/new`.
- **Backend va baza:** o‘zgarish yo‘q; mavjud `library_id` ishlatiladi.
- **Bog‘liqliklar:** onboarding maqsad tanlovi va umumiy kutubxonalar.
- **Qabul mezonlari:** kutubxona ichidan ochilgan tez yozish o‘sha kutubxonani tanlaydi; faqat yozish mumkin bo‘lgan kutubxonalar ko‘rsatiladi; umumiy kutubxonaga yozishdan oldin ogohlantirish bor.

#### P1.6 "Davom etish" kartasi

- **Muammo:** mavjud vidjet faqat kitoblarni ko‘rsatadi va bobga olib bormaydi.
- **Foydalanuvchi uchun qiymat:** bir bosishda ishni davom ettirish.
- **Ekranlar:** `/dashboard`, `/books/[id]`, `/recent`.
- **Backend va baza:** `recent_views` dan o‘chirilgan obyektlar chiqariladi. Kitob bobi havolasi saqlanadi. Mavjud JSONB maydon yetarli.
- **Bog‘liqliklar:** P0.1, onboarding maqsad tanlovi.
- **Qabul mezonlari:** karta oxirgi ishlangan yozuv, bob yoki o‘qishni ko‘rsatadi; o‘chirilgan obyekt chiqmaydi; tarix bo‘lmasa karta yashiriladi.

#### P1.7 Fayl yuklash jarayoni va oldindan ko‘rish

- **Muammo:** yuklash paytida holat ko‘rinmaydi, hujjatni ochish va o‘chirish qiyin.
- **Foydalanuvchi uchun qiymat:** fayllarni ishonch bilan yuklash va boshqarish.
- **Ekranlar:** `/thoughts/new`, `/thoughts/[id]`, `/libraries/[id]`, `/documents/[id]`.
- **Backend va baza:** mavjud `DELETE /api/documents/{id}` ishlatiladi. Ro‘yxatda ajratilgan matn qisqartiriladi. Baza o‘zgarmaydi.
- **Bog‘liqliklar:** P0.7.
- **Qabul mezonlari:** yuklash foizi ko‘rinadi; rasm, PDF va audio oldindan ko‘riladi; hujjat kutubxonadan ochiladi va o‘chiriladi.

#### P1.8 Aniqroq qidiruv

- **Muammo:** aloqasiz natijalar, ko‘p so‘zli so‘rov ishlamasligi, natijada parcha yo‘qligi.
- **Foydalanuvchi uchun qiymat:** kerakli narsani tez topish.
- **Ekranlar:** `/search`, yuqori qidiruv.
- **Backend va baza:** `backend/app/services/retrieval.py` dagi kalit so‘z va o‘xshashlik chegarasi qidiruvga qo‘llanadi; faqat bir xil `embedding_kind` solishtiriladi. Eski mahalliy embeddinglar qayta hisoblanadi. Hajm oshganda matn qidiruvi indeksi qo‘shiladi.
- **Bog‘liqliklar:** umumiy kutubxonalar ruxsat funksiyasi.
- **Qabul mezonlari:** ma’nosiz so‘rov bo‘sh natija beradi; ikki so‘zli so‘rov ikkala so‘z bor yozuvni topadi; natijada parcha va tarjima qilingan tur bor; tur bo‘yicha filtr ishlaydi.

#### P1.9 Foydaliroq AI yordamchi

- **Muammo:** qisqa kontekst, suhbat xotirasi yo‘qligi, yangi suhbat ochib bo‘lmasligi.
- **Foydalanuvchi uchun qiymat:** aniqroq javoblar va tartibli suhbatlar.
- **Ekranlar:** `/assistant`, `/dashboard`.
- **Backend va baza:** `retrieve_notes` yondashuvi va kengroq kontekst ishlatiladi; oldingi xabarlarning bir qismi yuboriladi; javob foydalanuvchi tilida bo‘ladi. Xabarlar tartibi kafolatlanadi. Suhbatni o‘chirish amali qo‘shiladi. Kerak bo‘lsa `ai_messages` ga tartib maydoni.
- **Bog‘liqliklar:** P1.8, umumiy kutubxonalar ruxsat funksiyasi.
- **Qabul mezonlari:** uzun yozuvning oxiridagi ma’lumot topiladi; keyingi savol oldingi kontekstni hisobga oladi; yangi suhbat ochiladi va eskisi o‘chiriladi; mobilda kiritish maydoni darhol ko‘rinadi.

#### P1.10 Kutubxona va to‘plamlarni boshqarish

- **Muammo:** to‘plamlar ishlatilmaydi, belgi va rang sozlanmaydi, yozuvlar ro‘yxati pastda qoladi.
- **Foydalanuvchi uchun qiymat:** materiallarni tartibli saqlash.
- **Ekranlar:** `/libraries`, `/libraries/[id]`.
- **Backend va baza:** mavjud to‘plam va ko‘chirish API’lari ishlatiladi. Kutubxonadagi yozuvlar soni serverdan olinadi. Baza o‘zgarmaydi.
- **Bog‘liqliklar:** umumiy kutubxonalar chiqishi, P0.3.
- **Qabul mezonlari:** to‘plamni ochish, nomini o‘zgartirish, o‘chirish va unga yozuv qo‘shish mumkin; belgi va rang tanlanadi; yozuvlar birinchi ekranda ko‘rinadi.

### P2. Mahsulotni kengaytirish

#### P2.1 Telegram Mini App

- **Muammo:** bot oddiy saytni ochadi va foydalanuvchi qayta kirishi kerak.
- **Foydalanuvchi uchun qiymat:** LEO Telegram ichida darhol ochiladi.
- **Ekranlar:** ilova qobig‘ining Mini App rejimi.
- **Backend va baza:** Telegram `initData` imzosini tekshirib, `users.telegram_id` bo‘yicha sessiya beruvchi amal. Ulanmagan foydalanuvchiga ulash yo‘li. Bot tugmasi `/dashboard` ni ochadi. Baza o‘zgarmaydi.
- **Bog‘liqliklar:** P0.6, P1.2, Telegram’da jonli sinov.
- **Qabul mezonlari:** ulangan foydalanuvchi parolsiz kiradi; soxta yoki eskirgan `initData` rad etiladi; ixcham sarlavha, xavfsiz hududlar, Telegram orqaga tugmasi va mavzusi ishlaydi.

#### P2.2 Yozuvni botga yuborish

- **Muammo:** yozuvni Telegram’ga olib chiqishning tez yo‘li yo‘q.
- **Foydalanuvchi uchun qiymat:** yozuvni telefonda o‘qish yoki boshqalarga uzatish.
- **Ekranlar:** `/thoughts/[id]`.
- **Backend va baza:** yozuvni foydalanuvchining o‘z chatiga yuboruvchi amal, chastota limiti bilan. Mavjud `transcription_usage` dan foydalanish mumkin.
- **Bog‘liqliklar:** umumiy kutubxonalar ruxsat funksiyasi.
- **Qabul mezonlari:** yozuv faqat egasining chatiga boradi; uzun matn bo‘linadi; ulanmagan foydalanuvchi ulashga yo‘naltiriladi.

#### P2.3 Kitob studiyasi muharriri

- **Muammo:** boblar, materiallar va AI amallari bitta uzun formada aralashgan.
- **Foydalanuvchi uchun qiymat:** kitob yozish qulay va tushunarli bo‘ladi.
- **Ekranlar:** `/books`, `/books/[id]`.
- **Backend va baza:** materialni ajratish uchun mavjud API; bob nomini o‘zgartirish; reja asosida boblar yaratish; versiyalar faqat mazmunli o‘zgarishda saqlanadi. Baza o‘zgarishi shart emas.
- **Bog‘liqliklar:** P0.2, P0.4, P0.5.
- **Qabul mezonlari:** kompyuterda boblar ro‘yxati va muharrir yonma-yon; reja boblarga aylanadi; material ajratiladi; versiya oldindan ko‘rib tiklanadi; kitob holati o‘zgaradi.

#### P2.4 O‘qish markazi

- **Muammo:** faqat IELTS, takrorlash jadvali ishlamaydi, mashqlar tarixi ko‘rinmaydi.
- **Foydalanuvchi uchun qiymat:** muntazam va o‘lchanadigan o‘rganish.
- **Ekranlar:** `/learning`, `/dashboard`.
- **Backend va baza:** oraliqli takrorlash uchun `vocabulary` ga interval va takrorlar soni; mavzu va til tanlovi; mashqlarni ro‘yxatlash. Mavjud o‘chirish API’lari ulanadi.
- **Bog‘liqliklar:** onboarding maqsad tanlovi, P1.2.
- **Qabul mezonlari:** bugun takrorlanadigan so‘zlar `next_review_at` bo‘yicha chiqadi; baho keyingi muddatni o‘zgartiradi; saqlangan mashqlar ko‘rinadi; so‘z va maqsad tahrirlanadi va o‘chiriladi.

#### P2.5 Kundalik

- **Muammo:** xotiralar sana bo‘yicha tartiblanmagan.
- **Foydalanuvchi uchun qiymat:** kunni yozib borish va o‘tmishga qaytish.
- **Ekranlar:** `/memories`, `/dashboard`.
- **Backend va baza:** `GET /api/thoughts` ga sana oralig‘i filtri. Kundalik mavjud `thoughts` jadvalida saqlanadi; kerak bo‘lsa yozuv sanasi uchun maydon.
- **Bog‘liqliklar:** onboarding maqsad tanlovi, umumiy kutubxonalar.
- **Qabul mezonlari:** bugungi yozuv bir bosishda ochiladi; ro‘yxat kunlar bo‘yicha guruhlanadi; kundalik standart holatda shaxsiy kutubxonada saqlanadi.

#### P2.6 Parolni tiklash va hisobni boshqarish

- **Muammo:** parolni unutgan foydalanuvchi hisobini yo‘qotadi; hisobni o‘chirib bo‘lmaydi.
- **Foydalanuvchi uchun qiymat:** hisob ustidan to‘liq nazorat.
- **Ekranlar:** `/login`, `/forgot-password`, `/reset-password`, `/settings`.
- **Backend va baza:** email yuborish, mavjud `password_reset_tokens` dan foydalanish, parolni almashtirish, ma’lumot eksporti va hisobni fayllari bilan o‘chirish.
- **Bog‘liqliklar:** email provayderi tanlanishi, P0.6, umumiy kutubxonalar.
- **Qabul mezonlari:** tiklash havolasi bir martalik va muddatli; javob email mavjudligini oshkor qilmaydi; hisob o‘chirilganda fayllar ham o‘chadi.

#### P2.7 Dizaynni sayqallash

- **Muammo:** bo‘sh holatlar bir xil kvadrat, ayrim ekranlar ortiqcha matnli.
- **Foydalanuvchi uchun qiymat:** yoqimli va tushunarli mahsulot.
- **Ekranlar:** `/dashboard`, bo‘sh holatlar, `/thoughts/new`.
- **Backend va baza:** o‘zgarish yo‘q.
- **Bog‘liqliklar:** P1.1, landing yangilanishi.
- **Qabul mezonlari:** bo‘sh holatlarda bir uslubdagi illyustratsiya; har ekranda bitta asosiy tugma; harakat kamaytirilgan rejimda o‘chadi.

### P3. Keyingi imkoniyatlar

#### P3.1 Aloqador yozuvlar va bilim grafi

- **Muammo:** hozirgi bog‘lanishlar ro‘yxati kam foyda beradi.
- **Foydalanuvchi uchun qiymat:** fikrlar orasidagi aloqani ko‘rish.
- **Ekranlar:** `/thoughts/[id]`, `/connections`.
- **Backend va baza:** embedding va teglar asosida takliflar; o‘chirilgan obyekt bog‘lanishlarini tozalash; takroriy bog‘lanishni xatosiz qaytarish. Mavjud `knowledge_links` ishlatiladi.
- **Bog‘liqliklar:** P1.8.
- **Qabul mezonlari:** yozuv sahifasida aloqador yozuvlar ko‘rinadi; bog‘lanish qo‘lda qo‘shiladi va o‘chiriladi; uzilgan bog‘lanishlar yo‘q.

#### P3.2 "Shu kuni" eslatmasi

- **Muammo:** eski xotiralarga qaytish uchun sabab kam.
- **Foydalanuvchi uchun qiymat:** o‘z o‘sishini ko‘rish.
- **Ekranlar:** `/dashboard`, `/memories`.
- **Backend va baza:** foydalanuvchi vaqt mintaqasi bo‘yicha sana asosida tanlash. Baza o‘zgarishi shart emas.
- **Bog‘liqliklar:** P2.5.
- **Qabul mezonlari:** faqat mos yozuv bo‘lsa ko‘rinadi; o‘chirib qo‘yish mumkin.

#### P3.3 Telegram’da fayllar va kutubxona tanlash

- **Muammo:** bot faqat matn va ovozni Inbox’ga saqlaydi.
- **Foydalanuvchi uchun qiymat:** Telegram’dagi materiallarni to‘g‘ridan-to‘g‘ri saqlash.
- **Ekranlar:** Telegram bot.
- **Backend va baza:** rasm va hujjatlarni mavjud saqlash xizmati orqali qabul qilish; saqlangandan keyin kutubxonani almashtirish tugmasi.
- **Bog‘liqliklar:** P0.7, umumiy kutubxonalar.
- **Qabul mezonlari:** rasm va PDF hujjat sifatida saqlanadi; foydalanuvchi saqlangan yozuv kutubxonasini botdan o‘zgartira oladi.

#### P3.4 Katta fayllar va masshtab

- **Muammo:** Vercel so‘rov hajmi cheklangan, barcha ma’lumot bir vaqtda yuklanadi.
- **Foydalanuvchi uchun qiymat:** katta hujjatlar va ko‘p yozuv bilan ham tez ishlash.
- **Ekranlar:** fayl yuklash, `/books`.
- **Backend va baza:** S3 ga imzolangan havola orqali to‘g‘ridan-to‘g‘ri yuklash; kitoblar ro‘yxatini yengillashtirish; foydalanuvchi uchun saqlash kvotasi; kerak bo‘lsa vektor indeksi.
- **Bog‘liqliklar:** P1.7.
- **Qabul mezonlari:** 5 MB dan katta fayl jonli saytda yuklanadi; kvota oshganda tushunarli xato chiqadi.

#### P3.5 Google orqali kirish

- **Muammo:** Google tugmasi ishlamaydi.
- **Foydalanuvchi uchun qiymat:** tezroq kirish.
- **Ekranlar:** `/login`, `/signup`.
- **Backend va baza:** to‘liq OAuth oqimi va mavjud `user_auth_accounts` jadvali.
- **Bog‘liqliklar:** Google OAuth kalitlari, P0.6.
- **Qabul mezonlari:** Google bilan kirish ishlaydi; mavjud email bilan xavfsiz bog‘lanadi. Tayyor bo‘lguncha tugma yashiriladi.

## 5. Amalga oshirish tartibi

1. **Darhol, mustaqil tuzatishlar:** P0.1, P0.4, P0.5. Bular kichik va boshqa ishlarni kutmaydi.
2. **Umumiy kutubxonalar bilan muvofiqlashtiriladigan P0:** P0.2, P0.3, P0.7. Umumiy kutubxonalar chiqqach, ularning ruxsat funksiyasi ustida bajariladi.
3. **Himoya:** P0.6. Ochiq foydalanuvchilarni taklif qilishdan oldin.
4. **Interfeys asosi:** P1.1, P1.2, P1.4. Landing yangilanishi tugagach.
5. **Onboarding maqsad tanlovidan keyin:** P1.3, P1.5, P1.6.
6. **Asosiy oqimlar:** P1.7, P1.10, P1.8, P1.9.
7. **Telegram:** avval botni jonli suhbatda sinash, keyin P2.2 va P2.1.
8. **Mahsulot bo‘limlari:** P2.3, P2.4, P2.5, P2.7.
9. **Hisob:** P2.6, email provayderi tayyor bo‘lgach. Keng ommaga chiqishdan oldin bajarilishi kerak.
10. **Keyingi imkoniyatlar:** P3.1, P3.2, P3.3, P3.4, P3.5.

Har bir qadamdan keyin backend testlari, Playwright testlari va jonli saytda qisqa tekshiruv o‘tkaziladi. `README.md` va `docs/README.md` dagi eskirgan holat tavsiflari ham yangilanishi kerak.
