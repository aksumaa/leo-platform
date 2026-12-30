# LEO: biznes, mahsulot va kontent rejasi

30-dekabr 2026, kod bilan solishtirilgan tuzatilgan versiya.

Jamoa: asoschi + AI agent, kuniga 1–2 soat; admin bitta. Narxlar va statistika manbalari oxirida. Prognozlar taxmin, kafolat emas.

Tekshirilgan kod: `aksumaa/leo-platform`, `origin/main`, commit `9e91247` (2026-12-28 22:00, Toshkent vaqti, UTC+5). Bu hujjatdagi “kodda bor / yo‘q” holati shu commitga asoslangan. Jonli sayt haqidagi ayrim gaplar 30-dekabr holatidagi ochiq `GET /api/health` va `GET /api/assistant/status` javoblariga, hamda shu kundagi alohida status auditiga tayanadi. Ushbu tuzatishda testlar qayta ishga tushirilmagan va jonli AI javobi so‘ralmagan.

## 1. Xulosa va shoshilinch ishlar

LEO — talaba va o‘quvchilar uchun shaxsiy bilim, o‘qish va yozish platformasi. Asosiy mijoz — Next.js veb-ilova. Telegram bot va Telegram Mini App shu backend va shu PostgreSQL bazasidan foydalanadi. Foydalanuvchi yozadi yoki gapiradi, saqlaydi, qidiradi, takrorlaydi va kitob studiyasida yig‘adi.

14-yanvar 2027: OpenAI `gpt-4.1` va `gpt-4.1-2025-04-14` ni o‘chiradi. Tavsiya etilgan almashtirish: `gpt-6-luna`. Xuddi shu sanada kod va compose dagi standart chat modeli `gpt-4o-mini` ham o‘chadi, almashtirish yana `gpt-6-luna`. 27-dekabr jonli hisobotida production `AI_MODEL` qiymati `gpt-4.1` edi. Model nomini env da almashtirish va kod mosligini sinash shart. Hozirgi kod Chat Completions ga `temperature` yuboradi; `gpt-6-luna` sahifasida standart `reasoning.effort` `medium`, Chat Completions da function calling faqat `reasoning_effort` `none` bo‘lganda ishlaydi. LEO function calling ishlatmaydi, lekin yangi model bilan haqiqiy chaqiriq sinovi kerak.

26-fevral 2027: `whisper-1` o‘chadi. Fayl transkripsiyasi uchun tavsiya: `gpt-transcribe`. Jonli oqim uchun tavsiya: `gpt-live-transcribe`. LEO hozir yozib olingan faylni `/audio/transcriptions` ga yuboradi, shuning uchun fayl yo‘li `gpt-transcribe`. Faqat model nomini almashtirish yetarli emas: kod foydalanuvchi til tanlaganda `language` maydonini yuboradi, rasmiy hujjat esa `gpt-transcribe` uchun `languages` maydonini talab qiladi va ikkalasini birga yubormaslikni aytadi.

Pul olishdan oldin: ishlaydigan mahsulot, tadbirkorlik maqomi, oferta va maxfiylik qoidasi. Kodda to‘lov, tarif, coin va admin panel yo‘q.

Bazaviy ssenariyda 12-oyda ham kichik zarar bor. Foyda bepul userlar xarajatini cheklash va reklamasiz o‘sishga bog‘liq. Bu faraz kodda tarif yo‘qligi sababli hali amalga oshmagan.

## 2. Bozor va auditoriya

DataReportal Digital 2026 Uzbekistan hisobotida 2025-yil oktabr holatiga 33,1 mln internet foydalanuvchisi ko‘rsatilgan. “Telegram eng keng tarqalgan messenjer” da’vosi shu sahifada tekshirilmadi.

Birinchi segment: IELTS va til o‘rganayotgan 16–25 yoshlilar. Ikkinchi: konspekt ulashadigan talaba guruhlari.

Muammo: fikr, so‘z va konspekt Saved Messages, galereya va daftarlarga sochilib ketadi.

Bozor hajmi (nechta talaba to‘laydi) o‘lchanmagan. Buni 20 ta suhbat va birinchi to‘lovlar ko‘rsatadi.

