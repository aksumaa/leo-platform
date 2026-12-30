# LEO: biznes, mahsulot va kontent rejasi

31-dekabr 2026, joriy kod bilan solishtirilgan yangilangan versiya.

Jamoa: asoschi + AI agent, kuniga 1–2 soat; admin bitta. Narxlar va statistika manbalari oxirida. Prognozlar taxmin, kafolat emas.

Tekshirilgan kod: `aksumaa/leo-platform`, `origin/main`, commit `ee072bf` (2026-12-30 23:48, Toshkent vaqti, UTC+5). Bu hujjatdagi “kodda bor / yo‘q” holati shu commitga asoslangan. Jonli sayt haqidagi gaplar 30-dekabr tekshiruvlariga, `docs/PROGRESS.md` va birlashtirilgan PR izohlariga tayanadi. Ushbu yangilashda testlar qayta ishga tushirilmagan va jonli AI javobi so‘ralmagan.

## 1. Xulosa va shoshilinch ishlar

LEO — talaba va o‘quvchilar uchun shaxsiy bilim, o‘qish va yozish platformasi. Asosiy mijoz — Next.js veb-ilova. Telegram bot va Telegram Mini App shu backend va shu PostgreSQL bazasidan foydalanadi. Foydalanuvchi yozadi yoki gapiradi, saqlaydi, qidiradi, takrorlaydi va kitob studiyasida yig‘adi.

