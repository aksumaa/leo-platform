# LEO jonli tekshiruv hisoboti

Sayt: https://leo-platform-orpin.vercel.app
Tekshirilgan versiya: `c8cc8ea` ([PR #7](https://github.com/aksumaa/leo-platform/pull/7)), 2026-yil 27-dekabr 15:27 (Toshkent vaqti, UTC+5) da joylashtirilgan.

Asosiy muammo: OpenAI `AI_API_KEY` qiymatini `401 invalid_api_key` xatosi bilan rad etmoqda. Shu sababli AI yordamchi, embedding va ovozni matnga aylantirish ishlamayapti. Vercel jurnallari va sozlamalariga kirish imkoni yo‘q (`403`), shuning uchun tashxis jonli API javoblariga asoslangan.

## Model sozlamalari

| Sozlama | Aniqlangan qiymat |
| --- | --- |
| `AI_PROVIDER` | `openai-compatible` |
| Aniqlangan provayder (`AI_BASE_URL`) | OpenAI (`https://api.openai.com/v1`) |
| `AI_MODEL` | `gpt-4.1` |
| `EMBEDDING_MODEL` | `text-embedding-3-small` |
| `TRANSCRIPTION_MODEL` | `whisper-1` (OpenAI) |
| Embedding vektori o‘lchami | 1536, bazadagi `vector(1536)` ustuni bilan bir xil |

Bu model nomlari OpenAI provayderiga mos. Muammo API kalitining o‘zida: u OpenAI kaliti formatiga (`sk-...`) o‘xshamaydi.

## Natijalar

| Feature | Pass / Fail / Not tested | Evidence | What I must do |
| --- | --- | --- | --- |
| Model sozlamalari mosligi | Pass | `GET /api/assistant/models`: OpenAI, `gpt-4.1`, `text-embedding-3-small`, `whisper-1`. | Hech narsa |
| Embedding o‘lchami | Pass | Kod va migratsiyada 1536. Jonli saytda yozuv saqlandi va semantik qidiruv 200 qaytardi. | Hech narsa |
| Chat chaqiruvi | Fail | `POST /api/assistant/ask` 502, OpenAI `401 invalid_api_key`. | Vercel Production’da `AI_API_KEY` ni to‘g‘ri OpenAI kalitiga almashtiring va qayta joylashtiring. |
| Embedding chaqiruvi | Fail | `GET /api/search?mode=semantic` `embedding_kind: local` qaytardi, ya’ni provayder embeddingi ishlamadi va mahalliy zaxira ishlatildi. | `AI_API_KEY` ni tuzating. |
| Transkripsiya chaqiruvi | Fail | `POST /api/transcriptions` 503, OpenAI `401 invalid_api_key`. | `AI_API_KEY` ni tuzating. `TRANSCRIPTION_API_KEY` alohida qo‘yilgan bo‘lsa, uni ham tekshiring yoki olib tashlang. |
| `/api/health` | Pass | HTTP 200, 0.4 s: `status: ok`, `redis: false`, `google_oauth_configured: false`, `ai_configured: true`, `transcription_configured: true`, `file_uploads_enabled: true`. | Hech narsa |
| Ro‘yxatdan o‘tish | Pass | `POST /api/auth/register` 201, `/onboarding` ochildi (2.0 s). | Hech narsa |
| Onboarding | Pass | 4 ta Continue bosqichi, har biri `PATCH /api/auth/me` 200; yakunlash 200 va boshqaruv paneli ochildi. | Hech narsa |
| Chiqish | Pass | `POST /api/auth/logout` 204, tokenlar o‘chirildi. | Hech narsa |
| Kirish | Pass | `POST /api/auth/login` 200, boshqaruv paneli ochildi (2.9 s). | Hech narsa |
| Yozuv saqlash | Pass | `POST /api/thoughts` 201, sahifa yangilangandan keyin ham saqlangan. | Hech narsa |
| Qidiruv | Pass | `GET /api/search` 200, saqlangan yozuv topildi. | Hech narsa |
| Yozuv asosidagi AI javobi | Fail | `POST /api/assistant/ask` 502, provayder kalitni rad etdi. | `AI_API_KEY` ni tuzatib, qayta tekshiring. |
| Ovoz yozish | Pass | Brauzerda 9 soniya ovoz yozildi va "Audio is ready" ko‘rsatildi. | Hech narsa |
| Ovozdan matn | Fail | `POST /api/transcriptions` 503, provayder kalitni rad etdi. | Kalitni tuzatib, qayta tekshiring. |
| Ovozli yozuvni saqlash | Not tested | Jonli saytda transkripsiya ishlamagani uchun tekshirilmadi. Mahalliy testda o‘tdi. | Transkripsiya ishlagach tekshiring. |
| Rasm yuklash va olish | Pass | `POST /api/documents` 201, qayta ochildi va aynan o‘sha 118 942 bayt `image/png` olindi. | Hech narsa |
| PDF yuklash va olish | Pass | `POST /api/documents` 201, qayta ochildi va aynan o‘sha 1 010 bayt `application/pdf` olindi. | Hech narsa |
| Telegram webhook ro‘yxati | Pass | `GET /api/telegram/webhook-status`: `registered: true`, xato yo‘q, buyruqlar `start`, `ask`, `settings`, `help`. Noto‘g‘ri maxfiy kalit 403 oldi. | Hech narsa |
| Telegram ulash havolasi | Pass | Sozlamalardagi "Connect Telegram" `https://t.me/leo_personall_bot?start=...` havolasini ochdi, muddati 10 daqiqa. | Hech narsa |
| Bot `/start` va hisobni ulash | Not tested | Jonli Telegram hisobi mavjud emas. Mahalliy testlarda `/start`, ulash, yozuv, ovoz va savollar o‘tdi. | Telegramda `@leo_personall_bot` ga `/start` yuboring va Sozlamalardan hisobni ulang. |
| Boshqa hisob ma’lumotlariga kirishni taqiqlash | Pass | Ikkinchi hisob yozuv, yozuvni o‘zgartirish, kutubxona, hujjat va fayl uchun 404 oldi; qidiruv 0 natija; brauzerda ma’lumot ko‘rinmadi. | Hech narsa |
| Kunlik AI va transkripsiya limitlari | Pass | Jonli sozlama: kuniga 50 AI so‘rov va 30 transkripsiya. Mahalliy serverda limit 1 bo‘lganda ikkinchi so‘rov 429 `daily_limit` oldi. | Kerak bo‘lsa `ASSISTANT_DAILY_LIMIT` va `TRANSCRIPTION_DAILY_LIMIT` ni o‘zgartiring. |

## Kalitni tuzatish tartibi

1. Vercel’da `leo-platform` loyihasining **Settings → Environment Variables** bo‘limini oching va **Production** ni tanlang.
2. `AI_API_KEY` qiymatini https://platform.openai.com/api-keys sahifasida yaratilgan `sk-proj-...` kalitiga almashtiring. Kalitni qo‘shtirnoqsiz kiriting.
3. `TRANSCRIPTION_API_KEY` mavjud bo‘lsa, uni ham to‘g‘ri kalitga almashtiring yoki o‘chiring.
4. Oxirgi production joylashuvini qayta joylashtiring (Redeploy).
5. AI yordamchi va ovozdan matnni qayta sinab ko‘ring.

## Mahalliy tekshiruvlar

Joylashtirishdan oldin 96 ta backend testi, TypeScript tekshiruvi, frontend yig‘ilishi va 20 ta Playwright testi o‘tdi. Sozlamalar sahifasidagi Telegram bo‘limi brauzerda kompyuter va mobil ko‘rinishda tekshirildi.

Ready for 5-10 test users: no. Ro‘yxatdan o‘tish, yozuvlar, qidiruv, fayllar va hisoblar ajratilishi ishlaydi, lekin AI yordamchi va ovozdan matn yaroqsiz API kaliti sababli ishlamayapti, Telegram bot esa jonli suhbatda hali sinalmagan.