## 3. Raqobatchilar

| Mahsulot | Narx (oyiga, AQSH) | Kuchli tomoni | LEO uchun bo‘shliq |
| --- | --- | --- | --- |
| Telegram Saved Messages | Bepul | Odat bo‘lgan, tez | Tartib, AI javob va takrorlash cheklangan |
| Notion | Plus $12, yillik to‘lovda $10; talabaga Plus bepul | Moslashuvchan, jamoaviy | Yangi userga murakkab bo‘lishi mumkin |
| Quizlet | Plus $7.99 yoki yiliga $35.99 | Flashcard va test | Kundalik va shaxsiy xotira asosiy vazifasi emas |
| Readwise | To‘liq tarif $9.99 (yillik) | O‘qilgan matnni takrorlash | Ingliz tilidagi o‘quvchiga qaratilgan |
| Reflect / Mem | $10 (yillik) / bepul, $9 va $29 | AI bilan eslatmalar | Dollarda to‘lov |
| Day One | Bepul; yiliga $49.99 yoki $74.99 | Sifatli kundalik | O‘qish va guruh funksiyasi markazda emas |

Oxirgi ustun biznes gipotezasi, foydalanuvchi bilan tekshirilmagan. Narxlar o‘zgaradi; qisman uchinchi tomon manbalaridan olingan. Mahalliy o‘zbek raqobatchilari tizimli tekshirilmadi. Ushbu tuzatishda raqobatchi narxlari qayta tekshirilmadi.

### LEO nima bilan farq qiladi

- Saytda yoki Telegramda yozish yoxud gapirish mumkin. Bot matn va ovozni hozir faqat Inbox kutubxonasiga saqlaydi; polka tanlash yo‘q.
- Interfeys o‘zbek, rus va ingliz tillarida. To‘lov kodi yo‘q, shuning uchun so‘mda to‘lov hali mahsulot xususiyati emas.
- Kodda zanjirning bir qismi bor: yozuv, qidiruv, o‘qish kartochkalari, AI yordamchi va qo‘lda yoziladigan kitob. Planner, haftalik xulosa va to‘lovli AI kitob paketi yo‘q.
- Kutubxona shaxsiy, tanlangan a’zolar uchun yoki public bo‘lishi mumkin. Public kutubxonani Explore da ko‘rish uchun kirish talab qilinadi.

Ochiq xavf: bularni raqobatchi ko‘chirishi mumkin. Himoya userning to‘plangan bilimi, odati va hamjamiyatda.

### Nima bor va nima qo‘shiladi

Kodda allaqachon bor, reja esa buni yangi ish deb yozgan yoki umuman aytmagan:

- Lug‘at, kartochka va oddiy tarjima testi `/learning` da.
- Kutubxonani taklif havolasi bilan ulashish, Explore, like, saqlash va shikoyat.
- Bilim bog‘lanishlari: `/connections` sahifasi va `/api/graph` ro‘yxati. Bu interaktiv graf emas.
- Kitob studiyasida tahlil, mundarija, qoralama, tahrir, versiyalar va PDF/DOCX eksport.
- Telegram Mini App: `initData` orqali kirish, `ready()` va `expand()`.

Avval qo‘shiladi: botdan polkaga saqlash, parolni almashtirish va tiklash, hisobni o‘chirish, planner.

Keyin: to‘lovli AI kitob paketi (muqova, varaqlash, oylik AI amal limiti), haftalik xulosa, botda kunlik takrorlash, “bir yil oldin”, guruh challenge, forward qilingan xabarni saqlash.

Hozir alohida katta mahsulot sifatida qurilmaydi: alohida mobil ilova va ijtimoiy lenta. Bog‘lanishlar ro‘yxati allaqachon bor; uni katta grafga aylantirish keyinga qoladi.

## 4. Hozirgi holat

Kod: `origin/main` `9e91247`. Quyidagi jadval shu kodga asoslangan. Jonli to‘liq sinov ushbu hujjatda qayta o‘tkazilmagan.

