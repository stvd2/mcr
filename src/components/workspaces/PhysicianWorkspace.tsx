import React, { useMemo, useState } from 'react';
import {
  FilePlus2,
  ClipboardCheck,
  Stethoscope,
  Eye,
  CheckCircle2,
  AlertTriangle,
  Bell,
  ArrowLeft,
  Printer,
} from 'lucide-react';
import { useApp, computeOutboundInitialRouting } from '../../context/AppContext';
import {
  APPROVED_RESPONSE_TEMPLATES,
  ELIGIBILITY_LABELS,
  OUTBOUND_TYPE_LABELS,
} from '../../data/mockData';
import {
  MedicalDecisionType,
  OutboundReferralType,
  PatientEligibility,
  ReferralCase,
} from '../../types/rbac';
import { ClassificationText, StatusLabel } from '../shared/StatusText';
import { DrawerTab, ReferralDetailDrawer } from '../shared/ReferralDetailDrawer';

type PhysicianTab =
  | 'outbound_create'
  | 'outbound_tracking'
  | 'service_purchase'
  | 'inbound_review'
  | 'inbound_tracking';

export const PhysicianWorkspace: React.FC = () => {
  const {
    state,
    hasPermission,
    createOutboundReferral,
    completeServicePurchase,
    submitMedicalResponse,
    completeInboundClinicalProcedures,
  } = useApp();

  const canCreateOutbound = hasPermission('create_outbound_referral');
  const canServicePurchase = hasPermission('manage_service_purchase');
  const canRespondInbound = hasPermission('respond_inbound_medical');

  const [activeTab, setActiveTab] = useState<PhysicianTab>(() => {
    if (canCreateOutbound) return 'outbound_create';
    if (canServicePurchase) return 'service_purchase';
    return 'inbound_review';
  });

  const [drawerReferral, setDrawerReferral] = useState<ReferralCase | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('details');
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [outboundStep, setOutboundStep] = useState(1);

  const validateOutboundStep = (step: number): string | null => {
    if (step === 1 && (!mrn.trim() || !patientName.trim() || !nationalId.trim() || !outboundType || !patientEligibility)) {
      return 'يرجى إدخال هوية المريض واختيار نوع الإحالة وأهلية المريض.';
    }
    if (step === 2 && (!diagnosis.trim() || !age || Number(age) <= 0 || !gender)) {
      return 'يرجى إدخال التشخيص والعمر واختيار الجنس قبل الانتقال.';
    }
    if (step === 3 && (!departmentCode || !targetHospital.trim() || !requiredBedCategory || !requiredBedWardCode || !requiredBedType)) {
      return 'يرجى تحديد القسم والمستشفى وفئة السرير والقسم المطلوب قبل المراجعة.';
    }
    return null;
  };

  const goToOutboundStep = (nextStep: number) => {
    if (nextStep > outboundStep) {
      const error = validateOutboundStep(outboundStep);
      if (error) {
        setValidationError(error);
        return;
      }
    }
    setValidationError(null);
    setOutboundStep(Math.min(4, Math.max(1, nextStep)));
  };

  // Outbound creation form state
  const [mrn, setMrn] = useState('');
  const [patientName, setPatientName] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<'ذكر' | 'أنثى' | ''>('');
  const [outboundType, setOutboundType] = useState<OutboundReferralType | ''>('');
  const [patientEligibility, setPatientEligibility] = useState<PatientEligibility | ''>('');

  const [specialty, setSpecialty] = useState('');
  const [departmentCode, setDepartmentCode] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [clinicalSummary, setClinicalSummary] = useState('');
  const [visitorHealthStatus, setVisitorHealthStatus] = useState('');
  const [ventilatorHours, setVentilatorHours] = useState('');
  const [targetHospital, setTargetHospital] = useState('');
  const [requiredBedCategory, setRequiredBedCategory] = useState<'عناية' | 'عادي' | 'عزل' | ''>('');
  const [requiredBedWardCode, setRequiredBedWardCode] = useState('');
  const [requiredBedType, setRequiredBedType] = useState('');

  const departmentOptions = useMemo(() => {
    return state.departments;
  }, [state.departments]);

  const handleDepartmentChange = (code: string) => {
    setDepartmentCode(code);
    const matched = departmentOptions.find((department) => department.code === code);
    if (matched) setSpecialty(matched.nameAr);
  };

  const handleRequiredBedWardChange = (code: string) => {
    setRequiredBedWardCode(code);
    const matched = departmentOptions.find((department) => department.code === code);
    if (!matched) {
      setRequiredBedType('');
      setRequiredBedCategory('');
      return;
    }
    setRequiredBedType(matched.nameAr);
    if (
      matched.bedCategory === 'عناية' ||
      matched.bedCategory === 'عادي' ||
      matched.bedCategory === 'عزل'
    ) {
      setRequiredBedCategory(matched.bedCategory);
    }
  };

  const externalHospitalOptions = useMemo(
    () => state.hospitals.filter((h) => !h.isLocal),
    [state.hospitals]
  );

  // Service Purchase Tab state (for cases returned from Insurance)
  const servicePurchaseQueue = useMemo(
    () =>
      state.referrals.filter(
        (r) =>
          r.direction === 'outbound' &&
          (r.status === 'awaiting_physician_service_purchase' ||
            Boolean(r.insuranceCoding))
      ),
    [state.referrals]
  );
  const [selectedSpRefId, setSelectedSpRefId] = useState<string>(
    servicePurchaseQueue.find((r) => r.status === 'awaiting_physician_service_purchase')?.id ??
      servicePurchaseQueue[0]?.id ??
      ''
  );
  const [serviceCode, setServiceCode] = useState('');
  const [serviceDescription, setServiceDescription] = useState('');
  const [medicalJustification, setMedicalJustification] = useState('');
  const [preferredProvider, setPreferredProvider] = useState('');
  const [estimatedDays, setEstimatedDays] = useState('');

  // Inbound clinical review & post-reservation completion state
  const inboundQueue = useMemo(
    () => state.referrals.filter((r) => r.direction === 'inbound'),
    [state.referrals]
  );
  const [selectedInboundId, setSelectedInboundId] = useState<string>(
    inboundQueue.find(
      (r) =>
        r.status === 'pending_medical_review' ||
        r.status === 'bed_reserved_for_physician'
    )?.id ??
      inboundQueue[0]?.id ??
      ''
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [decision, setDecision] = useState<MedicalDecisionType | null>(null);
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [postReservationNotes, setPostReservationNotes] = useState('');

  const outboundReferrals = useMemo(
    () => state.referrals.filter((r) => r.direction === 'outbound'),
    [state.referrals]
  );

  const physicianReadyNotifications = useMemo(
    () =>
      outboundReferrals.filter(
        (r) => r.status === 'pending_receiving_hospital' && r.physicianNotifiedReady
      ),
    [outboundReferrals]
  );

  const routingPreview = useMemo(
    () => outboundType && patientEligibility
      ? computeOutboundInitialRouting(outboundType, patientEligibility)
      : { destinationLabel: 'أكمل بيانات نوع الإحالة والأهلية لعرض التوجيه' },
    [outboundType, patientEligibility]
  );

  const selectedInbound =
    inboundQueue.find((r) => r.id === selectedInboundId) ?? inboundQueue[0] ?? null;

  const selectedSpRef =
    servicePurchaseQueue.find((r) => r.id === selectedSpRefId) ??
    servicePurchaseQueue[0] ??
    null;

  const handleCreateOutbound = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (
      !mrn.trim() ||
      !patientName.trim() ||
      !nationalId.trim() ||
      !diagnosis.trim() ||
      !departmentCode
    ) {
      setValidationError(
        'يرجى تعبئة رقم الملف الطبي واسم المريض ورقم الهوية والتشخيص واختيار القسم.'
      );
      return;
    }

    if (!state.settings.hospitalName.trim()) {
      setValidationError('لم يُسجل اسم المنشأة الفعلي في إعدادات النظام؛ لم يتم إنشاء الإحالة.');
      return;
    }

    const stepError = [1, 2, 3].map(validateOutboundStep).find(Boolean);
    if (stepError) {
      setValidationError(stepError);
      return;
    }
    if (!outboundType || !patientEligibility || !gender || !requiredBedCategory || !departmentCode || !requiredBedType) return;

    let created: ReferralCase;
    try {
      created = await createOutboundReferral({
      mrn: mrn.trim(),
      patientName: patientName.trim(),
      nationalId: nationalId.trim(),
      age: Number(age),
      gender,
      outboundType,
      patientEligibility,
      basicInsurance: undefined,
      specialty,
      diagnosis: diagnosis.trim(),
      clinicalSummary:
        patientEligibility === 'visitor' && visitorHealthStatus.trim()
          ? [clinicalSummary.trim(), `الحالة الصحية للزائر: ${visitorHealthStatus.trim()}`]
              .filter(Boolean)
              .join(' — ')
          : clinicalSummary.trim(),
      vitals:
        patientEligibility === 'visitor' && ventilatorHours.trim()
          ? `ساعات التنفس الصناعي: ${ventilatorHours.trim()}`
          : '',
      targetHospital: targetHospital.trim(),
      requiredBedCategory,
      requiredBedType,
      });
    } catch (error) {
      setValidationError(error instanceof Error ? error.message : 'تعذر حفظ الإحالة في قاعدة البيانات.');
      return;
    }

    setBannerMessage(
      `تم إنشاء الإحالة الصادرة ${created.id} وتوجيهها تلقائياً إلى: ${routingPreview.destinationLabel}.`
    );
    setMrn('');
    setPatientName('');
    setNationalId('');
    setAge('');
    setGender('');
    setOutboundType('');
    setPatientEligibility('');
    setDepartmentCode('');
    setSpecialty('');
    setTargetHospital('');
    setRequiredBedCategory('');
    setRequiredBedWardCode('');
    setRequiredBedType('');
    setDiagnosis('');
    setClinicalSummary('');
    setVisitorHealthStatus('');
    setVentilatorHours('');
  };

  const handleSubmitServicePurchase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSpRef) return;
    completeServicePurchase(selectedSpRef.id, {
      isServicePurchase: true,
      serviceCode: serviceCode.trim(),
      serviceDescription: serviceDescription.trim(),
      medicalJustification: medicalJustification.trim(),
      preferredProvider: preferredProvider.trim(),
      estimatedDays: Number(estimatedDays),
      completedByPhysician: true,
    });
    setBannerMessage(
      `تم تعبئة واعتماد نموذج شراء الخدمة للطلب ${selectedSpRef.id} وإرساله إلى المنسق.`
    );
    setServiceCode('');
    setServiceDescription('');
    setMedicalJustification('');
    setPreferredProvider('');
    setEstimatedDays('');
  };

  const handleTemplateChange = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const tpl = APPROVED_RESPONSE_TEMPLATES.find((t) => t.id === templateId);
    if (tpl) {
      setDecision(tpl.decisionType);
      setClinicalNotes(tpl.bodyText);
    }
  };

  const handleSubmitInboundDecision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInbound) return;
    if (!decision) {
      setBannerMessage('اختر القرار السريري قبل الاعتماد.');
      return;
    }
    if (!clinicalNotes.trim()) {
      setBannerMessage('أدخل الملاحظات السريرية الفعلية قبل الاعتماد؛ لا توجد قوالب افتراضية محمّلة.');
      return;
    }
    const tpl = APPROVED_RESPONSE_TEMPLATES.find((t) => t.id === selectedTemplateId);

    submitMedicalResponse(selectedInbound.id, {
      templateId: tpl?.id ?? 'manual',
      templateTitle: tpl?.title ?? 'رد سريري يدوي',
      decision,
      clinicalNotes: clinicalNotes.trim(),
    });

    const isAccepted = decision === 'accepted' || decision === 'accepted_with_notes';
    setBannerMessage(
      isAccepted
        ? `تم قبول الإحالة الواردة ${selectedInbound.id} وتحويلها تلقائياً إلى إدارة الأسرّة لحجز السرير.`
        : `تم تسجيل الرد (${
            decision === 'declined' ? 'رفض' : 'طلب نواقص'
          }) وإعادة الإحالة الواردة ${selectedInbound.id} إلى المنسق.`
    );
  };

  const handleCompletePostReservation = () => {
    if (!selectedInbound || !postReservationNotes.trim()) return;
    completeInboundClinicalProcedures(selectedInbound.id, postReservationNotes.trim());
    setBannerMessage(
      `تم إكمال الإجراءات السريرية للطلب ${selectedInbound.id} وإعادته لإدارة الأسرّة لتأكيد التسكين الفعلي.`
    );
  };

  const spPendingCount = servicePurchaseQueue.filter(
    (r) => r.status === 'awaiting_physician_service_purchase'
  ).length;
  const inboundPendingCount = inboundQueue.filter(
    (r) =>
      r.status === 'pending_medical_review' || r.status === 'bed_reserved_for_physician'
  ).length;

  return (
    <div className="space-y-6">
      {/* Physician Notifications from Coordinator (Outbound Step 5) */}
      {physicianReadyNotifications.length > 0 && (
        <div className="bg-teal-50/70 border border-teal-200 rounded-lg p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-teal-900">
            <Bell className="w-4 h-4 text-teal-700" />
            <span>إشعارات المنسق: معاملات مكتملة وتحت الإجراء بانتظار قبول المستشفى المستقبِل</span>
          </div>
          <div className="space-y-1">
            {physicianReadyNotifications.map((ref) => (
              <div
                key={ref.id}
                className="flex flex-wrap items-center justify-between gap-2 text-xs text-teal-900"
              >
                <div>
                  <span className="font-mono font-semibold">{ref.id}</span> · {ref.patientName} ·{' '}
                  الرقم الوزاري:{' '}
                  <span className="font-mono font-semibold">{ref.ministerialNumber}</span> · إلى{' '}
                  {ref.targetHospital}
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerReferral(ref)}
                  className="font-medium underline hover:text-teal-700"
                >
                  عرض المعاملة
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Navigation Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          {canCreateOutbound && (
            <button
              type="button"
              onClick={() => setActiveTab('outbound_create')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'outbound_create'
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FilePlus2 className="w-4 h-4" />
              <span>إنشاء الإحالات الصادرة</span>
            </button>
          )}
          {canCreateOutbound && (
            <button
              type="button"
              onClick={() => setActiveTab('outbound_tracking')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'outbound_tracking'
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Eye className="w-4 h-4" />
              <span>
                متابعة الصادر (<span className="tabular-nums">{outboundReferrals.length}</span>)
              </span>
            </button>
          )}
          {canServicePurchase && (
            <button
              type="button"
              onClick={() => setActiveTab('service_purchase')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'service_purchase'
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>
                شراء الخدمة (<span className="tabular-nums">{spPendingCount}</span>)
              </span>
            </button>
          )}
          {canRespondInbound && (
            <button
              type="button"
              onClick={() => setActiveTab('inbound_review')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'inbound_review'
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Stethoscope className="w-4 h-4" />
              <span>
                الإحالات الواردة (<span className="tabular-nums">{inboundPendingCount}</span>)
              </span>
            </button>
          )}
          {canRespondInbound && (
            <button
              type="button"
              onClick={() => setActiveTab('inbound_tracking')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'inbound_tracking'
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Eye className="w-4 h-4" />
              <span>
                متابعة الوارد (<span className="tabular-nums">{inboundQueue.length}</span>)
              </span>
            </button>
          )}
        </div>
      </div>

      {bannerMessage && (
        <div className="flex items-center justify-between gap-4 bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-md text-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{bannerMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-xs font-medium text-emerald-800 hover:underline"
          >
            إخفاء
          </button>
        </div>
      )}

      {/* Tab 1: Create Outbound Referral with Automatic Routing */}
      {(activeTab === 'outbound_create' || activeTab === 'outbound_tracking') && canCreateOutbound && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateOutbound}
            className={`xl:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5 ${
              activeTab === 'outbound_tracking' ? 'hidden' : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  إنشاء إحالة صادرة (التوجيه التلقائي حسب الحالة والأهلية)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  أدخل بيانات المريض والتقييم السريري والوجهة المطلوبة
                </p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-1 text-[11px]" aria-label="خطوات إنشاء الإحالة">
                {['بيانات المريض', 'التقييم والتشخيص', 'الوجهة والسرير', 'المراجعة والإرسال'].map((step, index) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => index + 1 <= outboundStep ? setOutboundStep(index + 1) : goToOutboundStep(index + 1)}
                    aria-current={outboundStep === index + 1 ? 'step' : undefined}
                    className={`rounded-md border px-2 py-2 text-center transition-colors ${outboundStep === index + 1 ? 'border-teal-700 bg-teal-50 text-teal-900 font-semibold' : index + 1 < outboundStep ? 'border-teal-200 text-teal-700' : 'border-slate-200 text-slate-500'}`}
                  >
                    <span className="font-mono">{index + 1}</span> · {step}
                  </button>
                ))}
              </div>
            </div>

            {validationError && (
              <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-900 p-3 rounded-md text-xs">
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <span>{validationError}</span>
              </div>
            )}

            <div hidden={outboundStep !== 1} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  رقم الملف الطبي (MRN) *
                </label>
                <input
                  type="text"
                  required
                  value={mrn}
                  onChange={(e) => setMrn(e.target.value)}
                  placeholder="أدخل رقم الملف الطبي الفعلي"
                  className="w-full text-sm font-mono tabular-nums border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  اسم المريض الثلاثي *
                </label>
                <input
                  type="text"
                  required
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder="الاسم الكامل للمريض"
                  className="w-full text-sm border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  رقم الهوية / الإقامة / الجواز *
                </label>
                <input
                  type="text"
                  required
                  value={nationalId}
                  onChange={(e) => setNationalId(e.target.value)}
                  placeholder="10xxxxxxxx"
                  className="w-full text-sm font-mono tabular-nums border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            {/* Referral type and patient eligibility are recorded by the physician. */}
            <div hidden={outboundStep !== 1} className="pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-2">
                  نوع الإحالة *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(OUTBOUND_TYPE_LABELS) as OutboundReferralType[]).map(
                    (typeKey) => (
                      <button
                        key={typeKey}
                        type="button"
                        onClick={() => setOutboundType(typeKey)}
                        className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors ${
                          outboundType === typeKey
                            ? 'border-teal-700 bg-teal-50 text-teal-900'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {OUTBOUND_TYPE_LABELS[typeKey]}
                      </button>
                    )
                  )}
                </div>
                <label className="block text-xs font-semibold text-slate-800 mt-4 mb-2">
                  أهلية المريض *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    ['eligible', 'مؤهل'],
                    ['visitor', 'زائر'],
                    ['unknown_identity', 'هوية غير معروفة'],
                  ] as const).map(([eligibility, label]) => (
                    <button
                      key={eligibility}
                      type="button"
                      onClick={() => setPatientEligibility(eligibility)}
                      className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors ${
                        patientEligibility === eligibility
                          ? 'border-teal-700 bg-teal-50 text-teal-900'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {patientEligibility === 'visitor' && (
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-md border border-amber-200 bg-amber-50/50">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        الحالة الصحية للزائر *
                      </label>
                      <textarea
                        required
                        rows={2}
                        value={visitorHealthStatus}
                        onChange={(e) => setVisitorHealthStatus(e.target.value)}
                        placeholder="الحالة السريرية الحالية والاحتياج العلاجي"
                        className="w-full text-sm border border-slate-200 rounded-md p-2 focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        ساعات التنفس الصناعي
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={ventilatorHours}
                        onChange={(e) => setVentilatorHours(e.target.value)}
                        placeholder="0"
                        className="w-full text-sm tabular-nums border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                      />
                    </div>
                  </div>
                )}
              </div>

            </div>

            {/* Live Automatic Routing Preview */}
            <div hidden={outboundStep !== 4} className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between gap-3 text-xs">
              <span className="text-slate-600">التوجيه التلقائي عند الإرسال:</span>
              <span className="font-semibold text-teal-800 inline-flex items-center gap-1.5">
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{routingPreview.destinationLabel}</span>
              </span>
            </div>

            <div hidden={outboundStep !== 3} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  القسم / التخصص المطلوب *
                </label>
                <select
                  required
                  value={departmentCode}
                  onChange={(e) => handleDepartmentChange(e.target.value)}
                  className="w-full text-sm border border-slate-200 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-teal-700"
                >
                  <option value="">اختر القسم / التخصص</option>
                  {departmentOptions.map((dept) => (
                    <option key={dept.code} value={dept.code}>
                      {dept.nameAr}
                    </option>
                  ))}
                </select>
                {!departmentCode && (
                  <p className="text-[11px] text-red-700 mt-1">
                    اختيار القسم إلزامي لضبط نطاق رؤية الإحالة.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  المستشفى المستقبِل المقترح *
                </label>
                <input
                  type="text"
                  list="physician-hospitals-datalist"
                  value={targetHospital}
                  onChange={(e) => setTargetHospital(e.target.value)}
                  className="w-full text-sm border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                />
                <datalist id="physician-hospitals-datalist">
                  {externalHospitalOptions.map((h) => (
                    <option key={h.code} value={h.nameAr} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  فئة السرير المطلوبة
                </label>
                <select
                  value={requiredBedCategory}
                  onChange={(e) =>
                    setRequiredBedCategory(e.target.value as 'عناية' | 'عادي' | 'عزل' | '')
                  }
                  className="w-full text-sm border border-slate-200 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-teal-700"
                >
                  <option value="">اختر فئة السرير</option>
                  <option value="عناية">عناية (ICU / CCU / NICU)</option>
                  <option value="عادي">عادي (تنويم جراحي / باطني)</option>
                  <option value="عزل">عزل (ضغط سالب)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  القسم المطلوب
                </label>
                <select
                  value={requiredBedWardCode}
                  onChange={(e) => handleRequiredBedWardChange(e.target.value)}
                  className="w-full text-sm border border-slate-200 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-teal-700"
                >
                  <option value="">اختر القسم المطلوب</option>
                  {departmentOptions.map((dept) => (
                    <option key={dept.code} value={dept.code}>
                      {dept.nameAr}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div hidden={outboundStep !== 2}>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                التشخيص الطبي الأساسي *
              </label>
              <input
                type="text"
                required
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder="أدخل التشخيص السريري المبدئي..."
                className="w-full text-sm border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
              />
            </div>

            <div hidden={outboundStep !== 2} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="grid grid-cols-2 gap-2 sm:col-span-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">العمر</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="w-full text-sm tabular-nums border border-slate-200 rounded-md px-2 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">الجنس</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as 'ذكر' | 'أنثى' | '')}
                    className="w-full text-sm border border-slate-200 rounded-md px-2 py-2 bg-white"
                  >
                    <option value="">اختر الجنس</option>
                    <option value="ذكر">ذكر</option>
                    <option value="أنثى">أنثى</option>
                  </select>
                </div>
              </div>
            </div>

            <div hidden={outboundStep !== 2}>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                تفاصيل الحالة السريرية
              </label>
              <textarea
                rows={3}
                value={clinicalSummary}
                onChange={(e) => setClinicalSummary(e.target.value)}
                placeholder="اكتب التاريخ المرضي والفحوصات ومسوغات الإحالة..."
                className="w-full text-sm border border-slate-200 rounded-md p-3 focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => goToOutboundStep(outboundStep - 1)}
                disabled={outboundStep === 1}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-md disabled:opacity-40"
              >
                السابق
              </button>
              {outboundStep < 4 ? (
                <button
                  type="button"
                  onClick={() => goToOutboundStep(outboundStep + 1)}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors"
                >
                  التالي
                </button>
              ) : (
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors"
                >
                  إرسال الإحالة الصادرة
                </button>
              )}
            </div>
          </form>

          {/* Outbound tracking list: separate from the new-referral form. */}
          <div
            className={`xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden ${
              activeTab === 'outbound_create' ? 'hidden' : 'xl:col-span-12'
            }`}
          >
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                متابعة الإحالات الصادرة ({outboundReferrals.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
              {outboundReferrals.map((ref) => (
                <div key={ref.id} className="p-4 flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {ref.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <ClassificationText classification={ref.classification} />
                      <span aria-hidden="true">·</span>
                      <span>{ELIGIBILITY_LABELS[ref.patientEligibility]}</span>
                    </div>
                    <div className="text-sm font-medium text-slate-900 mt-1">{ref.patientName}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{ref.diagnosis}</div>
                    {ref.ministerialNumber && (
                      <div className="text-xs font-mono text-teal-800 mt-1">
                        الرقم الوزاري: {ref.ministerialNumber}
                      </div>
                    )}
                    <div className="mt-2">
                      <StatusLabel status={ref.status} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerReferral(ref)}
                    className="text-xs text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>عرض</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Service Purchase (Outbound Step 4 - Returned from Insurance) */}
      {activeTab === 'service_purchase' && canServicePurchase && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                الطلبات المحالة من التأمين لتعبئة نموذج شراء الخدمة ({servicePurchaseQueue.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {servicePurchaseQueue.map((ref) => {
                const isSelected = selectedSpRef?.id === ref.id;
                const needsPhysician = ref.status === 'awaiting_physician_service_purchase';
                return (
                  <div
                    key={ref.id}
                    onClick={() => {
                      setSelectedSpRefId(ref.id);
                      if (ref.servicePurchase?.isServicePurchase) {
                        setServiceCode(ref.servicePurchase.serviceCode);
                        setServiceDescription(ref.servicePurchase.serviceDescription);
                        setMedicalJustification(ref.servicePurchase.medicalJustification);
                        setPreferredProvider(ref.servicePurchase.preferredProvider);
                        setEstimatedDays(
                          ref.servicePurchase.estimatedDays === undefined
                            ? ''
                            : String(ref.servicePurchase.estimatedDays)
                        );
                      }
                    }}
                    role="option"
                    aria-selected={isSelected}
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelectedSpRefId(ref.id);
                      }
                    }}
                    className={`p-4 cursor-pointer transition-colors ${
                      isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {ref.id}
                      </span>
                      <span
                        className={
                          needsPhysician
                            ? 'text-amber-700 font-semibold'
                            : 'text-emerald-700 font-medium'
                        }
                      >
                        {needsPhysician ? 'بانتظار تعبئة الطبيب' : 'معتمد ومرسل للمنسق'}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-slate-900 mt-1">{ref.patientName}</div>
                    {ref.insuranceCoding && (
                      <div className="text-xs font-mono text-slate-600 mt-1">
                        {ref.insuranceCoding.drgCode} · {ref.insuranceCoding.insuranceCode}
                      </div>
                    )}
                  </div>
                );
              })}
              {servicePurchaseQueue.length === 0 && (
                <div className="p-8 text-center text-sm text-slate-500">
                  لا توجد حالات واردة من التأمين لشراء الخدمة حالياً.
                </div>
              )}
            </div>
          </div>

          <form
            onSubmit={handleSubmitServicePurchase}
            className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-4"
          >
            {selectedSpRef ? (
              <>
                <div className="pb-4 border-b border-slate-100">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500">
                    <span>
                      {selectedSpRef.id} · {selectedSpRef.mrn}
                    </span>
                    <StatusLabel status={selectedSpRef.status} />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 mt-1">
                    نموذج شراء الخدمة — {selectedSpRef.patientName}
                  </h3>
                </div>

                {selectedSpRef.insuranceCoding && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs space-y-1">
                    <div className="font-semibold text-slate-900">
                      بيانات الترميز المعتمدة من التأمين:
                    </div>
                    <div className="font-mono text-slate-700">
                      DRG: {selectedSpRef.insuranceCoding.drgCode} · كود التأمين:{' '}
                      {selectedSpRef.insuranceCoding.insuranceCode} · ICD:{' '}
                      {selectedSpRef.insuranceCoding.icdCodes.join(', ')}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      كود الخدمة الطبية *
                    </label>
                    <input
                      type="text"
                      required
                      value={serviceCode}
                      onChange={(e) => setServiceCode(e.target.value)}
                      className="w-full text-sm font-mono border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      المدة التقديرية (أيام)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={90}
                      required
                      value={estimatedDays}
                      onChange={(e) => setEstimatedDays(e.target.value)}
                      className="w-full text-sm tabular-nums border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    مقدم الخدمة الصحية المستقبِل *
                  </label>
                  <input
                    type="text"
                    list="physician-hospitals-datalist"
                    required
                    value={preferredProvider}
                    onChange={(e) => setPreferredProvider(e.target.value)}
                    className="w-full text-sm border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    وصف حزمة الخدمة الطبية المطلوبة *
                  </label>
                  <input
                    type="text"
                    required
                    value={serviceDescription}
                    onChange={(e) => setServiceDescription(e.target.value)}
                    placeholder="مثال: جلسات علاج إشعاعي موجه / قسطرة تداخلية"
                    className="w-full text-sm border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    المسوغ الطبي واعتماد الطبيب *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={medicalJustification}
                    onChange={(e) => setMedicalJustification(e.target.value)}
                    placeholder="تبرير الحاجة السريرية لإتمام شراء الخدمة..."
                    className="w-full text-sm border border-slate-200 rounded-md p-3 focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={
                      selectedSpRef.status !== 'awaiting_physician_service_purchase' &&
                      Boolean(selectedSpRef.servicePurchase?.completedByPhysician)
                    }
                    className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    اعتماد نموذج شراء الخدمة وإرساله للمنسق
                  </button>
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500">
                اختر معاملة واردة من التأمين لتعبئة نموذج شراء الخدمة.
              </div>
            )}
          </form>
        </div>
      )}

      {/* Tab 3: Inbound Review (Step 2 Clinical Decision + Step 4 Post-Bed-Reservation Completion) */}
      {(activeTab === 'inbound_review' || activeTab === 'inbound_tracking') && canRespondInbound && (
        <div className={`bg-white border border-slate-200 rounded-lg p-6 space-y-5 ${
          activeTab === 'inbound_tracking' ? 'hidden' : ''
        }`}>
          <div className="space-y-4 pb-5 border-b border-slate-100">
            <div>
              <label htmlFor="physician-response-template" className="block text-xs font-semibold text-slate-900 mb-2">
                الرد السريري (قوالب معتمدة غير محمّلة)
              </label>
              <select
                id="physician-response-template"
                disabled={APPROVED_RESPONSE_TEMPLATES.length === 0}
                value={selectedTemplateId}
                onChange={(event) => handleTemplateChange(event.target.value)}
                className="w-full text-sm border border-slate-200 rounded-md px-3 py-2.5 bg-white focus:outline-none focus:border-teal-700"
              >
                {APPROVED_RESPONSE_TEMPLATES.length === 0 ? (
                  <option value="">لا توجد قوالب معتمدة محمّلة</option>
                ) : APPROVED_RESPONSE_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.title}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-500 mt-2">
                {APPROVED_RESPONSE_TEMPLATES.find((tpl) => tpl.id === selectedTemplateId)?.bodyText ??
                  'لا توجد قوالب معتمدة محمّلة؛ اكتب القرار السريري والملاحظات يدوياً.'}
              </p>
            </div>

            <div>
              <label htmlFor="physician-inbound-referral" className="block text-xs font-semibold text-slate-900 mb-2">
                الإحالات الواردة للطبيب ({inboundQueue.length})
              </label>
              <select
                id="physician-inbound-referral"
                value={selectedInboundId}
                onChange={(event) => setSelectedInboundId(event.target.value)}
                disabled={inboundQueue.length === 0}
                className="w-full text-sm border border-slate-200 rounded-md px-3 py-2.5 bg-white focus:outline-none focus:border-teal-700 disabled:bg-slate-50 disabled:text-slate-400"
              >
                {inboundQueue.length === 0 ? (
                  <option value="">لا توجد إحالات واردة للطبيب</option>
                ) : (
                  inboundQueue.map((ref) => (
                    <option key={ref.id} value={ref.id}>
                      {ref.id} — {ref.patientName} — {ref.specialty}
                    </option>
                  ))
                )}
              </select>
              <p className="text-xs text-slate-500 mt-2">
                اختر الإحالة وأدخل القرار والملاحظات السريرية الفعلية.
              </p>
            </div>
          </div>

          <div className="space-y-5">
            {!selectedInbound ? (
              <div className="py-12 text-center text-sm text-slate-500">
                اختر إحالة واردة للمراجعة السريرية.
              </div>
            ) : (
              <>
                <div className="pb-4 border-b border-slate-100 flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {selectedInbound.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedInbound.specialty}</span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 mt-1">
                      {selectedInbound.patientName} ({selectedInbound.age} سنة)
                    </h3>
                    <div className="text-xs text-slate-600 mt-1">{selectedInbound.diagnosis}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerTab('medical-report');
                        setDrawerReferral(selectedInbound);
                      }}
                      className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>التقرير الطبي</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerTab('details');
                        setDrawerReferral(selectedInbound);
                      }}
                      className="text-xs font-medium text-teal-700 hover:text-teal-900 inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>الملف الكامل</span>
                    </button>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 space-y-1">
                  <div>{selectedInbound.clinicalSummary}</div>
                  <div className="font-mono tabular-nums text-slate-600 pt-1">
                    {selectedInbound.vitals}
                  </div>
                </div>

                {/* Case A: Bed reserved provisionally -> Physician completes clinical procedures (Step 4) */}
                {selectedInbound.status === 'bed_reserved_for_physician' ? (
                  <div className="space-y-4 p-4 border border-teal-200 bg-teal-50/40 rounded-md">
                    <div className="text-sm font-semibold text-teal-950">
                      الخطوة الرابعة: تم حجز السرير مبدئياً ({selectedInbound.assignedWard} —{' '}
                      <span className="font-mono">
                        {state.beds.find((b) => b.id === selectedInbound.assignedBedId)
                          ?.bedNumber ?? selectedInbound.assignedBedId}
                      </span>
                      )
                    </div>
                    <p className="text-xs text-teal-900">
                      يرجى إكمال الإجراءات السريرية اللازمة لاستقبال الحالة ثم إرسال الطلب لإدارة الأسرّة لتأكيد التسكين الفعلي.
                    </p>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        ملاحظات إكمال الإجراءات السريرية
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={postReservationNotes}
                        onChange={(e) => setPostReservationNotes(e.target.value)}
                        className="w-full text-sm border border-slate-200 rounded-md p-2.5 bg-white focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleCompletePostReservation}
                        disabled={!postReservationNotes.trim()}
                        className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors"
                      >
                        إكمال الإجراءات السريرية وإرسال لتأكيد التسكين الفعلي
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Case B: Initial Clinical Decision using Approved Templates (Step 2) */
                  <form onSubmit={handleSubmitInboundDecision} className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          { id: 'accepted', label: 'قبول' },
                          { id: 'accepted_with_notes', label: 'قبول بملاحظات' },
                          { id: 'more_info_needed', label: 'طلب نواقص' },
                          { id: 'declined', label: 'رفض' },
                          { id: 'emergency_evaluation', label: 'تقييم مباشر بالطوارئ' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDecision(opt.id)}
                          className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors ${
                            decision === opt.id
                              ? opt.id === 'accepted' || opt.id === 'accepted_with_notes'
                                ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                                : opt.id === 'declined'
                                ? 'border-red-700 bg-red-50 text-red-900'
                                : 'border-amber-700 bg-amber-50 text-amber-900'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        نص الرد السريري والملاحظات
                      </label>
                      <textarea
                        rows={3}
                        value={clinicalNotes}
                        onChange={(e) => setClinicalNotes(e.target.value)}
                        className="w-full text-sm border border-slate-200 rounded-md p-3 focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2">
                      <span className="text-xs text-slate-500">
                        {!decision
                          ? 'اختر القرار السريري.'
                          : decision === 'accepted' || decision === 'accepted_with_notes'
                            ? 'سيُحوّل الطلب تلقائياً إلى إدارة الأسرّة لحجز السرير.'
                            : 'سيُعاد الطلب إلى المنسق لمتابعة النواقص أو الاعتذار.'}
                      </span>
                      <button
                        type="submit"
                        disabled={selectedInbound.status !== 'pending_medical_review'}
                        className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors disabled:bg-slate-200 disabled:text-slate-500"
                      >
                        اعتماد القرار السريري
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {activeTab === 'inbound_tracking' && canRespondInbound && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">متابعة الإحالات الواردة</h3>
              <p className="text-xs text-slate-500 mt-1">عرض الحالات الواردة وحالتها الحالية دون خلطها بنموذج الرد.</p>
            </div>
            <span className="text-xs font-semibold text-teal-800 bg-teal-50 px-2.5 py-1 rounded-full">
              {inboundQueue.length} معاملة
            </span>
          </div>
          <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
            {inboundQueue.map((ref) => (
              <div key={ref.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono tabular-nums font-semibold text-slate-900">{ref.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ref.specialty}</span>
                  </div>
                  <div className="text-sm font-medium text-slate-900 mt-1">{ref.patientName}</div>
                  <div className="text-xs text-slate-500 mt-0.5">من {ref.sourceHospital}</div>
                  <div className="mt-2"><StatusLabel status={ref.status} /></div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedInboundId(ref.id);
                    setActiveTab('inbound_review');
                  }}
                  className="text-xs text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 shrink-0"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>فتح للمراجعة</span>
                </button>
              </div>
            ))}
            {inboundQueue.length === 0 && (
              <div className="p-10 text-center text-sm text-slate-500">لا توجد إحالات واردة للمتابعة حالياً.</div>
            )}
          </div>
        </div>
      )}

      <ReferralDetailDrawer
        referral={drawerReferral}
        initialTab={drawerTab}
        onClose={() => {
          setDrawerReferral(null);
          setDrawerTab('details');
        }}
      />
    </div>
  );
};
