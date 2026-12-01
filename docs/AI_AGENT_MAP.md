# خريطة نظام وصل — حالة مراجعة WASSL-REV-002

**الإصدار المرجعي قبل الإصلاح:** `2f46b32`  
**النطاق:** إصلاحات محلية غير ملتزمة وغير منشورة

## طبقات النظام

| الطبقة | الملفات الأساسية | المسؤولية | الحالة الحالية |
|---|---|---|---|
| الواجهة | `src/App.tsx`, `src/context/AppContext.tsx`, `src/components/` | جلسة Firebase، عرض الأدوار، استدعاء API، حالة الواجهة | الواجهة ليست حدًا أمنيًا؛ التفويض يجب أن يبقى في الخادم |
| المصادقة | `src/middleware/auth.ts`, `src/lib/firebase-admin.ts` | تحقق Firebase وربط المستخدم بصف PostgreSQL | التسجيل العام لم يعد يرقّي أول مستخدم تلقائيًا |
| API | `server.ts`, `api/index.ts` | health، الجلسة، الحالة، الإحالات، المرفقات، النقل، الإدارة | `/api/state` أصبح يمر عبر تصفية خادمية؛ يلزم اختبار سلوكي لكل دور |
| الوصول للبيانات | `src/db/repository.ts` | Drizzle queries، المعاملات، الأحداث، التدقيق، الإشعارات | تحقق أهلية النقل صار مطبقًا لكل الأدوار المسموح لها |
| الصلاحيات | `src/types/rbac.ts`, `src/data/mockData.ts` | الأدوار والصلاحيات الافتراضية | تحديث النقل يشترط `manage_ambulance_transfers` تحديدًا |
| قاعدة البيانات | `src/db/schema.ts`, `src/db/index.ts`, `drizzle/` | PostgreSQL، TLS، الجداول، RLS، الفهارس | TLS يتحقق من الشهادة افتراضيًا؛ لم تُختبر قاعدة فعلية |
| البناء والنشر | `vite.config.ts`, `vercel.json`, `package.json` | Vite، Vercel rewrite، build/lint | `__dirname` عولج؛ تحذير chunk كبير ما زال قائمًا |

## الإصلاحات المنفذة

| النتيجة | الإصلاح | الدليل | الاختبار |
|---|---|---|---|
| R-01 | إضافة `src/utils/stateAccess.ts` وتصفية `/api/state` حسب الدور والهوية | `server.ts`, `stateAccess.ts` | `npm run lint` و`npm run build`؛ اختبار API الحقيقي غير منفذ |
| R-02 | قصر مسار النقل على `manage_ambulance_transfers` وفرض أهلية الإحالة | `server.ts`, `src/db/repository.ts` | فحص الأنواع والبناء؛ اختبارات أدوار runtime غير منفذة |
| R-03 | إزالة ترقية أول مستخدم تلقائيًا إلى مدير | `src/middleware/auth.ts`, `README.md` | فحص الأنواع والبناء؛ اختبار Firebase غير منفذ |
| R-04 | جعل TLS موثق الشهادة افتراضيًا والسماح بالاستثناء محليًا فقط | `src/db/index.ts`, `.env.example`, `README.md` | فحص الأنواع والبناء؛ اتصال staging غير منفذ |
| R-05 | التحقق من Base64، الامتداد، الاسم، magic bytes، وإعادة التحقق عند التنزيل | `server.ts` | فحص الأنواع والبناء؛ فحص malware غير متوفر |
| R-09 | استبدال `__dirname` بـ `import.meta.dirname` | `vite.config.ts` | `npm run build` بلا تحذير ESM |

## ما لم يُنفذ

- فحص برمجيات خبيثة فعلي للمرفقات.
- نقل التخزين إلى Object Storage.
- ربط الإشعارات بالمستخدم بدل الدور الكامل.
- فصل هوية المدير الفعلية عن هوية العرض الإداري في التدقيق.
- تعطيل seed التجريبي التلقائي في الإنتاج.
- تقسيم chunk JavaScript الكبير.
- اختبارات API وRBAC والتكامل والتزامن.
- اتصال PostgreSQL أو اختبار RLS على `staging`.

## قواعد السلامة

- لا اتصال بقاعدة الإنتاج.
- لا SQL إنتاجي.
- لا commit أو push أو merge أو deploy.
- لا تستخدم بيانات مرضى حقيقية في الاختبارات.
- لا تغيّر مسار inbound أو نماذج الرد الطبي ضمن هذا الإصلاح.