14-yanvar 2027: OpenAI `gpt-4.1` va `gpt-4.1-2025-04-14` ni o‘chiradi. Tavsiya etilgan almashtirish: `gpt-6-luna`. `gpt-4o-mini` ham shu kuni o‘chadi. Kod yangi modellarga tayyor (#14): standart qiymatlar `AI_MODEL=gpt-6-luna` va `TRANSCRIPTION_MODEL=gpt-transcribe`, OpenAI dagi `gpt-6-luna` chaqiruvi `reasoning_effort=none` bilan yuboriladi. Production esa hali `gpt-4.1` va `whisper-1` da ishlaydi, chunki env dagi qiymat standartdan ustun. Egasi 2027-01-10 gacha ikkala modelni almashtirishni rejalashtirgan. Yangi modellar bilan haqiqiy chaqiriq hali sinalmagan.

26-fevral 2027: `whisper-1` o‘chadi. Fayl transkripsiyasi uchun tavsiya: `gpt-transcribe`. Jonli oqim uchun tavsiya: `gpt-live-transcribe`. LEO yozib olingan faylni `/audio/transcriptions` ga yuboradi, shuning uchun fayl yo‘li `gpt-transcribe`. Kod bu modelga `languages[]` maydonini yuboradi; provayder til ko‘rsatmasini rad etsa, so‘rovni usiz bir marta takrorlaydi. `whisper-1` `uz` tanlovini rad etgan; `gpt-transcribe` o‘zbek tilini qo‘llashi rasman e’lon qilinmagan.

Pul olishdan oldin: ishlaydigan mahsulot, tadbirkorlik maqomi, oferta va maxfiylik qoidasi. Kodda Free/Pro tarif limitlari, coin va admin panel bor. Karta orqali to‘lov, oferta va maxfiylik sahifalari hali yo‘q.

Bazaviy ssenariyda 12-oyda ham kichik zarar bor. Foyda bepul userlar xarajatini cheklash va reklamasiz o‘sishga bog‘liq. Free limiti kodda bor: kuniga 3 AI so‘rov va 3 transkripsiya.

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

- Saytda yoki Telegramda yozish yoxud gapirish mumkin. Bot saqlangan yozuvni polkaga (interfeysda “javon”) ko‘chirishni taklif qiladi va doimiy polkani eslab qoladi.
- Interfeys o‘zbek, rus va ingliz tillarida. To‘lov kodi yo‘q, shuning uchun so‘mda to‘lov hali mahsulot xususiyati emas.
- Kodda zanjirning bir qismi bor: yozuv, qidiruv, o‘qish kartochkalari, AI yordamchi va qo‘lda yoziladigan kitob. Planner, haftalik xulosa va to‘lovli AI kitob paketi yo‘q.
- Kutubxona shaxsiy, tanlangan a’zolar uchun yoki public bo‘lishi mumkin. Yangi yozuv odatda shaxsiy kutubxonaga tushadi. Public kutubxonani Explore da ko‘rish uchun kirish talab qilinadi.

Ochiq xavf: bularni raqobatchi ko‘chirishi mumkin. Himoya userning to‘plangan bilimi, odati va hamjamiyatda.

### Nima bor va nima qo‘shiladi

Kodda bor:

- Lug‘at, kartochka va oddiy tarjima testi `/learning` da.
- Kutubxonani taklif havolasi bilan ulashish, Explore, like, saqlash va shikoyat. Shikoyatlar admin panelda ko‘rinadi.
- Bilim bog‘lanishlari: `/connections` sahifasi va `/api/graph` ro‘yxati. Bu interaktiv graf emas.
- Kitob studiyasida tahlil, mundarija, qoralama, tahrir, versiyalar va PDF/DOCX eksport.
- Telegram Mini App: avtomatik kirish, Telegram orqali yangi hisob ochish yoki mavjud hisobni ulash.
- Botdan polkaga saqlash, parolni almashtirish va tiklash, hisobni o‘chirish.
- Admin panel, coin, do‘st taklifi va Free/Pro limitlari.

Avval qo‘shiladi: planner.

Keyin: to‘lovli AI kitob paketi (muqova, varaqlash, oylik AI amal limiti), haftalik xulosa, botda kunlik takrorlash, “bir yil oldin”, guruh challenge, forward qilingan xabarni saqlash.

Hozir alohida katta mahsulot sifatida qurilmaydi: alohida mobil ilova va ijtimoiy lenta. Bog‘lanishlar ro‘yxati allaqachon bor; uni katta grafga aylantirish keyinga qoladi.

## 4. Hozirgi holat

Kod: `origin/main` `ee072bf`. Quyidagi jadval shu kodga asoslangan. Jonli to‘liq sinov ushbu hujjatda qayta o‘tkazilmagan.

| Qism | Holat |
| --- | --- |
| Ro‘yxat, kirish, onboarding, maqsad (`memories` / `study` / `both`) | Kodda bor |
| Yozuv, kutubxona, to‘plam, qidiruv, sevimlilar, xotiralar | Kodda bor. Birinchi 100 yozuvdan keyin “yana ko‘rsatish” tugmasi chiqadi; eski yozuv qidiruvdan to‘g‘ridan-to‘g‘ri ochiladi. Qidiruv aloqasiz natijalarni olib tashlaydi (semantik o‘xshashlik kamida 0.35), sarlavha mosligi birinchi turadi. Yangi yozuv odatda eng so‘nggi shaxsiy kutubxonaga saqlanadi |
| Ulashish, taklif, Explore, like, saqlash, shikoyat | Kodda bor. Shikoyatlar admin panelda ko‘rinadi |
| Fayl: PDF, DOCX, TXT, rasm, audio | Kodda bor. Standart chegara 25 MB. Vercelda so‘rov tanasi taxminan 4.5 MB, audio 4 MB |
| Kitob studiyasi | Kodda bor: boblar, material, AI tahlil, mundarija, qoralama, tahrir, versiya, PDF va DOCX. Muqova va varaqlash yo‘q. AI chaqiriqlari kunlik AI limitiga kiradi |
| O‘qish | Kodda bor: lug‘at, kartochka, oddiy test, maqsad, speaking/writing/reading mashqi. Lug‘at `topic: "ielts"` bilan saqlanadi. Interfeysda so‘z va maqsadni o‘chirish tugmasi yo‘q, API da o‘chirish bor |
| AI yordamchi | Kodda bor: saqlangan materialdan qidiradi, manba ko‘rsatadi. Kalit bo‘lmasa javob o‘ylab topilmaydi |
| Ovozdan matn | Kodda bor: veb va bot. Tillar: en, ru, uz yoki auto. Rad etilgan til ko‘rsatmasisiz qayta urinadi |
| Google login | Kodda bor: `/api/auth/google/start`, callback, session, link. 30-dekabrda jonli health `google_oauth_configured: true` |
| Telegram bot | Kodda bor: ulash, matn, ovoz, `/ask`, `/settings`, `/coins`, `/invite`, til. Saqlagach 5 tagacha so‘nggi polka, yangi polka va ochish tugmasi chiqadi; tanlanmasa yozuv Inbox da qoladi. Ko‘chirishni bekor qilish va doimiy polka bor. Rasm va hujjat qabul qilinmaydi |
| Mini App login | Kodda bor: ulangan hisob `POST /api/auth/telegram` orqali avtomatik kiradi. Yangi user emailsiz hisob ochadi yoki mavjud hisobga kirib ulaydi. Sozlamalarda bir bosishda ulash va email-parol qo‘shish bor. Mini App qayta ochilganda ma’lumot yangilanadi |
| Tarif va limitlar | Kodda bor, server veb, Mini App va botda qo‘llaydi. Free: kuniga 3 AI, 3 transkripsiya, 100 MB. Pro: 20 AI, 30 transkripsiya, 2 GB. Kun 00:00 UTC (05:00 Toshkent) da yangilanadi. Transkripsiya soatiga ko‘pi bilan 20 so‘rov |
| AI va ovoz kaliti | 30-dekabr jonli tekshiruvida AI javobi, embedding va inglizcha transkripsiya ishlagan. 27-dekabrdagi `401 invalid_api_key` xatosi bartaraf etilgan. Production modellari: `gpt-4.1` va `whisper-1` |
| Parol tiklash | Kodda bor: kirish sahifasida havola, email orqali 30 daqiqalik bir martalik havola. Tiklash barcha sessiyalarni yopadi. `SMTP_*` sozlamalari kerak, ularsiz 503. Jonli email yetkazilishi tasdiqlanmagan |
| Parol almashtirish | Kodda bor: sozlamalarda joriy parol bilan, boshqa qurilmalar chiqariladi. Parolsiz hisob Google yoki bir martalik kod bilan tasdiqlab parol o‘rnatadi |
| Hisobni o‘chirish | Kodda bor: parol yoki qayta tasdiq (faqat Telegram hisobida bot kodi), ulashilgan kutubxonalar haqida ogohlantirish. Fayllar o‘chiriladi, boshqa a’zolar qo‘shgan kontent muallifida qoladi |
| Coin va do‘st taklifi | Kodda bor: `/coins` sahifasi, bot buyruqlari, `coin_ledger` tarixi |
| Admin panel | Kodda bor: `/admin`, 2FA, userlar, coin, shikoyatlar, jurnal. 8-bo‘limga qarang |
| Planner, karta to‘lovi | Yo‘q |
| Saqlash kvotasi | Kodda bor: Free 100 MB, Pro 2 GB. Limitdan oshganda fayllar saqlanadi, yangi yuklash to‘xtaydi |
| Telefon interfeysi | Kodda bor: yon menyu, 360 px da gorizontal toshish yo‘q, 44 px tugmalar, Mini App xavfsiz hududi va orqaga tugmasi. 1024 px dan tor ekranda pastki panel (asosiy, fikrlar, tez yozish, polkalar, qidiruv), bosh sahifada suriladigan polkalar qatori, ikki ustunli polkalar va bir bosishda polka tanlash. O‘zbekcha sanalar tuzatilgan. Lokal testlardan o‘tgan |
| Testlar | #23 da 215 backend va 75 Playwright testi, lint va build o‘tgan. #24 va #25 da tegishli testlar o‘tgan. Ushbu yangilash testlarni qayta ishga tushirmagan |
| Joylashuv | Production hozir Vercel manzilida ishlaydi. Repoda Coolify + Docker Compose va shifrlangan backup bor; DNS VPS ga o‘tgani bu hujjatda tasdiqlanmagan |
| Hujjatlar | `README.md` hali Google OAuth va Telegram “tayyor, lekin jonli emas” deb yozadi. Bu `origin/main` kodiga va jonli health ga mos emas |

Standart model nomlari kodda: `AI_MODEL=gpt-6-luna`, `TRANSCRIPTION_MODEL=gpt-transcribe`, `EMBEDDING_MODEL=text-embedding-3-small`. Production env da hali `gpt-4.1` va `whisper-1` turibdi; almashtirish 2027-01-10 gacha rejalangan.

## 5. Mahsulot va tariflar

AI, ovoz va xotira limitlari kodda ishlaydi. “Reja” deb belgilangan qiymatlar hali amalga oshmagan. Karta to‘lovi yo‘q: Pro hozir sinov, coin yoki admin orqali beriladi. Qoidalar `backend/app/services/usage.py` va `backend/app/services/coins.py` da.

| Imkoniyat | Free | Pro | Kod holati |
| --- | --- | --- | --- |
| Yozuv, kutubxona, qidiruv, ulashish | Bor | Bor | Kodda bor |
| Eksport | Bor | Bor | Kitob PDF/DOCX; kutubxona Markdown |
| Kitobni qo‘lda yozish, PDF/DOCX | Bor | Bor | Kodda bor |
| Planner odatlari | 5 ta (reja) | Cheksiz (reja) | Planner yo‘q |
| AI so‘rov | 3 / kun | 20 / kun | Kodda bor. Yordamchi va kitob studiyasi bitta limitni bo‘lishadi |
| Ovozdan matn | 3 / kun | 30 / kun | Kodda bor. So‘rov soni cheklanadi, daqiqa limiti yo‘q. Avvalgi reja: oyiga 10 / 150 daqiqa |
| AI kitob paketi: mundarija, boblar, yakuniy tekshiruv, varaqlash, muqova | Yo‘q (reja) | Oyiga 100 AI amali (reja) | Paket yo‘q. Hozirgi studiya AI ikkala tarifda kunlik AI limiti ichida ishlaydi. Muqova, varaqlash va alohida 100 lik limit yo‘q |
| Haftalik AI xulosa | Yo‘q | Bor (reja) | Yo‘q |
| Quiz va flashcard | Haftada 1 to‘plam (reja) | Haftada 20 to‘plam (reja) | Kartochka va oddiy test bor, haftalik to‘plam limiti yo‘q |
| Xotira | 100 MB | 2 GB | Kodda bor. Avvalgi rejada Pro 1 GB edi |

| Muddat | Narx (so‘m) | Oyiga taxminan |
| --- | --- | --- |
| 1 oy | 39 000 | 39 000 |
| 3 oy | 99 000 | 33 000 |
| 6 oy | 179 000 | 30 000 |
| 12 oy | 299 000 | 25 000 |

Narxlar reja, kodda yo‘q. Landing da Pro “Coming later” deb ko‘rsatilgan.

Sinov: har yangi odam 30 kun to‘liq Pro oladi; limitlar chiqishidan oldingi hisoblar ham 30 kun olgan. Sinovda alohida AI kitob limiti yo‘q. Avvalgi rejadagi jami 20 ta AI kitob amali faqat kelajakdagi AI kitob paketiga tegishli. Pro tugasa ma’lumot o‘chmaydi.

Coin kodda bor: ro‘yxat +5 (bir odamga bir marta), do‘st 3 xil kunda faol bo‘lsa taklif qilganga +10; 50 coin = 7 kun Pro, kalendar oyiga (UTC) ko‘pi bilan 2 marta. Pulga almashtirilmaydi. Taklif havolalari: `/?ref=CODE` va botda `/start ref_CODE`. Avval ko‘rilgan email, Google yoki Telegram hisobi qayta ro‘yxatdan o‘tsa sinov va coin olmaydi. Hisob o‘chgach faqat kalitli xesh qoladi; `JWT_SECRET` almashtirilsa bu yozuvlar mos kelmay qoladi.

AI kitob rejasi: muallif, janr, 1-2-3 boblar; AI savol beradi va qoralama taklif qiladi, user tasdiqlaydi. AI voqea to‘qimaydi. Hozirgi studiya materialdan qoralama yozadi va “voqea qo‘shma” ko‘rsatmasini yuboradi; foydalanuvchi tasdig‘isiz qoralama bob matniga yozilishi mumkin. Muallif va janr maydonlari alohida mahsulot oqimi sifatida yo‘q.

## 6. Daromad, to‘lov va huquqiy qism

To‘lov: asoschining kartasiga o‘tkazma + chek; admin bank ilovasida pulni ko‘rib tasdiqlaydi. User kartasi saqlanmaydi. Bu jarayonning kodi yo‘q. Admin hozir Pro ni qo‘lda, muddatsiz bera oladi.

Telegram ichida raqamli xizmat faqat Telegram Stars bilan sotiladi. Mini app’da karta to‘lovi va narx ko‘rsatilmaydi; saytga yo‘naltirish qoidaga zid emasligini ham tekshiring.

2026-yil ma’lumotiga ko‘ra o‘zini o‘zi band qilganlar va YaTT uchun aylanma solig‘i 1%. Obuna sotish ruxsat etilgan faoliyatga kirishini, karta o‘tkazmasi va fiskal chek tartibini buxgalter bilan tasdiqlang. Bu qator ushbu tuzatishda qayta tekshirilmadi.

Vercel Hobby notijorat uchun: pul olishdan oldin Vercel Pro yoki VPS. Repoda Coolify VPS compose bor.

18 yoshdan kichiklar: ota-ona roziligi, public kontentda moderatsiya. Kodda yosh tekshiruvi yo‘q. Public kutubxona uchun shikoyat va bloklash bor; admin shikoyatlarni ko‘radi va hisobni bloklay oladi.

## 7. Xarajat, foyda va zarar

Farazlar asl rejadan qoldi: $1 = 12 500 so‘m; o‘rtacha tushum 33 000 so‘m; AI xarajati pullik userga $0.50, faol bepul userga $0.04 oyiga; soliq 1%; doimiy xarajat $21 (Vercel Pro $20 va domen $1); reklama $50. Asoschi vaqti va bank komissiyasi hisobga olinmagan.

Rasmiy OpenAI narxlari, 30-dekabr 2026:

- `gpt-6-luna` Standard, 272 ming tokengacha: 1 mln kirish tokeni $0.10, 1 mln chiqish tokeni $0.50. Rejadagi chat narxi shu.
- `whisper-1`: daqiqasiga $0.006. Reja shu eski narxni olgan.
- `gpt-transcribe`: daqiqasiga $0.0045. Model almashtirilgach ovoz farazi yangilanishi kerak.
- `gpt-4.1` Standard: 1 mln kirish $2.00, 1 mln chiqish $8.00. Production 2027-01-10 gacha shu modelda qoladi, shu davrda haqiqiy AI xarajati $0.50 / $0.04 farazidan yuqori bo‘lishi mumkin.

Bu narxlar `backend/app/services/metering.py` dagi taxminiy hisob bilan mos.

| Ko‘rsatkich | 3-oy | 6-oy | 12-oy baza | 12-oy yomon | 12-oy yaxshi |
| --- | --- | --- | --- | --- | --- |
| Oylik faol | 250 | 750 | 2 000 | 1 000 | 2 000 |
| To‘lov ulushi | 3% | 3% | 3% | 2% | 5% |
| Reklama | $50 | $50 | $50 | $50 | $0 |
| Pullik | 8 | 22 | 60 | 20 | 100 |
| Tushum, so‘m | 264 ming | 726 ming | 1,98 mln | 660 ming | 3,30 mln |
| Xarajat, so‘m | 1,06 mln | 1,40 mln | 2,25 mln | 1,51 mln | 1,87 mln |
| Foyda / zarar | −797 ming | −670 ming | −272 ming | −849 ming | +1,43 mln |

Bu jadval qayta hisoblanmagan. Farazlar koddagi limitlardan oldin tuzilgan: kod ovozni daqiqa bilan cheklamaydi va har yangi userga 30 kun Pro beradi. Masalan, kuniga 3 ta 1 daqiqalik transkripsiya oyiga 90 daqiqa, `whisper-1` narxida $0.54 bo‘ladi. Haqiqiy xarajatni admin paneldagi hisob bilan solishtirish kerak. Bitta pullik userdan bevosita xarajatdan keyin ~26 400 so‘m qoladi. 3% konversiyada unga 32 bepul user to‘g‘ri keladi va ~10 300 so‘m qoladi.

Zararsizlik (3%): reklama bilan ~87 pullik, reklamasiz ~26 pullik.

Birinchi yil uchun taxminan 6–8 mln so‘m zaxira rejalang; bu o‘rtacha zarardan qo‘pol hisob.

Eng muhim dastaklar: to‘lov ulushini oshirish, userlarning qayta to‘lashi va bepul ovoz limiti. Hozirgi kod ovozni kunlik so‘rov soni bilan cheklaydi (Free 3, Pro 30). 6 va 12 oylik tarif pulni oldindan beradi, lekin oylik o‘rtacha tushumni kamaytiradi.

Stop qoidasi: 3 oy to‘lovdan keyin konversiya 1% dan past bo‘lsa, reklamani to‘xtatib, qiymat va auditoriyani qayta ko‘ring.

## 8. Admin panel

Admin panel `/admin` da bor (#15, #21, #24). Interfeys o‘zbek, rus va ingliz tillarida.

Kodda bor:

- Bitta admin, oddiy hisoblardan alohida. Google orqali kirish: faqat tasdiqlangan pochtasi `ADMIN_EMAIL` ga teng hisob kiradi, sessiya 7 kun saqlanadi va chiqishda bekor qilinadi. Bu yo‘l 2FA kodini so‘ramaydi, shuning uchun Google hisobining o‘zida 2 bosqichli tekshiruv yoqilgan bo‘lishi kerak.
- Zaxira yo‘l: parol va 6 xonali 2FA kodi. Sessiya 60 daqiqa, 5 xato urinishdan keyin 15 daqiqa blok. `ADMIN_EMAIL`, `ADMIN_PASSWORD` va `ADMIN_TOTP_SECRET` sozlanmaguncha panel o‘chiq.
- Userlar: qidiruv, filtr, saralash, tarif, ovoz daqiqalari, yuklamalar, kontent soni va taxminiy AI xarajati.
- Amallar: Pro ni qo‘lda berish (muddatsiz) va olib qo‘yish, hisobni bloklash va ochish. Bloklangan userning ma’lumoti saqlanadi.
- Coin: balanslar, tarix, takliflar va sabab ko‘rsatib qo‘lda tuzatish.
- Ko‘rsatkichlar: jami, 7 kunda yangi va faol, Pro va bloklangan userlar, 30 kunlik foydalanish va taxminiy AI xarajati. Hisob panel chiqqan kundan yuritiladi.
- Shikoyatlar: sabab, sana, kutubxonadagi shikoyatlar soni, egasi va shikoyatchi sahifasiga havola. Kutubxona public bo‘lmasa nomi yashiriladi.
- Admin jurnali. Parol va yozuv mazmuni ko‘rinmaydi.

Hali reja:

- To‘lovlar: chek navbati, takroriy chek, tasdiqlash, rad etish, qaytarish.
- Muddatli obuna va o‘chirish so‘rovi (user hisobini o‘zi o‘chira oladi).
- 7-kun qaytish ko‘rsatkichi, tushum, AI ni to‘xtatish tugmasi.
- Shikoyatni hal qilingan deb belgilash, yordam, e’lon, xatolar va backup bo‘limlari.

Paneldan tashqari: a’zoni bloklash va Coolify yo‘lidagi kunlik shifrlangan `pg_dump`.

## 9. Yo‘l xaritasi

| Vaqt | Ish | O‘tish sharti |
| --- | --- | --- |
| 2027-01-10 gacha | Production da `AI_MODEL=gpt-6-luna` va `TRANSCRIPTION_MODEL=gpt-transcribe` ni o‘rnatish (kod tayyor), AI va o‘zbekcha ovozni jonli sinash. Telefon interfeysi kodda tayyor; jonli tekshiruv va saqlash xatolari qolgan | Ro‘yxat → yozuv → AI javob telefonda ishlaydi |
| Yanvar oxiri | Parol almashtirish va tiklash, hisobni o‘chirish, botdan polkaga saqlash kodda tayyor. Qolgani: SMTP sozlamasini va jonli tiklash xatini tekshirish, suhbatlar | 20 suhbat, 20 sinovchi |
| Fevral | Planner va statistika | Sinovchilarning 25%+ i 7 kundan keyin qaytadi |
| Mart | Tarif limitlari va admin kodda tayyor. Qolgani: karta to‘lovi, to‘lovli AI kitob paketi | Sinov to‘lovi boshdan oxir o‘tadi; pullik Pro ochiladi |
| Aprel | Coin va taklif kodda tayyor. Qolgani: haftalik xulosa | 10 pullik |
| May–Iyun | Botda takrorlash, guruh challenge. Mavjud `/learning` kartochka va testini kuchaytirish | 22+ pullik |
| Iyul–Dekabr | O‘quv markazlar, ambassadorlar, imtihon kampaniyasi | 60 pullik |

Bu jadval kuniga 1–2 soat uchun zich. Kechiksa, AI kitobdan boshqa yangi featurelarni suring. Model almashtirish sanasi surilmasin.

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
| AI modeli o‘chishi yoki narx o‘zgarishi | Kod tayyor, production 2027-01-10 gacha `gpt-6-luna` va `gpt-transcribe` ga o‘tadi. Oylik tekshiruv. Tarif limitlari studiya AI ni ham qamraydi, admin xarajatni ko‘rsatadi. AI ni to‘xtatish tugmasi va ovoz uchun daqiqa limiti yo‘q |
| Userlar qaytmasligi | Planner va takrorlash, har hafta 3 user bilan suhbat. Planner hali yo‘q; `/learning` da takrorlash bor |
| Ma’lumot sizishi yoki yo‘qolishi | Ruxsat testlari bor (`can_access`). VPS yo‘lida backup skripti bor. Tiklash sinovi ushbu hujjatda qilinmagan |
| Vaqt yetmasligi | Bir vaqtda bitta vazifa |
| To‘lov firibgarligi | Faqat bankdagi tushum bo‘yicha tasdiqlash. To‘lov kodi hali yo‘q |
| Coin va sinovni suiiste’mol qilish | Bir odamga bir marta sinov va coin, o‘zini taklif qilish bloklanadi, admin jurnalni ko‘radi |
| Parolni unutish | Email orqali tiklash kodda bor. SMTP sozlanmaguncha ishlamaydi; jonli xat bilan tekshirish kerak |

## 12. Birinchi 7 kun

1. Vercel da `AI_MODEL=gpt-6-luna` va `TRANSCRIPTION_MODEL=gpt-transcribe` ni o‘rnatib, qayta deploy qilish (2027-01-10 gacha).
2. Yangi modellarda AI javobi va o‘zbekcha transkripsiyani, SMTP orqali parol tiklash xatini jonli sinash.
3. Telefonda signup → yozuv → polka → qidiruv va Telegram ichida Mini App; xatolarni ro‘yxatlash.
4. 10 talaba bilan suhbat: nimani qayerda saqlaydi, nima uchun to‘laydi.
5. V1 va V2 ni suratga olish.
6. Buxgalterdan maqom va to‘lov tartibini so‘rash.

AI agentga birinchi vazifa (model almashtirish kodi) #14 da bajarilgan. Keyingi vazifa:

```
Repo github.com/aksumaa/leo-platform, origin/main ee072bf.
The code for gpt-6-luna and gpt-transcribe is merged (PR #14).
After the owner switches the production env (planned by 2027-01-10),
check with an approved test account and tiny real calls:
one Uzbek AI answer and one short Uzbek transcription.
Report what passed, what failed and what you did not verify.
```

## Manbalar

30-dekabr 2026 holatida ochilgan rasmiy manbalar (ushbu yangilashda qayta ochilmagan):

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

Kod holati manbalari: `README.md`, `docs/PROGRESS.md`, `backend/app/services/coins.py`, `backend/app/services/usage.py` va #13–#15, #18, #19, #21–#25 PR lar.