| Qism | Holat |
| --- | --- |
| Ro‘yxat, kirish, onboarding, maqsad (`memories` / `study` / `both`) | Kodda bor |
| Yozuv, kutubxona, to‘plam, qidiruv, sevimlilar, xotiralar | Kodda bor. Interfeys `GET /api/thoughts?page_size=100` bilan oxirgi 100 yozuvni yuklaydi |
| Ulashish, taklif, Explore, like, saqlash, shikoyat | Kodda bor |
| Fayl: PDF, DOCX, TXT, rasm, audio | Kodda bor. Standart chegara 25 MB. Vercelda so‘rov tanasi taxminan 4.5 MB, audio 4 MB |
| Kitob studiyasi | Kodda bor: boblar, material, AI tahlil, mundarija, qoralama, tahrir, versiya, PDF va DOCX. Muqova va varaqlash yo‘q. AI chaqiriqlari kunlik limitga kirmaydi |
| O‘qish | Kodda bor: lug‘at, kartochka, oddiy test, maqsad, speaking/writing/reading mashqi. Lug‘at `topic: "ielts"` bilan saqlanadi. Interfeysda so‘z va maqsadni o‘chirish tugmasi yo‘q, API da o‘chirish bor |
| AI yordamchi | Kodda bor: saqlangan materialdan qidiradi, manba ko‘rsatadi. Kalit bo‘lmasa javob o‘ylab topilmaydi |
| Ovozdan matn | Kodda bor: veb va bot. Tillar: en, ru, uz yoki auto |
| Google login | Kodda bor: `/api/auth/google/start`, callback, session, link. 30-dekabrda jonli health `google_oauth_configured: true` |
| Telegram bot | Kodda bor: ulash, matn, ovoz, `/ask`, til. Hammasi Inbox ga tushadi. Rasm va hujjat qabul qilinmaydi |
| Mini App login | Kodda bor: `POST /api/auth/telegram`. Ulanmagan hisob 404 oladi |
| Kunlik limit | Kodda bor, hammaga bir xil: `ASSISTANT_DAILY_LIMIT=50`, `TRANSCRIPTION_DAILY_LIMIT=30`. Transkripsiya soatiga 20 so‘rov |
| AI va ovoz kaliti | 30-dekabrda jonli `ai_configured` va `transcription_configured` true, assistant status `generation_configured: true`. Jonli yaratilgan javob ushbu tuzatishda sinalmagan. 27-dekabr hisobotida kalit `401 invalid_api_key` bilan rad etilgan edi |
| Parol tiklash | Ishlamaydi. `POST /api/auth/forgot-password` va `POST /api/auth/reset-password` doim 503. Sahifalar “Not available yet”. Kirish kartasida forgot-password havolasi yo‘q |
| Parol almashtirish | Yo‘q. Sozlamalarda forma yo‘q |
| Hisobni o‘chirish | Yo‘q |
| Planner, coin, to‘lov, tarif, admin | Yo‘q |
| Saqlash kvotasi 100 MB / 1 GB | Yo‘q |
| Telefon interfeysi | 30-dekabr status auditida qisman: landing va login 360 px da gorizontal toshmagan; to‘liq jonli telefon o‘tishi qilinmagan |
| Testlar | 30-dekabr auditida 120 backend testi o‘tgan, TypeScript toza, lintda 2 xato. Ushbu tuzatish testlarni qayta ishga tushirmagan |
| Joylashuv | Production hozir Vercel manzilida ishlaydi. Repoda Coolify + Docker Compose va shifrlangan backup bor; DNS VPS ga o‘tgani bu hujjatda tasdiqlanmagan |
| Hujjatlar | `README.md` hali Google OAuth va Telegram “tayyor, lekin jonli emas” deb yozadi. Bu `origin/main` kodiga va jonli health ga mos emas |

Standart model nomlari kodda: `AI_MODEL=gpt-4o-mini`, `TRANSCRIPTION_MODEL=whisper-1`, `EMBEDDING_MODEL=text-embedding-3-small`. Production env bu standartlardan farq qilishi mumkin.

## 5. Mahsulot va tariflar

