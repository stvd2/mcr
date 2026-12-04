import React, { useMemo, useState } from 'react';
import {
  Database,
  FileBadge2,
  CheckSquare,
  Search,
  Eye,
  ShieldCheck,
  UserPlus,
  Plus,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CLASSIFICATION_LABELS, ELIGIBILITY_LABELS } from '../../data/mockData';
import { CaseClassification, OutboundReferralType, PatientEligibility, ReferralCase } from '../../types/rbac';
import { ClassificationText, DirectionText, StatusLabel } from '../shared/StatusText';
import { ReferralDetailDrawer } from '../shared/ReferralDetailDrawer';

export const CoordinatorWorkspace: React.FC = () => {
  const {
    state,
    hasPermission,
    pullHisData,
    classifyReferral,
    issueMinisterialNumber,
    classifyAndAssignInbound,
    receiveExternalInboundReferral,
    closeReferral,
  } = useApp();

  const canOutbound = hasPermission('view_outbound_referrals');
  const canInbound = hasPermission('view_inbound_referrals');
  const canClassify = hasPermission('classify_referrals');
  const hisIntegrationAvailable = false; // No live HIS adapter is implemented in this application.
  const canPullHis = hasPermission('pull_his_data') && hisIntegrationAvailable;
  const canIssueNumber = hasPermission('issue_ministerial_number');
  const canClose = hasPermission('close_referral');

  const [trackFilter, setTrackFilter] = useState<'all' | 'outbound' | 'inbound' | 'followup'>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(state.referrals[0]?.id ?? '');
  const [drawerReferral, setDrawerReferral] = useState<ReferralCase | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Coordinator HIS & Ministerial Number state
  const [hisCustomNote, setHisCustomNote] = useState('');
  const [eligibilityChecked, setEligibilityChecked] = useState(false);
  const [policyExpiryDraft, setPolicyExpiryDraft] = useState('');
  const [ministerialInput, setMinisterialInput] = useState('');
  const [targetHospitalDraft, setTargetHospitalDraft] = useState('');
  const [closureNote, setClosureNote] = useState('');

  // Coordinator Inbound Classify & Assign Physician state
  const physicians = useMemo(
    () => state.users.filter((u) => u.roleId === 'physician' && u.active),
    [state.users]
  );
  const departmentOptions = useMemo(() => {
    return state.departments;
  }, [state.departments]);
  const externalHospitalOptions = useMemo(
    () => state.hospitals.filter((h) => !h.isLocal),
    [state.hospitals]
  );
  const [inboundSpecialty, setInboundSpecialty] = useState('');
  const [inboundBedCategory, setInboundBedCategory] = useState<'عناية' | 'عادي' | 'عزل' | ''>('');
  const [inboundBedWard, setInboundBedWard] = useState('');
  const [assignedPhysicianId, setAssignedPhysicianId] = useState<string>('');

  // Quick receive external inbound modal toggle
  const [showNewInbound, setShowNewInbound] = useState(false);
  const [newInMoh, setNewInMoh] = useState('');
  const [newInMrn, setNewInMrn] = useState('');
  const [newInName, setNewInName] = useState('');
  const [newInNatId, setNewInNatId] = useState('');
  const [newInAge, setNewInAge] = useState('');
  const [newInGender, setNewInGender] = useState<'ذكر' | 'أنثى' | ''>('');
  const [newInNationality, setNewInNationality] = useState('');
  const [newInEligibility, setNewInEligibility] = useState<PatientEligibility | ''>('');
  const [newInVisitPurpose, setNewInVisitPurpose] = useState('');
  const [newInHospital, setNewInHospital] = useState('');
  const [newInDiagnosis, setNewInDiagnosis] = useState('');
  const [newInReferralType, setNewInReferralType] = useState<OutboundReferralType | ''>('');
  const [newInClinicalDetails, setNewInClinicalDetails] = useState('');
  const [newInVentilatorHours, setNewInVentilatorHours] = useState('');
  const [newInCoordinatorNotes, setNewInCoordinatorNotes] = useState('');

  const visibleReferrals = useMemo(() => {
    return state.referrals.filter((r) => {
      if (r.direction === 'outbound' && !canOutbound) return false;
      if (r.direction === 'inbound' && !canInbound) return false;

      if (trackFilter === 'outbound' && r.direction !== 'outbound') return false;
      if (trackFilter === 'inbound' && r.direction !== 'inbound') return false;
      if (
        trackFilter === 'followup' &&
        ![
          'awaiting_coordinator_his',
          'awaiting_coordinator_inbound_assign',
          'returned_to_coordinator_inbound',
          'no_bed_return_coordinator',
          'awaiting_patient_arrival',
          'pending_receiving_hospital',
        ].includes(r.status)
      ) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hit =
          r.patientName.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          (r.ministerialNumber ?? '').toLowerCase().includes(q) ||
          r.nationalId.includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [state.referrals, canOutbound, canInbound, trackFilter, searchQuery]);

  const activeReferral =
    visibleReferrals.find((r) => r.id === selectedId) ?? visibleReferrals[0] ?? null;

  const stats = useMemo(() => {
    const awaitingOutboundHis = state.referrals.filter(
      (r) => r.status === 'awaiting_coordinator_his'
    ).length;
    const awaitingInboundAssign = state.referrals.filter(
      (r) => r.status === 'awaiting_coordinator_inbound_assign'
    ).length;
    const awaitingArrivalOrApology = state.referrals.filter(
      (r) =>
        r.status === 'awaiting_patient_arrival' ||
        r.status === 'no_bed_return_coordinator' ||
        r.status === 'returned_to_coordinator_inbound'
    ).length;
    const closedTotal = state.referrals.filter(
      (r) => r.status === 'closed' || r.status === 'closed_internal' || r.status === 'transferred'
    ).length;
    return {
      awaitingOutboundHis,
      awaitingInboundAssign,
      awaitingArrivalOrApology,
      closedTotal,
    };
  }, [state.referrals]);

  const selectCase = (ref: ReferralCase) => {
    setSelectedId(ref.id);
    setTargetHospitalDraft(ref.targetHospital);
    setHisCustomNote(ref.hisNotes ?? '');
    setPolicyExpiryDraft(
      ref.policyExpiryDate ?? ref.basicInsurance?.expiryDate ?? ''
    );
    setEligibilityChecked(ref.eligibilityVerified ?? false);
    setMinisterialInput(
      ref.ministerialNumber ??
        ''
    );
    setInboundSpecialty(
      ref.specialty === 'غير مصنف بعد' ? '' : ref.specialty
    );
    setInboundBedCategory(ref.requiredBedCategory ?? '');
    setInboundBedWard(ref.requiredBedType);
    setAssignedPhysicianId(ref.assignedPhysicianId ?? '');
    setClosureNote('');
  };

  const handleCreateInbound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInMoh.trim() || !newInName.trim() || !newInDiagnosis.trim() || !newInHospital.trim() || !newInAge || !newInGender || !newInEligibility || !newInReferralType || !state.settings.hospitalName.trim() || (newInEligibility !== 'unknown_identity' && !newInNatId.trim())) {
      setBanner('أكمل بيانات الإحالة الفعلية، وحدد المنشأة المستقبلة في إعدادات النظام قبل الحفظ.');
      return;
    }
    if (Number(newInAge) < 0 || Number(newInAge) > 130 || !Number.isFinite(Number(newInAge))) {
      setBanner('أدخل عمراً صحيحاً من 0 إلى 130 سنة.');
      return;
    }
    const identityContext = [
      newInNationality.trim() && `الجنسية: ${newInNationality.trim()}`,
      `نوع المريض: ${newInEligibility}`,
      newInVisitPurpose.trim() && `غرض الزيارة: ${newInVisitPurpose.trim()}`,
      newInCoordinatorNotes.trim() && `ملاحظات المنسق: ${newInCoordinatorNotes.trim()}`,
    ].filter(Boolean).join(' · ');
    const clinicalSummary = [newInDiagnosis.trim(), newInClinicalDetails.trim(), identityContext]
      .filter(Boolean).join(' — ');
    let created: ReferralCase;
    try {
      created = await receiveExternalInboundReferral({
      ministerialNumber: newInMoh.trim(),
      mrn: newInMrn.trim(),
      patientName: newInName.trim(),
      nationalId: newInNatId.trim(),
      age: Number(newInAge),
      gender: newInGender,
      patientEligibility: newInEligibility,
      sourceHospital: newInHospital.trim(),
      diagnosis: newInDiagnosis,
      clinicalSummary,
      vitals: newInVentilatorHours.trim()
        ? `ساعات التنفس الصناعي: ${newInVentilatorHours.trim()}`
        : '',
      specialty: '',
      referralType: newInReferralType,
      requiredBedCategory: null,
      requiredBedType: '',
      assignedPhysicianId: '',
      });
    } catch (error) {
      setBanner(error instanceof Error ? error.message : 'تعذر حفظ الإحالة الواردة في قاعدة البيانات.');
      return;
    }
    setBanner(`تم تسجيل الإحالة الواردة ${created.id}؛ يلزم استكمال تصنيفها وتعيين الطبيب.`);
    setShowNewInbound(false);
    setNewInMoh('');
    setNewInMrn('');
    setNewInName('');
    setNewInNatId('');
    setNewInAge('');
    setNewInGender('');
    setNewInEligibility('');
    setNewInHospital('');
    setNewInReferralType('');
    setNewInDiagnosis('');
    setNewInClinicalDetails('');
    setNewInCoordinatorNotes('');
    setNewInNationality('');
    setNewInVisitPurpose('');
    setNewInVentilatorHours('');
    setSelectedId(created.id);
  };

  return (
    <div className="space-y-6">
      {/* Coordinator Queue Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">صادر: بانتظار HIS والرقم الوزاري</div>
          <div className="text-2xl font-semibold text-amber-700 mt-1 tabular-nums">
            {stats.awaitingOutboundHis}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">وارد جديد: بانتظار التصنيف وتعيين طبيب</div>
          <div className="text-2xl font-semibold text-teal-700 mt-1 tabular-nums">
            {stats.awaitingInboundAssign}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">متابعة الوصول / الاعتذار</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {stats.awaitingArrivalOrApology}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">طلبات منجزة ومغلقة</div>
          <div className="text-2xl font-semibold text-emerald-700 mt-1 tabular-nums">
            {stats.closedTotal}
          </div>
        </div>
      </div>

      {banner && (
        <div className="flex items-center justify-between gap-4 bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-md text-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{banner}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-medium text-emerald-800 hover:underline"
          >
            إخفاء
          </button>
        </div>
      )}

      {/* Quick Receive Inbound Referral Panel */}
      {canInbound && showNewInbound && (
        <form
          onSubmit={handleCreateInbound}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">
              استقبال وتسجيل إحالة واردة خارجية وتعيين الطبيب المختص
            </h3>
            <button
              type="button"
              onClick={() => setShowNewInbound(false)}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              إلغاء
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={newInMoh}
              onChange={(e) => setNewInMoh(e.target.value)}
              placeholder="الرقم الوزاري الوارد *"
              className="text-sm font-mono border border-slate-200 rounded-md px-3 py-2"
            />
            <input
              type="text"
              value={newInMrn}
              onChange={(e) => setNewInMrn(e.target.value)}
              placeholder="رقم الملف الطبي لدى المستشفى المرسل (إن وجد)"
              className="text-sm font-mono border border-slate-200 rounded-md px-3 py-2"
            />
            <input
              type="text"
              required
              value={newInName}
              onChange={(e) => setNewInName(e.target.value)}
              placeholder="اسم المريض *"
              className="text-sm border border-slate-200 rounded-md px-3 py-2"
            />
            <input
              type="number"
              min={0}
              max={130}
              required
              value={newInAge}
              onChange={(e) => setNewInAge(e.target.value)}
              placeholder="العمر *"
              className="text-sm tabular-nums border border-slate-200 rounded-md px-3 py-2"
            />
            <select
              value={newInGender}
              required
              onChange={(e) => setNewInGender(e.target.value as 'ذكر' | 'أنثى' | '')}
              className="text-sm border border-slate-200 rounded-md px-3 py-2 bg-white"
            >
              <option value="">اختر الجنس</option>
              <option value="ذكر">ذكر</option>
              <option value="أنثى">أنثى</option>
            </select>
            <input
              type="text"
              value={newInNatId}
              onChange={(e) => setNewInNatId(e.target.value)}
              placeholder="رقم الهوية"
              className="text-sm font-mono border border-slate-200 rounded-md px-3 py-2"
            />
            <input
              type="text"
              value={newInNationality}
              onChange={(e) => setNewInNationality(e.target.value)}
              placeholder="الجنسية"
              className="text-sm border border-slate-200 rounded-md px-3 py-2"
            />
            <select
              value={newInEligibility}
              required
              onChange={(e) => setNewInEligibility(e.target.value as PatientEligibility | '')}
              className="text-sm border border-slate-200 rounded-md px-3 py-2 bg-white"
            >
              <option value="">اختر الأهلية</option>
              <option value="eligible">مواطن / مقيم</option>
              <option value="visitor">زائر</option>
              <option value="unknown_identity">هوية غير معروفة</option>
            </select>
            <input
              type="text"
              value={newInVisitPurpose}
              onChange={(e) => setNewInVisitPurpose(e.target.value)}
              placeholder="غرض الزيارة (حج / عمرة إن وجد)"
              className="text-sm border border-slate-200 rounded-md px-3 py-2"
            />
            <input
              type="text"
              list="coordinator-hospitals-datalist"
              required
              value={newInHospital}
              onChange={(e) => setNewInHospital(e.target.value)}
              placeholder="المستشفى المرسل"
              className="text-sm border border-slate-200 rounded-md px-3 py-2"
            />
            <datalist id="coordinator-hospitals-datalist">
              {externalHospitalOptions.map((h) => (
                <option key={h.code} value={h.nameAr} />
              ))}
            </datalist>
            <input
              type="text"
              required
              value={newInDiagnosis}
              onChange={(e) => setNewInDiagnosis(e.target.value)}
              placeholder="التشخيص وسبب التحويل *"
              className="sm:col-span-2 text-sm border border-slate-200 rounded-md px-3 py-2"
            />
            <select
              value={newInReferralType}
              required
              onChange={(e) => setNewInReferralType(e.target.value as OutboundReferralType | '')}
              className="text-sm border border-slate-200 rounded-md px-3 py-2 bg-white"
            >
              <option value="">اختر نوع الإحالة</option>
              <option value="life_saving">إنقاذ حياة</option>
              <option value="emergency">طارئة</option>
              <option value="inpatient">تنويم</option>
              <option value="outpatient">عيادات</option>
            </select>
            <input
              type="number"
              min={0}
              step={0.5}
              value={newInVentilatorHours}
              onChange={(e) => setNewInVentilatorHours(e.target.value)}
              placeholder="ساعات التنفس الصناعي"
              className="text-sm tabular-nums border border-slate-200 rounded-md px-3 py-2"
            />
            <textarea
              rows={2}
              value={newInClinicalDetails}
              onChange={(e) => setNewInClinicalDetails(e.target.value)}
              placeholder="البيانات السريرية والمرفقات أو التقارير"
              className="sm:col-span-2 text-sm border border-slate-200 rounded-md px-3 py-2"
            />
            <textarea
              rows={2}
              value={newInCoordinatorNotes}
              onChange={(e) => setNewInCoordinatorNotes(e.target.value)}
              placeholder="ملاحظات المنسق والاستعجال أو طلب الاستكمال"
              className="sm:col-span-2 text-sm border border-slate-200 rounded-md px-3 py-2"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
            >
              حفظ للتصنيف وتعيين الطبيب
            </button>
          </div>
        </form>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Queue List (7 cols) */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setTrackFilter('all')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  trackFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                الكل
              </button>
              {canOutbound && (
                <button
                  type="button"
                  onClick={() => setTrackFilter('outbound')}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    trackFilter === 'outbound'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  الصادر
                </button>
              )}
              {canInbound && (
                <button
                  type="button"
                  onClick={() => setTrackFilter('inbound')}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    trackFilter === 'inbound'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  الوارد
                </button>
              )}
              <button
                type="button"
                onClick={() => setTrackFilter('followup')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  trackFilter === 'followup'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                مهام المنسق النشطة
              </button>
            </div>

            <div className="flex items-center gap-2">
              {canInbound && (
                <button
                  type="button"
                  onClick={() => setShowNewInbound((p) => !p)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 border border-teal-700 rounded-md hover:bg-teal-50 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>وارد جديد</span>
                </button>
              )}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث..."
                  className="pr-9 pl-3 py-1.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-teal-700 w-36 sm:w-44"
                />
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
            {visibleReferrals.map((ref) => {
              const isSelected = activeReferral?.id === ref.id;
              return (
                <div
                  key={ref.id}
                  onClick={() => selectCase(ref)}
                  className={`p-4 cursor-pointer transition-colors ${
                    isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {ref.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <DirectionText direction={ref.direction} />
                      <span aria-hidden="true">·</span>
                      <ClassificationText classification={ref.classification} />
                      {ref.ministerialNumber && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-teal-800">
                            {ref.ministerialNumber}
                          </span>
                        </>
                      )}
                    </div>
                    <StatusLabel status={ref.status} />
                  </div>

                  <div className="mt-1.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-medium text-slate-900 text-sm">{ref.patientName}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {ELIGIBILITY_LABELS[ref.patientEligibility]} · {ref.specialty} ·{' '}
                        {ref.sourceHospital} ← {ref.targetHospital}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDrawerReferral(ref);
                      }}
                      className="text-xs text-slate-600 hover:text-teal-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>الملف</span>
                    </button>
                  </div>
                </div>
              );
            })}
            {visibleReferrals.length === 0 && (
              <div className="p-10 text-center text-sm text-slate-500">
                لا توجد طلبات إحالة مطابقة.
              </div>
            )}
          </div>
        </div>

        {/* Action Workbench (5 cols) */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          {!activeReferral ? (
            <div className="py-12 text-center text-sm text-slate-500">
              اختر إحالة من القائمة لمتابعة إجراءات التنسيق.
            </div>
          ) : (
            <>
              <div className="pb-4 border-b border-slate-200">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {activeReferral.id} ·{' '}
                    {activeReferral.direction === 'outbound' ? 'مسار الصادر' : 'مسار الوارد'}
                  </span>
                  <StatusLabel status={activeReferral.status} />
                </div>
                <h3 className="text-base font-semibold text-slate-900 mt-1">
                  {activeReferral.patientName}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  ملف: <span className="font-mono tabular-nums">{activeReferral.mrn}</span> ·{' '}
                  {ELIGIBILITY_LABELS[activeReferral.patientEligibility]} ·{' '}
                  {activeReferral.diagnosis}
                </p>
              </div>

              {/* INBOUND STEP 1: Classify Specialty & Assign Physician */}
              {activeReferral.direction === 'inbound' && (
                <div className="space-y-3 pb-5 border-b border-slate-100">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <UserPlus className="w-4 h-4 text-teal-700" />
                    <span>1. تصنيف التخصص وتعيين الطبيب المختص (الوارد)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">التخصص الطبي</label>
                      <input
                        type="text"
                        list="coordinator-departments-datalist"
                        disabled={!canClassify}
                        value={inboundSpecialty}
                        onChange={(e) => setInboundSpecialty(e.target.value)}
                        className="w-full text-sm border border-slate-200 rounded-md px-3 py-1.5"
                      />
                      <datalist id="coordinator-departments-datalist">
                        {departmentOptions.map((dept) => (
                          <option key={dept.code} value={dept.nameAr} />
                        ))}
                      </datalist>
                      {departmentOptions.length === 0 && (
                        <p className="mt-1 text-[11px] text-amber-700">لا توجد أقسام مهيأة من قاعدة البيانات.</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">فئة السرير المطلوبة</label>
                      <select
                        disabled={!canClassify}
                        required
                        value={inboundBedCategory}
                        onChange={(e) =>
                          setInboundBedCategory(e.target.value as 'عناية' | 'عادي' | 'عزل' | '')
                        }
                        className="w-full text-sm border border-slate-200 rounded-md px-3 py-1.5 bg-white"
                      >
                        <option value="">اختر فئة السرير</option>
                        <option value="عناية">عناية</option>
                        <option value="عادي">عادي</option>
                        <option value="عزل">عزل</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-slate-600 mb-1">القسم المستهدف</label>
                      <select
                        disabled={!canClassify}
                        required
                        value={inboundBedWard}
                        onChange={(e) => {
                          const nextWard = e.target.value;
                          setInboundBedWard(nextWard);
                          const matched = departmentOptions.find((d) => d.nameAr === nextWard);
                          if (
                            matched &&
                            (matched.bedCategory === 'عناية' ||
                              matched.bedCategory === 'عادي' ||
                              matched.bedCategory === 'عزل')
                          ) {
                            setInboundBedCategory(matched.bedCategory);
                          }
                        }}
                        className="w-full text-sm border border-slate-200 rounded-md px-3 py-1.5 bg-white"
                      >
                        <option value="">اختر القسم</option>
                        {departmentOptions.map((dept) => (
                          <option key={dept.code} value={dept.nameAr}>
                            {dept.nameAr}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-slate-600 mb-1">
                        تعيين الطبيب المختص للمراجعة السريرية
                      </label>
                      <select
                        disabled={!canClassify}
                        value={assignedPhysicianId}
                        onChange={(e) => setAssignedPhysicianId(e.target.value)}
                        className="w-full text-sm border border-slate-200 rounded-md px-3 py-1.5 bg-white"
                      >
                        <option value="">{physicians.length ? 'اختر الطبيب المختص' : 'لا يوجد أطباء مفعّلون'}</option>
                        {physicians.map((doc) => (
                          <option key={doc.id} value={doc.id}>
                            {doc.fullName} — {doc.department}
                          </option>
                        ))}
                      </select>
                      {physicians.length === 0 && (
                        <p className="mt-1 text-[11px] text-amber-700">لا يمكن توجيه الإحالة قبل تحميل أطباء فعليين ومفعّلين.</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canClassify || !assignedPhysicianId || !inboundSpecialty.trim() || !inboundBedCategory || !inboundBedWard}
                    onClick={async () => {
                      if (!inboundBedCategory) return;
                      const saved = await classifyAndAssignInbound(
                        activeReferral.id,
                        inboundSpecialty,
                        inboundBedCategory,
                        inboundBedWard,
                        assignedPhysicianId
                      );
                      setBanner(saved
                        ? `تم حفظ تصنيف الإحالة الواردة ${activeReferral.id} وتعيين الطبيب المختص.`
                        : 'تعذر حفظ التصنيف أو تعيين الطبيب في قاعدة البيانات؛ لم يتم اعتماد التغيير.');
                    }}
                    className="w-full px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors disabled:opacity-50"
                  >
                    حفظ التصنيف وإرسال الطلب للطبيب المختص
                  </button>
                </div>
              )}

              {/* OUTBOUND STEP 5: HIS Pull + Eligibility/Policy Expiry Verification + Ministerial Number */}
              {activeReferral.direction === 'outbound' && (
                <>
                  <div className="space-y-2 pb-4 border-b border-slate-100">
                    <label className="text-xs font-semibold text-slate-700">تصنيف الحالة</label>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        ['inpatient', 'emergency', 'life_saving', 'outpatient', 'service_purchase'] as CaseClassification[]
                      ).map((cls) => (
                        <button
                          key={cls}
                          type="button"
                          disabled={!canClassify}
                          onClick={() => classifyReferral(activeReferral.id, cls)}
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                            activeReferral.classification === cls
                              ? 'border-teal-700 bg-teal-50 text-teal-800'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {CLASSIFICATION_LABELS[cls]}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* HIS Pull & Eligibility Expiry Check */}
                  <div className="space-y-3 pb-4 border-b border-slate-100">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-semibold text-slate-900">
                        1. تكامل HIS والأهلية والوثيقة
                      </div>
                      <span
                        className={`text-xs font-medium ${
                          activeReferral.hisPulled ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {activeReferral.hisPulled ? 'حالة محفوظة' : 'غير متاح: تكامل HIS غير موصول'}
                      </span>
                    </div>

                    <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      تكامل HIS غير موصول حالياً. لا يمكن سحب البيانات أو اعتماد الأهلية من هذه الشاشة، ولن تُنشأ نتيجة افتراضية.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">
                          تاريخ انتهاء الوثيقة / الأهلية
                        </label>
                        <input
                          type="date"
                          disabled={!canPullHis}
                          value={policyExpiryDraft}
                          onChange={(e) => setPolicyExpiryDraft(e.target.value)}
                          className="w-full text-sm font-mono border border-slate-200 rounded-md px-3 py-1.5"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-slate-800 pt-5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!canPullHis}
                          checked={eligibilityChecked}
                          onChange={(e) => setEligibilityChecked(e.target.checked)}
                          className="rounded border-slate-300 text-teal-700"
                        />
                        <span>تأكيد صلاحية الأهلية والوثيقة</span>
                      </label>
                    </div>

                    <textarea
                      rows={2}
                      disabled={!canPullHis}
                      value={hisCustomNote || activeReferral.hisNotes || ''}
                      onChange={(e) => setHisCustomNote(e.target.value)}
                      placeholder="ملاحظات سحب البيانات من نظام المستشفى HIS..."
                      className="w-full text-sm border border-slate-200 rounded-md p-2 focus:outline-none focus:border-teal-700"
                    />

                    <button
                      type="button"
                      disabled={!canPullHis}
                      onClick={() => {
                        if (!canPullHis) {
                          setBanner('تكامل HIS غير موصول؛ لم يتم تعديل بيانات الإحالة.');
                          return;
                        }
                        pullHisData(activeReferral.id, {
                          eligibilityVerified: eligibilityChecked,
                          policyExpiryDate: policyExpiryDraft,
                          notes: hisCustomNote.trim() || undefined,
                        });
                        setBanner(`تم سحب بيانات HIS والتحقق من تاريخ انتهاء الوثيقة للطلب ${activeReferral.id}.`);
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium border border-slate-300 text-slate-800 bg-white hover:bg-slate-50 rounded-md transition-colors"
                    >
                      <Database className="w-4 h-4 text-teal-700" />
                      <span>سحب بيانات HIS واعتماد التحقق من الوثيقة</span>
                    </button>
                  </div>

                  {/* Issue Ministerial Number & Notify Physician */}
                  <div className="space-y-3 pb-4 border-b border-slate-100">
                    <div className="text-sm font-semibold text-slate-900">
                      2. إصدار الإحالة بالمنصة الوزارية وإدخال الرقم الوزاري
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">
                          الرقم الوزاري الصادر *
                        </label>
                        <input
                          type="text"
                          disabled={!canIssueNumber || Boolean(activeReferral.ministerialNumber)}
                          value={activeReferral.ministerialNumber ?? ministerialInput}
                          onChange={(e) => setMinisterialInput(e.target.value)}
                          placeholder="أدخل الرقم الوزاري المعتمد"
                          className="w-full text-sm font-mono border border-slate-200 rounded-md px-3 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">
                          المستشفى المستقبِل
                        </label>
                        <input
                          type="text"
                          list="coordinator-hospitals-datalist"
                          disabled={!canIssueNumber || Boolean(activeReferral.ministerialNumber)}
                          value={targetHospitalDraft || activeReferral.targetHospital}
                          onChange={(e) => setTargetHospitalDraft(e.target.value)}
                          className="w-full text-sm border border-slate-200 rounded-md px-3 py-1.5"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!canIssueNumber || Boolean(activeReferral.ministerialNumber) || !ministerialInput.trim() || !(targetHospitalDraft.trim() || activeReferral.targetHospital.trim())}
                      onClick={async () => {
                        const saved = await issueMinisterialNumber(
                          activeReferral.id,
                          ministerialInput,
                          targetHospitalDraft.trim() || activeReferral.targetHospital
                        );
                        setBanner(saved
                          ? `تم حفظ الرقم الوزاري وإشعار الطبيب بأن المعاملة ${activeReferral.id} مكتملة وبانتظار قبول المستشفى المستقبِل.`
                          : 'تعذر حفظ الرقم الوزاري أو المستشفى المستقبِل؛ لم يتم اعتماد التغيير.');
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors disabled:bg-slate-200 disabled:text-slate-500"
                    >
                      <FileBadge2 className="w-4 h-4" />
                      <span>
                        {activeReferral.ministerialNumber
                          ? `تم الإدخال (${activeReferral.ministerialNumber}) وإشعار الطبيب`
                          : 'إدخال الرقم الوزاري وإشعار الطبيب'}
                      </span>
                    </button>
                  </div>
                </>
              )}

              {/* Insurance / Service Purchase summary if present */}
              {(activeReferral.insuranceCoding || activeReferral.servicePurchase?.completedByPhysician) && (
                <div className="p-3 border border-teal-200 bg-teal-50/50 rounded-md space-y-1 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-teal-900">
                    <ShieldCheck className="w-4 h-4 text-teal-700" />
                    <span>بيانات التأمين وشراء الخدمة المكتملة</span>
                  </div>
                  {activeReferral.insuranceCoding && (
                    <div className="font-mono text-slate-700">
                      {activeReferral.insuranceCoding.drgCode} ·{' '}
                      {activeReferral.insuranceCoding.insuranceCode} · ICD:{' '}
                      {activeReferral.insuranceCoding.icdCodes.join(', ')}
                    </div>
                  )}
                  {activeReferral.servicePurchase?.completedByPhysician && (
                    <div className="text-slate-700">
                      شراء خدمة: {activeReferral.servicePurchase.serviceCode} —{' '}
                      {activeReferral.servicePurchase.serviceDescription}
                    </div>
                  )}
                </div>
              )}

              {/* Follow-up & Final Closure (Arrival / Apology / Transfer Completion) */}
              <div className="space-y-3">
                <div className="text-sm font-semibold text-slate-900">
                  متابعة الوصول / الاعتذار وإغلاق الإحالة
                </div>
                <input
                  type="text"
                  disabled={
                    !canClose ||
                    activeReferral.status === 'closed' ||
                    activeReferral.status === 'closed_internal'
                  }
                  value={closureNote}
                  onChange={(e) => setClosureNote(e.target.value)}
                  placeholder={
                    activeReferral.status === 'no_bed_return_coordinator'
                      ? 'سبب الاعتذار للمستشفى المرسل لعدم توفر السرير...'
                      : 'تأكيد وصول المريض أو إتمام النقل للمستشفى المستقبِل...'
                  }
                  className="w-full text-sm border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700 disabled:bg-slate-50"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={
                      !canClose ||
                      activeReferral.status === 'closed' ||
                      activeReferral.status === 'closed_internal' ||
                      activeReferral.status === 'transferred'
                    }
                    onClick={() => {
                      closeReferral(
                        activeReferral.id,
                        closureNote.trim() || 'تم قبول المستشفى المستقبِل وتأكيد النقل.',
                        true
                      );
                      setBanner(`تم تأكيد نقل المريض للطلب ${activeReferral.id}.`);
                    }}
                    className="px-3 py-2 text-xs font-medium border border-emerald-700 text-emerald-800 hover:bg-emerald-50 rounded-md transition-colors disabled:opacity-50"
                  >
                    تأكيد النقل / القبول
                  </button>
                  <button
                    type="button"
                    disabled={
                      !canClose ||
                      activeReferral.status === 'closed' ||
                      activeReferral.status === 'closed_internal'
                    }
                    onClick={() => {
                      closeReferral(
                        activeReferral.id,
                        closureNote.trim() ||
                          (activeReferral.status === 'no_bed_return_coordinator'
                            ? 'تم الاعتذار رسمياً للمستشفى المرسل لعدم توفر سرير وإغلاق الإحالة.'
                            : 'تم تأكيد وصول المريض وإغلاق الإحالة نهائياً.'),
                        false
                      );
                      setBanner(`تم إغلاق الإحالة ${activeReferral.id} نهائياً.`);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 rounded-md transition-colors disabled:opacity-50"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>
                      {activeReferral.status === 'no_bed_return_coordinator' ||
                      activeReferral.status === 'returned_to_coordinator_inbound'
                        ? 'تسجيل الاعتذار وإغلاق الإحالة'
                        : 'متابعة الوصول وإغلاق الإحالة'}
                    </span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <ReferralDetailDrawer
        referral={drawerReferral}
        onClose={() => setDrawerReferral(null)}
      />
    </div>
  );
};
