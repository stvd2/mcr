# تقرير فحص المستودع وقاعدة البيانات والنشر

التاريخ: 2026-12-02

## المستودع

- المستودع: `stvd2/mcr`
- فرع GitHub: `main`
- أحدث Commit ظاهر عبر GitHub API: `8311607a02fe4d92b5dfb43471bbbe8c7369deee`
- رسالة Commit: `fix: configure Firebase Admin for Vercel`
- التعديلات المحلية الأخيرة لم تُثبت في GitHub؛ فحص `git status` المحلي تعذر بسبب `CreateProcessSecurityEnvironment failed (HRESULT = 0x80070020)`.

## قاعدة البيانات

- مشروع Supabase الوحيد المتاح عبر التكامل: `wassl-system`
- Project ref: `rtnzxmedlmymtgyzgmhp`
- الحالة: `ACTIVE_HEALTHY`
- لم يتم تنفيذ أي SQL أو Migration على هذا المشروع، لأنه ليس قاعدة `mcr`.
- لا توجد قاعدة `mcr` متاحة عبر تكامل Supabase الحالي.

## Vercel

- الفريق: `mcr25`
- المشروع: `mcr`
- مشروع Vercel مربوط بالمستودع `stvd2/mcr`.
- النشر الإنتاجي الحالي: `dpl_ChBRyBhNMvKZCWbpiEmVBVUCz4Qf`
- الحالة: `READY`
- Commit النشر الإنتاجي: `80c450f902819ccb5169ad081812433493c63c9f`
- النطاق الإنتاجي: `https://mcr-dusky.vercel.app`
- لم يتم إنشاء نشر جديد أو ترقية نشر جديد، لأن التعديلات المحلية غير موجودة على GitHub، ولأن قاعدة البيانات الصحيحة لـ mcr غير متاحة للتأكد من سلامة الترحيل.

## القرار الأمني

تم إيقاف الترحيل والنشر الجديد عمدًا. لم يتم لمس مشروع `wassl-system`، ولم يتم قراءة أو تضمين قيم الأسرار، ولم يتم دفع Commit غير متحقق منه إلى الإنتاج.