Quyidagi Free/Pro jadvali reja. Kodda tarif, to‘lov holati va Free/Pro limiti yo‘q. Hozir AI va ovoz limiti barcha foydalanuvchilar uchun bir xil env qiymati.

| Imkoniyat | Free (reja) | Pro (reja) | Kod holati |
| --- | --- | --- | --- |
| Yozuv, kutubxona, qidiruv, ulashish | Bor | Bor | Kodda bor |
| Eksport | Bor | Bor | Kitob PDF/DOCX; kutubxona Markdown |
| Kitobni qo‘lda yozish, PDF/DOCX | Bor | Bor | Kodda bor |
| Planner odatlari | 5 ta | Cheksiz | Planner yo‘q |
| AI so‘rov | 3 / kun | 20 / kun | Hozir hammaga kuniga 50 yordamchi so‘rov. Studiya AI limitsiz |
| Ovozdan matn | 10 daqiqa / oy | 150 daqiqa / oy | Hozir daqiqa emas, so‘rov soni: kuniga 30, soatiga 20 |
| AI kitob: mundarija, boblar, yakuniy tekshiruv, varaqlash, muqova | Yo‘q | Oyiga 100 AI amali | Qisman studiya bor; muqova, varaqlash va 100 lik limit yo‘q |
| Haftalik AI xulosa | Yo‘q | Bor | Yo‘q |
| Quiz va flashcard | Haftada 1 to‘plam | Haftada 20 to‘plam | Kartochka va oddiy test bor, haftalik to‘plam limiti yo‘q |
| Xotira | 100 MB | 1 GB | Foydalanuvchi kvotasi yo‘q |

| Muddat | Narx (so‘m) | Oyiga taxminan |
| --- | --- | --- |
| 1 oy | 39 000 | 39 000 |
| 3 oy | 99 000 | 33 000 |
| 6 oy | 179 000 | 30 000 |
| 12 oy | 299 000 | 25 000 |

Narxlar reja, kodda yo‘q. 30 kun Pro sinov (AI kitob amali jami 20 ta). Pro tugasa ma’lumot o‘chmaydi.

Coin: ro‘yxat +5, do‘st 3 kun faol bo‘lsa +10; 50 coin = 7 kun Pro, oyiga ko‘pi bilan 2 marta. Pulga almashtirilmaydi. Coin kodi yo‘q.

AI kitob rejasi: muallif, janr, 1-2-3 boblar; AI savol beradi va qoralama taklif qiladi, user tasdiqlaydi. AI voqea to‘qimaydi. Hozirgi studiya materialdan qoralama yozadi va “voqea qo‘shma” ko‘rsatmasini yuboradi; foydalanuvchi tasdig‘isiz qoralama bob matniga yozilishi mumkin. Muallif va janr maydonlari alohida mahsulot oqimi sifatida yo‘q.

## 6. Daromad, to‘lov va huquqiy qism

To‘lov: asoschining kartasiga o‘tkazma + chek; admin bank ilovasida pulni ko‘rib tasdiqlaydi. User kartasi saqlanmaydi. Bu jarayonning kodi yo‘q.

Telegram ichida raqamli xizmat faqat Telegram Stars bilan sotiladi. Mini app’da karta to‘lovi va narx ko‘rsatilmaydi; saytga yo‘naltirish qoidaga zid emasligini ham tekshiring.

2026-yil ma’lumotiga ko‘ra o‘zini o‘zi band qilganlar va YaTT uchun aylanma solig‘i 1%. Obuna sotish ruxsat etilgan faoliyatga kirishini, karta o‘tkazmasi va fiskal chek tartibini buxgalter bilan tasdiqlang. Bu qator ushbu tuzatishda qayta tekshirilmadi.

Vercel Hobby notijorat uchun: pul olishdan oldin Vercel Pro yoki VPS. Repoda Coolify VPS compose bor.

18 yoshdan kichiklar: ota-ona roziligi, public kontentda moderatsiya. Kodda yosh tekshiruvi yo‘q. Public kutubxona uchun shikoyat va bloklash bor.

## 7. Xarajat, foyda va zarar

