# SpeakUp — Vercel
1. Upload the contents of this folder to a new GitHub repository (package.json must be at the root).
2. Import the repository into Vercel, leave Root Directory at ./ and select Next.js.
3. Add MONGODB_URI (and AUTH_SECRET) in Environment Variables (MongoDB Atlas > Connect > Drivers). Allow Vercel network access in Atlas and use a dedicated database user.
4. Deploy. Check /api/health and register.

## Render (Web Service)
1. Build command: `npm ci && npm run build`, Start command: `npm start`, Node 22.
2. Environment: `.env.example` dagi o'zgaruvchilarni kiriting. Eng muhimlari: `MONGODB_URI`, `AUTH_SECRET`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `GEMINI_API_KEY`.
3. Render bepul rejasi 15 daqiqa kirilmasa uxlaydi. Uyg'onguncha sayt foydalanuvchini chiqarib yubormaydi (token saqlanadi va server tayyor bo'lguncha qayta uriniladi). Uxlamasligi uchun UptimeRobot kabi xizmatdan `https://SAYT/api/health` ni har 5 daqiqada ping qiling.

## Brevo
`BREVO_API_KEY` (SMTP & API > API Keys) va `BREVO_SENDER_EMAIL` (Brevo'da tasdiqlangan sender) kiritilsa: "Parolni unutdingizmi?" 6 xonali kodni emailga yuboradi. `EMAIL_VERIFY=1` bo'lsa ro'yxatdan o'tishda ham email tasdiqlanadi. Brevo sozlanmagan bo'lsa ro'yxatdan o'tish oldingidek tasdiqlashsiz ishlaydi, parolni tiklash esa mavjud emas.

## Ovoz
AI suhbatdosh o'zbekcha ovozi: `AISHA_API_KEY` bo'lsa Aisha, bo'lmasa yoki xato bersa Microsoft Edge ovozi (uz-UZ, kalit kerak emas), u ham ishlamasa brauzer ovozi.

Optional ADMIN_EMAIL and ADMIN_PASSWORD (both, password >=8) enable administration; optional GEMINI_API_KEY enables AI. Do not commit secrets. Local: copy .env.example to .env.local, fill MongoDB URI, npm ci, npm run dev.

The existing single-document database design is retained; concurrent updates from several server instances can return 503 and need retry. Run a single instance. Not intended for large production workloads.


## Yangi modullar

### 1. Advanced Speech Analysis
- Nutq ravonligi, tuzilishi, so‘z xilma-xilligi va mazmuniy to‘liqlik ko‘rsatkichlari.
- AI roziligi berilsa, transcript `/api/speech/coach` orqali sozlangan AI provayderiga yuboriladi.
- AI kaliti yoki rozilik bo‘lmasa, taxminiy lokal tahlil ishlaydi. Lokal ko‘rsatkichlar grammatikani yoki dalillar sifatini to‘liq baholamaydi.

### 2. AI Virtual Audience
- Uchta tinglovchi nutq matniga mos savol va munosabat bildiradi.
- AI rejimi uchun `GEMINI_API_KEY` kerak.
- AI ulanmagan bo‘lsa, demo reaksiyalari ko‘rsatiladi va interfeys buni alohida belgilaydi.

### 3. Advanced Analytics
- Oxirgi 10 mashqning o‘rtacha balli, nutq tezligi, mashq vaqti va ball dinamikasi.
- Yangi mashqlar bo‘yicha qo‘shimcha metrikalar foydalanuvchi sessiyasi bilan saqlanadi; eski sessiyalar ham ishlashda davom etadi.

## AI sozlash
1. `.env.example` faylidan nusxa olib, hosting muhitiga kerakli o‘zgaruvchilarni kiriting.
2. AI tahlili uchun `GEMINI_API_KEY` kiriting.
3. Foydalanuvchi AI rozilik belgisini o‘zi yoqmaguncha transcript AI provayderiga yuborilmaydi.
4. AI ishlamasa, lokal tahlil va demo auditoriya ishlashda davom etadi.

## Tekshiruv
- Backend sintaksisi: `node --check backend/server.js`
- Feature testlari: `npm run test:features` (Node.js 22.6+ talab qilinadi)
- Frontend ishlab chiqish: `npm run dev`
- Production build: `npm run build`


Audio yozuvlar va hamjamiyat funksiyasi `docs/advanced-features.md` da tushuntirilgan. AI ovoz yetkazilishi bo‘yicha bahoni mikrofonning ovoz balandligi dinamikasi va pauzalaridan taxmin qiladi; hozircha xom audiodan aniq pitch yoki talaffuz xatolarini aniqlamaydi.
