import React, { useMemo, useState } from 'react';
import { ShieldCheck, Send, Plus, X, CheckCircle2, Lock } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DRG_CATALOG, ICD_CATALOG } from '../../data/mockData';
import { StatusLabel } from '../shared/StatusText';

export const InsuranceWorkspace: React.FC = () => {
  const { state, hasPermission, submitInsuranceCoding } = useApp();
  const canEditInsurance = hasPermission('edit_insurance_coding');

  const insuranceCases = useMemo(() => {
    return state.referrals.filter(
      (r) =>
        r.status === 'routed_to_insurance' ||
        r.status === 'awaiting_physician_service_purchase' ||
        Boolean(r.insuranceCoding)
    );
  }, [state.referrals]);

  const [selectedId, setSelectedId] = useState<string>(
    insuranceCases.find((r) => r.status === 'routed_to_insurance')?.id ??
      insuranceCases[0]?.id ??
      ''
  );
  const activeCase =
    insuranceCases.find((r) => r.id === selectedId) ?? insuranceCases[0] ?? null;

  const [drgCode, setDrgCode] = useState<string>('');
  const [drgDescription, setDrgDescription] = useState<string>('');
  const [insuranceProvider, setInsuranceProvider] = useState<string>('');
  const [insuranceCode, setInsuranceCode] = useState<string>('');
  const [icdCodes, setIcdCodes] = useState<string[]>([]);
  const isDirectDrgCase = Boolean(
    activeCase && activeCase.patientEligibility !== 'visitor' && activeCase.noBedReason?.trim()
  );
  const [customIcd, setCustomIcd] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const loadCaseIntoForm = (id: string) => {
    setSelectedId(id);
    setSavedNotice(null);
    const found = insuranceCases.find((c) => c.id === id);
    if (found?.insuranceCoding) {
      setDrgCode(found.insuranceCoding.drgCode);
      setDrgDescription(found.insuranceCoding.drgDescription);
      setInsuranceProvider(found.insuranceCoding.insuranceProvider);
      setInsuranceCode(found.insuranceCoding.insuranceCode);
      setIcdCodes(found.insuranceCoding.icdCodes);
    } else {
      setDrgCode('');
      setDrgDescription('');
      setInsuranceProvider('');
      setInsuranceCode('');
      setIcdCodes([]);
    }
  };

  const handleDrgSelect = (code: string) => {
    setDrgCode(code);
    const match = DRG_CATALOG.find((d) => d.code === code);
    if (match) setDrgDescription(match.desc);
  };

  const handleAddIcd = (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean || icdCodes.includes(clean)) return;
    setIcdCodes((prev) => [...prev, clean]);
    setCustomIcd('');
  };

  const handleRemoveIcd = (code: string) => {
    setIcdCodes((prev) => prev.filter((c) => c !== code));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase || !canEditInsurance) return;
    if (!drgCode.trim() || (!isDirectDrgCase && (!insuranceCode.trim() || icdCodes.length === 0))) return;

    submitInsuranceCoding(activeCase.id, {
      drgCode: drgCode.trim(),
      drgDescription: drgDescription.trim(),
      insuranceCode: isDirectDrgCase ? '' : insuranceCode.trim(),
      insuranceProvider: isDirectDrgCase ? '' : insuranceProvider.trim(),
      icdCodes: isDirectDrgCase ? [] : icdCodes,
    });

    setSavedNotice(
      isDirectDrgCase
        ? `تم حفظ رمز DRG (${drgCode}) وإرسال المعاملة ${activeCase.id} إلى المنسق لإصدار الرقم الوزاري.`
        : `تم حفظ DRG (${drgCode}) وكود التأمين وICD وإعادة المعاملة ${activeCase.id} إلى الطبيب لتعبئة واعتماد نموذج شراء الخدمة.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Strict Scope Notice */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm text-slate-700">
          <Lock className="w-4 h-4 text-teal-700 shrink-0" />
          <span>
            نطاق صلاحية التأمين محصور في تسجيل رمز <strong>DRG</strong> وكود{' '}
            <strong>التأمين</strong> ورمز <strong>ICD</strong> فقط، ثم إرسال المعاملة إلى{' '}
            <strong>الطبيب</strong> لشراء الخدمة.
          </span>
        </div>
        <div className="text-xs text-slate-500 tabular-nums">
          بانتظار الترميز:{' '}
          <strong className="text-red-700">
            {insuranceCases.filter((c) => c.status === 'routed_to_insurance').length}
          </strong>{' '}
          · أُعيدت للطبيب:{' '}
          <strong className="text-teal-700">
            {
              insuranceCases.filter(
                (c) => c.status === 'awaiting_physician_service_purchase'
              ).length
            }
          </strong>
        </div>
      </div>

      {savedNotice && (
        <div className="flex items-center justify-between gap-4 bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-md text-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{savedNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setSavedNotice(null)}
            className="text-xs font-medium text-emerald-800 hover:underline"
          >
            إخفاء
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              طلبات ترميز DRG والتأمين ({insuranceCases.length})
            </h2>
          </div>

          <div className="divide-y divide-slate-100">
            {insuranceCases.map((ref) => {
              const isSelected = activeCase?.id === ref.id;
              return (
                <div
                  key={ref.id}
                  onClick={() => loadCaseIntoForm(ref.id)}
                  className={`p-4 cursor-pointer transition-colors ${
                    isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {ref.id}
                    </span>
                    <StatusLabel status={ref.status} />
                  </div>
                  <div className="text-sm font-medium text-slate-900 mt-1">{ref.patientName}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{ref.diagnosis}</div>
                  {ref.basicInsurance && (
                    <div className="text-xs font-mono text-slate-600 mt-1">
                      تأمين أساسي: {ref.basicInsurance.providerName} ·{' '}
                      {ref.basicInsurance.policyNumber}
                    </div>
                  )}
                </div>
              );
            })}
            {insuranceCases.length === 0 && (
              <div className="p-10 text-center text-sm text-slate-500">
                لا توجد طلبات موجهة لقسم التأمين حالياً.
              </div>
            )}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5"
        >
          {!activeCase ? (
            <div className="py-12 text-center text-sm text-slate-500">
              اختر معاملة من القائمة لتسجيل DRG وكود التأمين ورمز ICD.
            </div>
          ) : (
            <>
              <div className="pb-4 border-b border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {activeCase.id} · {activeCase.mrn}
                  </span>
                  <StatusLabel status={activeCase.status} />
                </div>
                <h3 className="text-base font-semibold text-slate-900">
                  {activeCase.patientName}
                </h3>
                <p className="text-xs text-slate-600">
                  التشخيص (للقراءة فقط): {activeCase.diagnosis}
                </p>
                {activeCase.basicInsurance && (
                  <p className="text-xs text-slate-600 font-mono tabular-nums">
                    وثيقة الزائر الأساسية: {activeCase.basicInsurance.providerName} ·{' '}
                    {activeCase.basicInsurance.policyNumber} · انتهاء:{' '}
                    {activeCase.basicInsurance.expiryDate}
                  </p>
                )}
              </div>

              {/* 1. DRG */}
              <div className="space-y-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-teal-700" />
                  <span>1. رمز المجموعة التشخيصية (DRG)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      اختيار رمز DRG المرجعي
                    </label>
                    <select
                      disabled={!canEditInsurance}
                      value={drgCode}
                      onChange={(e) => handleDrgSelect(e.target.value)}
                      className="w-full text-sm font-mono border border-slate-200 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-teal-700"
                    >
                      {DRG_CATALOG.length === 0 ? (
                        <option value="">لا يوجد كتالوج رسمي محمّل</option>
                      ) : DRG_CATALOG.map((item) => (
                        <option key={item.code} value={item.code}>
                          {item.code} — {item.desc.slice(0, 34)}...
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      رمز DRG المعتمد *
                    </label>
                    <input
                      type="text"
                      required
                      disabled={!canEditInsurance}
                      value={drgCode}
                      onChange={(e) => setDrgCode(e.target.value)}
                      className="w-full text-sm font-mono border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      وصف مجموعة DRG
                    </label>
                    <input
                      type="text"
                      required
                      disabled={!canEditInsurance}
                      value={drgDescription}
                      onChange={(e) => setDrgDescription(e.target.value)}
                      className="w-full text-sm border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                    />
                  </div>
                </div>
              </div>

              {!isDirectDrgCase && <>
              {/* 2. Insurance Code */}
              <div className="space-y-3 pb-4 border-b border-slate-100">
                <div className="text-sm font-semibold text-slate-900">2. كود التأمين</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      شركة / جهة التأمين
                    </label>
                    <input
                      type="text"
                      required
                      disabled={!canEditInsurance}
                      value={insuranceProvider}
                      onChange={(e) => setInsuranceProvider(e.target.value)}
                      className="w-full text-sm border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      كود التأمين / الموافقة *
                    </label>
                    <input
                      type="text"
                      required
                      disabled={!canEditInsurance}
                      value={insuranceCode}
                      onChange={(e) => setInsuranceCode(e.target.value)}
                      className="w-full text-sm font-mono border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                    />
                  </div>
                </div>
              </div>

              {/* 3. ICD */}
              <div className="space-y-3">
                <div className="text-sm font-semibold text-slate-900">3. رموز ICD</div>

                <div className="flex flex-wrap gap-2">
                  {ICD_CATALOG.length === 0 && (
                    <p className="text-xs text-amber-800">لا توجد قائمة ICD رسمية محمّلة؛ أدخل الرموز بعد التحقق من المصدر المعتمد.</p>
                  )}
                  {ICD_CATALOG.map((item) => {
                    const active = icdCodes.includes(item.code);
                    return (
                      <button
                        key={item.code}
                        type="button"
                        disabled={!canEditInsurance}
                        onClick={() =>
                          active ? handleRemoveIcd(item.code) : handleAddIcd(item.code)
                        }
                        className={`px-2.5 py-1.5 text-xs rounded-md border transition-colors text-right ${
                          active
                            ? 'border-teal-700 bg-teal-50 text-teal-900 font-medium'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="font-mono font-semibold">{item.code}</span> · {item.desc}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    disabled={!canEditInsurance}
                    value={customIcd}
                    onChange={(e) => setCustomIcd(e.target.value)}
                    placeholder="إضافة رمز ICD مخصص..."
                    className="flex-1 text-sm font-mono border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                  />
                  <button
                    type="button"
                    disabled={!canEditInsurance || !customIcd.trim()}
                    onClick={() => handleAddIcd(customIcd)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium border border-slate-300 text-slate-800 rounded-md hover:bg-slate-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {icdCodes.map((code) => (
                    <span
                      key={code}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono font-semibold bg-slate-100 text-slate-900 rounded"
                    >
                      <span>{code}</span>
                      {canEditInsurance && (
                        <button
                          type="button"
                          onClick={() => handleRemoveIcd(code)}
                          className="text-slate-500 hover:text-red-700"
                          aria-label={`إزالة ${code}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>
              </>}

              <div className="pt-4 border-t border-slate-200 flex justify-end">
                <button
                  type="submit"
                  disabled={!canEditInsurance || !drgCode.trim() || (!isDirectDrgCase && icdCodes.length === 0)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors disabled:bg-slate-200 disabled:text-slate-500"
                >
                  <Send className="w-4 h-4" />
                  <span>{isDirectDrgCase ? 'حفظ DRG وإرسال المعاملة للمنسق' : 'حفظ وإرسال المعاملة للطبيب (لتعبئة شراء الخدمة)'}</span>
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