Farazlar asl rejadan qoldi: $1 = 12 500 so‘m; o‘rtacha tushum 33 000 so‘m; AI xarajati pullik userga $0.50, faol bepul userga $0.04 oyiga; soliq 1%; doimiy xarajat $21 (Vercel Pro $20 va domen $1); reklama $50. Asoschi vaqti va bank komissiyasi hisobga olinmagan.

Rasmiy OpenAI narxlari, 30-dekabr 2026:

- `gpt-6-luna` Standard, 272 ming tokengacha: 1 mln kirish tokeni $0.10, 1 mln chiqish tokeni $0.50. Rejadagi chat narxi shu.
- `whisper-1`: daqiqasiga $0.006. Reja shu eski narxni olgan.
- `gpt-transcribe`: daqiqasiga $0.0045. Model almashtirilgach ovoz farazi yangilanishi kerak.
- `gpt-4.1` Standard: 1 mln kirish $2.00, 1 mln chiqish $8.00. Bu joriy production modeli bo‘lsa, $0.50 / $0.04 AI farazi qayta hisoblanishi kerak.

| Ko‘rsatkich | 3-oy | 6-oy | 12-oy baza | 12-oy yomon | 12-oy yaxshi |
| --- | --- | --- | --- | --- | --- |
| Oylik faol | 250 | 750 | 2 000 | 1 000 | 2 000 |
| To‘lov ulushi | 3% | 3% | 3% | 2% | 5% |
| Reklama | $50 | $50 | $50 | $50 | $0 |
| Pullik | 8 | 22 | 60 | 20 | 100 |
| Tushum, so‘m | 264 ming | 726 ming | 1,98 mln | 660 ming | 3,30 mln |
| Xarajat, so‘m | 1,06 mln | 1,40 mln | 2,25 mln | 1,51 mln | 1,87 mln |
| Foyda / zarar | −797 ming | −670 ming | −272 ming | −849 ming | +1,43 mln |

Bu jadval qayta hisoblanmagan. Bitta pullik userdan bevosita xarajatdan keyin ~26 400 so‘m qoladi. 3% konversiyada unga 32 bepul user to‘g‘ri keladi va ~10 300 so‘m qoladi.

Zararsizlik (3%): reklama bilan ~87 pullik, reklamasiz ~26 pullik.

Birinchi yil uchun taxminan 6–8 mln so‘m zaxira rejalang; bu o‘rtacha zarardan qo‘pol hisob.

Eng muhim dastaklar: to‘lov ulushini oshirish, userlarning qayta to‘lashi va bepul ovoz limiti. Hozirgi kod daqiqa emas, so‘rov sonini cheklaydi. 6 va 12 oylik tarif pulni oldindan beradi, lekin oylik o‘rtacha tushumni kamaytiradi.

Stop qoidasi: 3 oy to‘lovdan keyin konversiya 1% dan past bo‘lsa, reklamani to‘xtatib, qiymat va auditoriyani qayta ko‘ring.

## 8. Admin panel

Bu bo‘lim reja. Kodda admin panel, 2 bosqichli admin kirish, to‘lov navbati va AI ni to‘xtatish tugmasi yo‘q.

Reja:

- Bitta admin, 2 bosqichli kirish.
- To‘lovlar: chek navbati, takroriy chek, tasdiqlash, rad etish, qaytarish.
- Userlar va obunalar: tarif, muddat, coin, bloklash, o‘chirish so‘rovi.
- Ko‘rsatkichlar: 7-kun qaytish, tushum, AI xarajati, AI’ni to‘xtatish tugmasi.
- Shikoyat, yordam, e’lon, xatolar, backup, admin jurnali. Parol va shaxsiy yozuvlar ko‘rinmaydi.

Kodda bor yaqin qismlar: public kutubxona shikoyati `library_reports`, a’zoni bloklash, Coolify yo‘lidagi kunlik shifrlangan `pg_dump`. Bular admin panel emas.

## 9. Yo‘l xaritasi

