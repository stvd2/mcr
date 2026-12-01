# بوابة الإحالات الطبية وإدارة الأسرّة

منظومة متكاملة باللغة العربية (`RTL`) لإدارة الإحالات الطبية الصادرة والواردة وتوزيع الأسرّة الحية، مبنية على **React + Vite + Express + Drizzle ORM + PostgreSQL (Supabase) + Firebase Auth**.

## الأدوار الوظيفية الستة (RBAC)
1. **المدير الطبي (`medical_director`)**: لوحة قيادية حية بمؤشرات ورسوم بيانية للإحالات الصادرة والواردة والمنقولة وسعة الأسرّة المتبقية.
2. **المنسق (`coordinator`)**: استقبال وتصنيف الإحالات الواردة وتعيين الطبيب، سحب بيانات HIS، التحقق من الأهلية وتاريخ انتهاء الوثيقة، إدخال الرقم الوزاري، والمتابعة حتى الإغلاق.
3. **الطبيب (`physician` / `doctor`)**: إنشاء الإحالات الصادرة (مع إلزام بيانات التأمين الأساسية للزائر)، تعبئة نموذج شراء الخدمة، والرد السريري على الإحالات الواردة عبر نماذج `MCR20290` المعتمدة القابلة للطباعة.
4. **إدارة الأسرّة (`bed_manager` / `beds`)**: التحقق من توفر السرير، التسكين الداخلي والإغلاق الداخلي أو الحجز المبدئي، وتأكيد التسكين الفعلي أو التوجيه التلقائي عند عدم التوفر.
5. **التأمين (`insurance`)**: حصر الصلاحية في إدخال رمز `DRG` وكود التأمين ورموز `ICD` فقط للزوار غير المؤهلين ثم إعادة المعاملة للطبيب.
6. **مدير النظام (`sys_admin` / `admin`)**: اعتماد طلبات التسجيل الجديدة، إدارة الحسابات، مصفوفة الصلاحيات للأدوار الستة، والإعدادات التقنية.

## المتطلبات وبيئة التشغيل
- Node.js 20+
- قاعدة بيانات **PostgreSQL** (Supabase Session Pooler أو خادم PostgreSQL متوافق)
- مشروع **Firebase Authentication** (تفعيل مزود Google Sign-In)

### 1. إعداد المتغيرات البيئية والمصادقة
انسخ ملف `.env.example` إلى `.env` على الخادم فقط (لا ترفع `.env` إلى المستودع أبداً؛ ملف `.gitignore` يستبعد `.env*` تلقائياً):
- متغير قاعدة البيانات المفضل للتطبيق: `DATABASE_URL` مع `?sslmode=require`؛ أو المتغيرات البديلة `SQL_HOST`، `SQL_DB_NAME`، `SQL_USER`، `SQL_PASSWORD` و`SQL_SSL`
- متغيرات الترحيل الإداري (`Drizzle Kit`): `SQL_ADMIN_USER`، `SQL_ADMIN_PASSWORD`
- رابط التطبيق: `APP_URL`
- المصادقة (`Firebase Auth`): إعدادات تطبيق الويب في `firebase-applet-config.json` (`projectId`, `apiKey`, `authDomain`, `appId`) مع الحفاظ على ثبات الجلسة عبر `browserLocalPersistence`. على Vercel اضبط متغيرات الخادم السرية `FIREBASE_PROJECT_ID` و`FIREBASE_CLIENT_EMAIL` و`FIREBASE_PRIVATE_KEY`؛ يحوّل التطبيق تلقائيًا تسلسلات `\\n` في المفتاح الخاص إلى أسطر فعلية.

### 2. إنشاء/تحديث جداول قاعدة البيانات
```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```

يستخدم `src/db` اتصال `DATABASE_URL` مع تحقق من شهادة TLS افتراضيًا (`rejectUnauthorized: true`) ويقبل `SQL_SSL_CA` لشهادة CA موثوقة. لا يُسمح بتعطيل التحقق إلا محليًا عبر `SQL_ALLOW_INSECURE_TLS=true`، ويُرفض هذا الخيار في الإنتاج. يعود التطبيق تلقائيًا إلى متغيرات `SQL_*` عند غياب `DATABASE_URL`.

### 3. تهيئة مدير النظام ومزامنة مستخدمي Firebase
يتطلب السكريبت اعتماد Firebase Admin على الخادم (`FIREBASE_PROJECT_ID` و`FIREBASE_CLIENT_EMAIL` و`FIREBASE_PRIVATE_KEY`). عند إنشاء مدير النظام لأول مرة، يطبع كلمة المرور مرة واحدة فقط ولا يخزنها في المستودع:
```bash
SEED_ADMIN_EMAIL="admin@example.com" npm run seed:admin
```
ولمزامنة المستخدمين الموجودين في Firebase إلى جدول `users`:
```bash
npm run sync:users
```
لا يرقّي التسجيل العام أي مستخدم تلقائيًا إلى `sys_admin`. استخدم `npm run seed:admin` كإجراء Bootstrap إداري صريح على بيئة مصرح بها، ثم راجع الحساب وسجلاته قبل فتح التسجيل العام.

### 4. أوامر التشغيل والبناء والنشر
```bash
# تثبيت الاعتماديات
npm install

# فحص الأنواع والتحقق البرمجي
npm run lint

# تشغيل بيئة التطوير (Express + Vite على المنفذ 3000)
npm run dev

# بناء نسخة الإنتاج وتشغيلها
npm run build
npm run start
```

### 5. الرفع على مستودع GitHub
```bash
git remote set-url origin https://github.com/stvd2/mcr.git
git branch -M main
git push -u origin main
```