| Vaqt | Ish | O‘tish sharti |
| --- | --- | --- |
| 14-yanvargacha | `AI_MODEL` ni `gpt-6-luna` ga o‘tkazish (`gpt-4.1` va standart `gpt-4o-mini` ikkalasi ham shu kuni o‘chadi), AI va ovozni jonli sinash, telefon interfeysi, saqlash xatolari. Chat Completions so‘rovini yangi modelda tekshirish | Ro‘yxat → yozuv → AI javob telefonda ishlaydi |
| Yanvar oxiri | Parol almashtirish va tiklash, hisobni o‘chirish, botdan polkaga saqlash | 20 suhbat, 20 sinovchi |
| Fevral | Planner va statistika; 26-fevralgacha `TRANSCRIPTION_MODEL=gpt-transcribe` va `languages` maydoni | Sinovchilarning 25%+ i 7 kundan keyin qaytadi |
| Mart | Tarif limitlari, karta to‘lovi, admin, to‘lovli AI kitob paketi | Sinov to‘lovi boshdan oxir o‘tadi; Pro ochiladi |
| Aprel | Coin, taklif, haftalik xulosa | 10 pullik |
| May–Iyun | Botda takrorlash, guruh challenge. Mavjud `/learning` kartochka va testini kuchaytirish | 22+ pullik |
| Iyul–Dekabr | O‘quv markazlar, ambassadorlar, imtihon kampaniyasi | 60 pullik |

Bu jadval kuniga 1–2 soat uchun zich. Kechiksa, AI kitobdan boshqa yangi featurelarni suring. Model almashtirish sanalari surilmasin.

## 10. Marketing va kontent

Haftada 2 qisqa video va 3 Telegram post. Yakshanba tayyorlanadi. Faqat ishlayotgan funksiya ko‘rsatiladi. Reklama to‘lov ochilgach: 4 kreativ × $5, qolgan $30 eng arzon ro‘yxat berganiga. Reklamasiz kanallar: guruhdoshlar, kurs guruhlari, o‘quv markazlar.

| Davr | Mavzu | Kontent |
| --- | --- | --- |
| 4–10 yanvar | Muammo | V1, V2; 3 maqsad posti; Karusel 1 |
| 11–17 yanvar | O‘rganish | V3, V4; so‘z maslahati; Karusel 2 |
| 18–24 yanvar | Challenge | V5, V6; 7 kunlik challenge; Karusel 3 |
| 25–31 yanvar | Hamjamiyat | V7, V8; sinovchi fikri; Karusel 4 |
| Fevral | Planner | Odat challenge, haftalik statistika ekrani |
| Mart | AI kitob | “Yozuvlarimdan kitob qildim”, varaqlash videosi, Pro e’loni |
| Aprel–Iyun | Imtihon va taklif | Coin, do‘st bilan o‘qish, userlar hikoyasi |

Fevral planner kontenti va mart varaqlash videosi faqat shu funksiyalar chiqqandan keyin suratga olinadi. Hozir kitob studiyasida varaqlash yo‘q. V3 dagi so‘z qo‘shish va takrorlash `/learning` da bor.

### Video ssenariylar (20–30 soniya)

V1. 2027 rejangiz

- 0–3 s (hook): “2027 rejangiz fevralgacha yashaydimi?”, qo‘lda eski daftar.
- 3–22 s: “O‘tgan yilgi rejani eslaysizmi?” Do‘stlar jim. Telefonda LEO’ga 3 ta maqsad yozuv sifatida saqlanadi.
- Yakun (CTA): “Rejangizni hozir yozing.”

V2. Yo‘qolgan reja

- 0–3 s (hook): “31-dekabrda yozdim, 3-yanvarda unutdim.”
- 3–22 s: Yo‘qolgan qog‘oz, chalkash eslatmalar; keyin LEO’da qidirib topish.
- Yakun (CTA): “Yozing va yo‘qotmang.”

V3. 20 ta so‘z

- 0–3 s (hook): “Kecha yodlagan 20 so‘zdan nechtasi qoldi?”
- 3–22 s: Do‘st 3 tasini aytadi. LEO’da lug‘atga so‘z qo‘shish va takrorlash.
- Yakun (CTA): “Birinchi 10 so‘zingizni qo‘shing.”

V4. Konspekt qayerda

- 0–3 s (hook): “Imtihon ertaga, konspekt qayerda?”
- 3–22 s: Galereyada minglab rasm; LEO’da fan bo‘yicha kutubxona va qidiruv.
- Yakun (CTA): “Bitta fandan boshlang.”

V5. Do‘st bilan challenge

- 0–3 s (hook): “Kim bir kun o‘tkazsa, choy qo‘yadi.”
- 3–22 s: Ikki do‘st 7 kun har kuni qisqa yozuv qoldiradi. Bu tashqi challenge, ilovada challenge moduli yo‘q.
- Yakun (CTA): “Do‘stingizni belgilang.”

V6. Talabaning 1 kuni

- 0–3 s (hook): “Bir kunda miyamga nechta fikr keladi?”
- 3–22 s: Ertalab g‘oya, darsda konspekt, kechqurun xulosa: hammasi bitta joyda.
- Yakun (CTA): “Bugungi 1 fikringizni saqlang.”

V7. Ulashiladigan kutubxona

- 0–3 s (hook): “Guruhda konspektni 10 marta so‘rashadimi?”
- 3–22 s: Kutubxona yaratish va taklif havolasini do‘stga yuborish.
- Yakun (CTA): “Guruhdoshingizni chaqiring.”

V8. Nega qurdik

- 0–3 s (hook): “Yaxshi fikrlarim doim yo‘qolardi.”
- 3–22 s: Asoschi kamerada o‘z hikoyasini aytadi va ilovani ko‘rsatadi.
- Yakun (CTA): “Sinab ko‘ring va nima yetishmasligini yozing.”

### Tayyor Telegram postlar

Nega LEO

Yaxshi fikr keladi, “keyin yozaman” deysiz va yo‘qoladi. LEO shuning uchun: yozing, saqlang, kerak payti toping. Sinab ko‘ring va bitta fikringizni yozing.

3 ta maqsad

2027 uchun 10 ta emas, 3 ta maqsad tanlang. Har biriga bitta kunlik kichik ish qo‘shing. Uchtasini hozir LEO’ga yozing.

So‘z yodlash

Bir kunda 50 so‘z emas, 10 so‘z. Har biriga bitta o‘z misolingiz. Ertaga va 3 kundan keyin takrorlang. Bugungi 10 so‘zni qo‘shing.

Challenge

7 kunlik o‘qish challenge boshlandi: har kuni bitta yozuv. Qo‘shilsangiz, izohda “+” qoldiring.

Fikringiz

LEO’da sizga nima noqulay yoki nima yetishmaydi? Bitta gap yozing, eng ko‘p so‘ralganini birinchi qilamiz.

### Karuseller (5 slayd)

1. 2027 rejasini yozish: nega unutiladi; 3 maqsad; kunlik kichik ish; haftalik tekshiruv; yozib qo‘yish.
2. So‘z yodlashda 5 xato: juda ko‘p; takrorlamaslik; misolsiz; ovozsiz; natijani belgilamaslik.
3. Konspektni tartiblash: fan bo‘yicha kutubxona; sana; 3 qatorli xulosa; savol yozish; haftalik takror.
4. Fikrni yo‘qotmaslik: darhol yozish; bitta joy; teg; haftada ko‘rib chiqish; keraklisini kitob yoki loyihaga o‘tkazish.

### O‘lchov

Har yakshanba: ko‘rish, havolaga o‘tish, ro‘yxat, birinchi yozuv, 7-kun qaytish, pullik, reklama xarajati.

## 11. Xavflar

| Xavf | Chora |
| --- | --- |
| AI modeli o‘chishi yoki narx o‘zgarishi | Model nomi env’da. 14-yanvar: `gpt-4.1` va `gpt-4o-mini` → `gpt-6-luna`. 26-fevral: `whisper-1` → `gpt-transcribe`. Oylik tekshiruv. Limit bor, AI ni to‘xtatish tugmasi yo‘q. Studiya AI limitga kirmaydi |
| Userlar qaytmasligi | Planner va takrorlash, har hafta 3 user bilan suhbat. Planner hali yo‘q; `/learning` da takrorlash bor |
| Ma’lumot sizishi yoki yo‘qolishi | Ruxsat testlari bor (`can_access`). VPS yo‘lida backup skripti bor. Tiklash sinovi ushbu hujjatda qilinmagan |
| Vaqt yetmasligi | Bir vaqtda bitta vazifa |
| To‘lov firibgarligi | Faqat bankdagi tushum bo‘yicha tasdiqlash. To‘lov kodi hali yo‘q |
| Parolni unutish | Tiklash 503. Hisobni qaytarish yo‘li yo‘q, toki tiklash ishga tushmaguncha |

## 12. Birinchi 7 kun

1. OpenAI kalitini tekshirish. Production health kalit sozlanganini ko‘rsatadi; jonli AI va ovoz javobini qayta sinash kerak.
2. `AI_MODEL` ni `gpt-6-luna` ga o‘tkazishdan oldin Chat Completions so‘rovini shu modelda sinash. 14-yanvargacha `gpt-4.1` va `gpt-4o-mini` qolmasin.
3. Telefonda signup → yozuv → kutubxona → qidiruv; xatolarni ro‘yxatlash.
4. 10 talaba bilan suhbat: nimani qayerda saqlaydi, nima uchun to‘laydi.
5. V1 va V2 ni suratga olish.
6. Buxgalterdan maqom va to‘lov tartibini so‘rash.

AI agentga birinchi vazifa (kod hali o‘zgartirilmagan):

```
Repo github.com/aksumaa/leo-platform, origin/main 9e91247.
OpenAI shuts down gpt-4.1 and gpt-4o-mini on 2027-01-14.
Recommended chat replacement: gpt-6-luna.
OpenAI shuts down whisper-1 on 2027-02-26.
Recommended file transcription replacement: gpt-transcribe.
Live transcription replacement: gpt-live-transcribe.
LEO currently uploads a finished recording, so use gpt-transcribe for that path.
Check every place a model or request parameter is used.
Chat calls go to /chat/completions with temperature.
Non-whisper transcription currently sends response_format=json, and sends language when the user picks one.
Official gpt-transcribe docs say languages replaces language; do not send both.
Keep model names in env vars.
Defaults in code are AI_MODEL=gpt-4o-mini and TRANSCRIPTION_MODEL=whisper-1.
Test with real tiny calls, open a PR, do not merge.
Report what you did not verify and which Vercel env I must change.
```

## Manbalar

30-dekabr 2026 holatida qayta ochilgan rasmiy manbalar:

- https://developers.openai.com/api/docs/deprecations — `gpt-4.1` va `gpt-4o-mini` 2027-01-14, almashtirish `gpt-6-luna`; `whisper-1` 2027-02-26, almashtirish `gpt-live-transcribe` yoki `gpt-transcribe`
- https://developers.openai.com/api/docs/models/gpt-4.1 — deprecated
- https://developers.openai.com/api/docs/models/gpt-6-luna — $0.10 / $0.50, Chat Completions
- https://developers.openai.com/api/docs/models/whisper-1 — $0.006 / daqiqa, deprecated
- https://developers.openai.com/api/docs/models/gpt-transcribe — $0.0045 / daqiqa
- https://developers.openai.com/api/docs/guides/speech-to-text — fayl transkripsiyasi, `languages` maydoni
- https://developers.openai.com/api/docs/pricing — `gpt-6-luna` narxi
- https://datareportal.com/reports/digital-2026-uzbekistan — 33,1 mln internet foydalanuvchisi, 2025-yil oktabr

Asl rejadagi, ushbu tuzatishda qayta ochilmagan manbalar:

- notion.com/pricing; ellieplanner.com/productivity-copilot/notion-pricing
- zemith.com/en/learn/quizlet-pricing; readwise.io/pricing
- frontdeskreview.com/software/note-taking-apps/reflect; academy.techpresso.co/reviews/is-mem-worth-it; fabric.so/comparison/day-one-pricing
- core.telegram.org/bots/payments-stars
- tezkun.uz/spravka/samozanyatye-2026

Asl rejadagi uchinchi tomon narx manbalari (`chatfin.ai`, `ai-api-hub.com`) rasmiy OpenAI sahifalari bilan almashtirildi.
