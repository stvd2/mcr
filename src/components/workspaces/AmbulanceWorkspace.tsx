import React, { useEffect, useMemo, useState } from 'react';
import {
  Ambulance,
  CheckCircle2,
  XCircle,
  Clock,
  Plus,
  Search,
  Eye,
  AlertTriangle,
  Save,
  X,
} from 'lucide-react';
import { isReferralAcceptedForAmbulance, useApp } from '../../context/AppContext';
import { AmbulanceTransferStatus, ReferralCase } from '../../types/rbac';
import { DirectionText, StatusLabel } from '../shared/StatusText';
import { ReferralDetailDrawer } from '../shared/ReferralDetailDrawer';

const NON_TRANSFER_PRESET_REASONS = [
  'عدم استقرار الحالة السريرية للمريض وقت النقل',
  'رفض المريض أو ذويه النقل الإسعافي',
  'عدم توفر مركبة إسعاف مجهزة في الموعد المحدد',
  'تحسّن الحالة واستكمال العلاج في القسم الحالي',
  'تأجيل الاستقبال من المستشفى المستقبِل',
];

const TRANSFER_STATUS_META: Record<
  AmbulanceTransferStatus,
  { label: string; textClass: string; borderClass: string; bgClass: string }
> = {
  pending: {
    label: 'بانتظار تأكيد النقل',
    textClass: 'text-amber-700',
    borderClass: 'border-amber-200',
    bgClass: 'bg-amber-50/70',
  },
  transferred: {
    label: 'تم النقل',
    textClass: 'text-emerald-700',
    borderClass: 'border-emerald-200',
    bgClass: 'bg-emerald-50/70',
  },
  not_transferred: {
    label: 'لم يُنقل',
    textClass: 'text-red-700',
    borderClass: 'border-red-200',
    bgClass: 'bg-red-50/70',
  },
};

export const AmbulanceWorkspace: React.FC = () => {
  const { state, activeRole, hasPermission, saveAmbulanceTransfer } = useApp();

  const canEditAmbulance =
    hasPermission('manage_ambulance_transfers') ||
    hasPermission('classify_referrals') ||
    hasPermission('close_referral') ||
    hasPermission('check_and_assign_bed') ||
    hasPermission('create_outbound_referral') ||
    hasPermission('respond_inbound_medical') ||
    hasPermission('manage_system_admin');

  const transferByRefCode = useMemo(() => {
    const map = new Map<string, (typeof state.ambulanceTransfers)[number]>();
    for (const item of state.ambulanceTransfers) {
      map.set(item.referralRefCode, item);
    }
    return map;
  }, [state.ambulanceTransfers]);

  const referralByRefCode = useMemo(() => {
    const map = new Map<string, ReferralCase>();
    for (const r of state.referrals) {
      map.set(r.id, r);
    }
    return map;
  }, [state.referrals]);

  // All accepted referrals that have NOT yet been added to ambulance_transfers
  const acceptedAvailableForNew = useMemo(
    () =>
      state.referrals.filter(
        (r) => isReferralAcceptedForAmbulance(r) && !transferByRefCode.has(r.id)
      ),
    [state.referrals, transferByRefCode]
  );

  // Add-New modal/panel state
  const [showAddNew, setShowAddNew] = useState<boolean>(
    () => state.ambulanceTransfers.length === 0
  );
  const [newSelectedRefCode, setNewSelectedRefCode] = useState<string>('');
  const [newTransferStatus, setNewTransferStatus] =
    useState<AmbulanceTransferStatus>('pending');
  const [newNonTransferReason, setNewNonTransferReason] = useState<string>('');
  const [newAmbulanceTeam, setNewAmbulanceTeam] = useState<string>('');
  const [newDriverOrParamedic, setNewDriverOrParamedic] = useState<string>('');
  const [newDispatchNotes, setNewDispatchNotes] = useState<string>('');
  const [newSearchQuery, setNewSearchQuery] = useState<string>('');
  const [savingNew, setSavingNew] = useState<boolean>(false);

  // Main split-view filters & workbench state
  const [statusFilter, setStatusFilter] = useState<'all' | AmbulanceTransferStatus>('all');
  const [listSearch, setListSearch] = useState<string>('');
  const [selectedTransferRefCode, setSelectedTransferRefCode] = useState<string>(
    () => state.ambulanceTransfers[0]?.referralRefCode ?? ''
  );

  const [editStatus, setEditStatus] = useState<AmbulanceTransferStatus>('pending');
  const [editReason, setEditReason] = useState<string>('');
  const [editTeam, setEditTeam] = useState<string>('');
  const [editDriver, setEditDriver] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');
  const [editDepartedAt, setEditDepartedAt] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  const [drawerReferral, setDrawerReferral] = useState<ReferralCase | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Keep default selection synced when available items change
  useEffect(() => {
    if (acceptedAvailableForNew.length === 0) {
      setNewSelectedRefCode('');
    } else if (
      !acceptedAvailableForNew.some((r) => r.id === newSelectedRefCode)
    ) {
      setNewSelectedRefCode(acceptedAvailableForNew[0].id);
    }
  }, [acceptedAvailableForNew, newSelectedRefCode]);

  const filteredAcceptedForNew = useMemo(() => {
    const q = newSearchQuery.trim().toLowerCase();
    if (!q) return acceptedAvailableForNew;
    return acceptedAvailableForNew.filter(
      (r) =>
        r.id.toLowerCase().includes(q) ||
        r.patientName.toLowerCase().includes(q) ||
        (r.nationalId ?? '').toLowerCase().includes(q) ||
        (r.ministerialNumber ?? '').toLowerCase().includes(q) ||
        r.targetHospital.toLowerCase().includes(q) ||
        r.sourceHospital.toLowerCase().includes(q)
    );
  }, [acceptedAvailableForNew, newSearchQuery]);

  const filteredTransfers = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return state.ambulanceTransfers.filter((tr) => {
      if (statusFilter !== 'all' && tr.transferStatus !== statusFilter) return false;
      if (!q) return true;
      const ref = referralByRefCode.get(tr.referralRefCode);
      return (
        tr.referralRefCode.toLowerCase().includes(q) ||
        (ref?.patientName ?? '').toLowerCase().includes(q) ||
        (ref?.nationalId ?? '').toLowerCase().includes(q) ||
        (ref?.ministerialNumber ?? '').toLowerCase().includes(q) ||
        (tr.ambulanceTeam ?? '').toLowerCase().includes(q) ||
        (tr.nonTransferReason ?? '').toLowerCase().includes(q)
      );
    });
  }, [state.ambulanceTransfers, statusFilter, listSearch, referralByRefCode]);

  const activeTransfer = useMemo(() => {
    if (filteredTransfers.length === 0) return null;
    return (
      filteredTransfers.find((t) => t.referralRefCode === selectedTransferRefCode) ??
      filteredTransfers[0]
    );
  }, [filteredTransfers, selectedTransferRefCode]);

  const activeReferral = activeTransfer
    ? referralByRefCode.get(activeTransfer.referralRefCode) ?? null
    : null;
  const isHistoricalTransfer = Boolean(
    activeTransfer && activeReferral && !isReferralAcceptedForAmbulance(activeReferral)
  );
  const canEditSelectedTransfer = canEditAmbulance && Boolean(activeReferral) && !isHistoricalTransfer;

  // Populate workbench editor whenever selected transfer changes
  useEffect(() => {
    if (!activeTransfer) return;
    setEditStatus(activeTransfer.transferStatus);
    setEditReason(activeTransfer.nonTransferReason ?? '');
    setEditTeam(activeTransfer.ambulanceTeam ?? '');
    setEditDriver(activeTransfer.driverOrParamedic ?? '');
    setEditNotes(activeTransfer.dispatchNotes ?? '');
    setEditDepartedAt(activeTransfer.departedAtText ?? '');
  }, [
    activeTransfer?.referralRefCode,
    activeTransfer?.transferStatus,
    activeTransfer?.nonTransferReason,
    activeTransfer?.ambulanceTeam,
    activeTransfer?.driverOrParamedic,
    activeTransfer?.dispatchNotes,
    activeTransfer?.departedAtText,
  ]);

  const counts = useMemo(() => {
    let pending = 0;
    let transferred = 0;
    let notTransferred = 0;
    for (const tr of state.ambulanceTransfers) {
      if (tr.transferStatus === 'pending') pending++;
      else if (tr.transferStatus === 'transferred') transferred++;
      else if (tr.transferStatus === 'not_transferred') notTransferred++;
    }
    return {
      readyForNew: acceptedAvailableForNew.length,
      pending,
      transferred,
      notTransferred,
    };
  }, [state.ambulanceTransfers, acceptedAvailableForNew.length]);

  const handleCreateNewDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackBanner(null);

    if (!newSelectedRefCode) {
      setFeedbackBanner({
        type: 'error',
        text: 'يرجى اختيار إحالة مقبولة من القائمة أولاً.',
      });
      return;
    }

    if (newTransferStatus === 'not_transferred' && !newNonTransferReason.trim()) {
      setFeedbackBanner({
        type: 'error',
        text: 'يجب ذكر سبب عدم النقل عند اختيار «لم يُنقل».',
      });
      return;
    }

    setSavingNew(true);
    const res = await saveAmbulanceTransfer({
      refCode: newSelectedRefCode,
      transferStatus: newTransferStatus,
      nonTransferReason:
        newTransferStatus === 'not_transferred' ? newNonTransferReason.trim() : '',
      ...(newTransferStatus === 'not_transferred'
        ? {}
        : {
            ambulanceTeam: newAmbulanceTeam.trim(),
            driverOrParamedic: newDriverOrParamedic.trim(),
          }),
      dispatchNotes: newDispatchNotes.trim(),
    });
    setSavingNew(false);

    if (!res.ok) {
      setFeedbackBanner({
        type: 'error',
        text: res.error || 'تعذر إضافة الإحالة إلى النقل الإسعافي.',
      });
      return;
    }

    setSelectedTransferRefCode(newSelectedRefCode);
    setNewTransferStatus('pending');
    setNewNonTransferReason('');
    setNewAmbulanceTeam('');
    setNewDriverOrParamedic('');
    setNewDispatchNotes('');
    setShowAddNew(false);
    setFeedbackBanner({
      type: 'success',
      text: `تمت إضافة الإحالة ${newSelectedRefCode} إلى سجل النقل الإسعافي بنجاح.`,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTransfer || !canEditSelectedTransfer) return;
    setFeedbackBanner(null);

    if (editStatus === 'not_transferred' && !editReason.trim()) {
      setFeedbackBanner({
        type: 'error',
        text: 'يجب ذكر سبب عدم النقل عند اختيار «لم يُنقل».',
      });
      return;
    }

    setSavingEdit(true);
    const res = await saveAmbulanceTransfer({
      refCode: activeTransfer.referralRefCode,
      transferStatus: editStatus,
      nonTransferReason: editStatus === 'not_transferred' ? editReason.trim() : '',
      ...(editStatus === 'not_transferred'
        ? {}
        : {
            ambulanceTeam: editTeam.trim(),
            driverOrParamedic: editDriver.trim(),
          }),
      dispatchNotes: editNotes.trim(),
      departedAtText: editStatus === 'transferred' ? editDepartedAt.trim() : '',
    });
    setSavingEdit(false);

    if (!res.ok) {
      setFeedbackBanner({
        type: 'error',
        text: res.error || 'تعذر تحديث حالة النقل الإسعافي.',
      });
      return;
    }

    const statusLabel = TRANSFER_STATUS_META[editStatus].label;
    setFeedbackBanner({
      type: 'success',
      text: `تم حفظ حالة النقل الإسعافي للإحالة ${activeTransfer.referralRefCode}: ${statusLabel}.`,
    });
  };

  const selectedNewReferral = useMemo(
    () => acceptedAvailableForNew.find((r) => r.id === newSelectedRefCode) ?? null,
    [acceptedAvailableForNew, newSelectedRefCode]
  );

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-slate-900">
            <Ambulance className="w-5 h-5 text-teal-700 shrink-0" />
            <h2 className="text-base font-bold">إدارة النقل الإسعافي ومتابعة التنفيذ</h2>
          </div>
          <p className="text-xs text-slate-500">
            تظهر الإحالات المقبولة تلقائياً في «أضف جديد» لإدراجها في حركة الإسعاف وتوثيق هل تم النقل أم لم يُنقل مع ذكر السبب.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddNew((prev) => !prev)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 text-white transition-colors whitespace-nowrap"
        >
          {showAddNew ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>أضف جديد</span>
          <span className="font-mono tabular-nums px-1.5 py-0.5 rounded bg-teal-800/80 text-teal-50 text-[11px]">
            {counts.readyForNew}
          </span>
        </button>
      </div>

      {/* Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`border rounded-lg px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
            )}
            <span>{feedbackBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-slate-500 hover:text-slate-800"
            aria-label="إغلاق التنبيه"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1">
          <div className="text-xs text-slate-500">إحالات مقبولة في «أضف جديد»</div>
          <div className="text-2xl font-bold text-teal-700 font-mono tabular-nums">
            {counts.readyForNew}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1">
          <div className="text-xs text-slate-500">بانتظار تأكيد النقل</div>
          <div className="text-2xl font-bold text-amber-700 font-mono tabular-nums">
            {counts.pending}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1">
          <div className="text-xs text-slate-500">تم النقل</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
            {counts.transferred}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1">
          <div className="text-xs text-slate-500">لم يُنقل</div>
          <div className="text-2xl font-bold text-red-700 font-mono tabular-nums">
            {counts.notTransferred}
          </div>
        </div>
      </div>

      {/* Add New Panel ("أضف جديد") */}
      {showAddNew && (
        <section className="bg-white border border-teal-200 rounded-lg overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 bg-teal-50/70 border-b border-teal-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-teal-700" />
              <h3 className="text-sm font-bold text-slate-900">
                أضف جديد — الإحالات المقبولة الجاهزة للنقل الإسعافي ({acceptedAvailableForNew.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowAddNew(false)}
              className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>إخفاء</span>
            </button>
          </div>

          {acceptedAvailableForNew.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Ambulance className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-slate-800">
                لا توجد إحالات مقبولة غير مدرجة في قائمة النقل الإسعافي حالياً
              </div>
              <p className="text-xs text-slate-500 max-w-lg mx-auto">
                بمجرد قبول أي إحالة واردة من الطبيب المختص أو صدور الرقم الوزاري لأي إحالة صادرة، ستظهر هنا تلقائياً ضمن «أضف جديد».
              </p>
            </div>
          ) : (
            <form onSubmit={handleCreateNewDispatch} className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Step 1: Select Accepted Referral */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-800">
                    1. اختر الإحالة المقبولة ({filteredAcceptedForNew.length})
                  </label>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={newSearchQuery}
                      onChange={(e) => setNewSearchQuery(e.target.value)}
                      placeholder="بحث برقم الإحالة أو اسم المريض..."
                      className="w-full pr-8 pl-3 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                    />
                  </div>
                </div>

                <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {filteredAcceptedForNew.map((ref) => {
                    const selected = ref.id === newSelectedRefCode;
                    return (
                      <button
                        key={ref.id}
                        type="button"
                        onClick={() => setNewSelectedRefCode(ref.id)}
                        className={`w-full text-right p-3 transition-colors space-y-1.5 ${
                          selected
                            ? 'bg-teal-50 border-r-4 border-r-teal-700'
                            : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-xs font-bold text-slate-900">
                              {ref.id}
                            </span>
                            <DirectionText direction={ref.direction} />
                            <span className="text-xs font-semibold text-slate-800 truncate">
                              {ref.patientName}
                            </span>
                          </div>
                          <StatusLabel status={ref.status} />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="truncate">
                            {ref.sourceHospital} ← {ref.targetHospital}
                          </span>
                          {ref.ministerialNumber && (
                            <span className="font-mono tabular-nums text-slate-600">
                              الرقم الوزاري: {ref.ministerialNumber}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600 truncate">
                          التشخيص: {ref.diagnosis}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Dispatch details & Transfer outcome */}
              <div className="lg:col-span-5 space-y-4 bg-slate-50/70 border border-slate-200 rounded-lg p-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-slate-900">
                    2. بيانات وتحديد حالة النقل الإسعافي
                  </div>
                  {selectedNewReferral && (
                    <div className="text-[11px] text-slate-600">
                      المعاملة المختارة:{' '}
                      <span className="font-mono font-bold text-teal-800">
                        {selectedNewReferral.id}
                      </span>{' '}
                      — {selectedNewReferral.patientName}
                    </div>
                  )}
                </div>

                {newTransferStatus !== 'not_transferred' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="new-ambulance-team"
                      className="block text-[11px] font-medium text-slate-700"
                    >
                      الفرقة الإسعافية / رقم المركبة
                    </label>
                    <input
                      id="new-ambulance-team"
                      type="text"
                      value={newAmbulanceTeam}
                      onChange={(e) => setNewAmbulanceTeam(e.target.value)}
                      placeholder="مثال: فرقة الإسعاف أ-12"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="new-driver"
                      className="block text-[11px] font-medium text-slate-700"
                    >
                      المسعف / السائق المناوب
                    </label>
                    <input
                      id="new-driver"
                      type="text"
                      value={newDriverOrParamedic}
                      onChange={(e) => setNewDriverOrParamedic(e.target.value)}
                      placeholder="الاسم الثلاثي"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                    />
                  </div>
                </div>
                )}

                {/* هل تم النقل؟ */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-800">
                    حالة النقل المبدئية / المباشرة (هل تم النقل؟)
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setNewTransferStatus('pending')}
                      className={`px-2.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                        newTransferStatus === 'pending'
                          ? 'bg-amber-50 border-amber-600 text-amber-800 font-semibold'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      بانتظار النقل
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewTransferStatus('transferred')}
                      className={`px-2.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                        newTransferStatus === 'transferred'
                          ? 'bg-emerald-50 border-emerald-700 text-emerald-800 font-semibold'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      تم النقل
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewTransferStatus('not_transferred');
                        setNewAmbulanceTeam('');
                        setNewDriverOrParamedic('');
                      }}
                      className={`px-2.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                        newTransferStatus === 'not_transferred'
                          ? 'bg-red-50 border-red-700 text-red-800 font-semibold'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      لم يُنقل
                    </button>
                  </div>
                </div>

                {newTransferStatus === 'not_transferred' && (
                  <div className="space-y-2 bg-red-50/70 border border-red-200 rounded-md p-3">
                    <label
                      htmlFor="new-non-transfer-reason"
                      className="block text-xs font-semibold text-red-900"
                    >
                      سبب عدم النقل <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id="new-non-transfer-reason"
                      rows={2}
                      required
                      value={newNonTransferReason}
                      onChange={(e) => setNewNonTransferReason(e.target.value)}
                      placeholder="اذكر سبب عدم النقل بوضوح..."
                      className="w-full px-3 py-2 text-xs bg-white border border-red-300 rounded-md focus:outline-none focus:border-red-600"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {NON_TRANSFER_PRESET_REASONS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setNewNonTransferReason(preset)}
                          className="text-[11px] px-2 py-1 rounded border border-red-200 bg-white text-red-800 hover:bg-red-100/70 text-right"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <label
                    htmlFor="new-dispatch-notes"
                    className="block text-[11px] font-medium text-slate-700"
                  >
                    ملاحظات التنسيق (اختياري)
                  </label>
                  <input
                    id="new-dispatch-notes"
                    type="text"
                    value={newDispatchNotes}
                    onChange={(e) => setNewDispatchNotes(e.target.value)}
                    placeholder="تجهيزات مطلوبة أثناء النقل أو نقطة الالتقاء..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>

                {!canEditAmbulance && (
                  <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                    صلاحية العرض فقط — الإضافة متاحة للمنسق والطبيب وإدارة الأسرّة ومدير النظام.
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!canEditAmbulance || !newSelectedRefCode || savingNew}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>{savingNew ? 'جاري الحفظ...' : 'إضافة إلى سجل النقل الإسعافي'}</span>
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Main Split View: 7 cols list + 5 cols workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Transfer List (7 cols) */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                سجل حالات النقل الإسعافي ({filteredTransfers.length})
              </h3>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="بحث برقم الإحالة، المريض، أو السبب..."
                  className="w-full pr-8 pl-3 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            {/* Segmented Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `الكل (${state.ambulanceTransfers.length})` },
                  { id: 'pending', label: `بانتظار التأكيد (${counts.pending})` },
                  { id: 'transferred', label: `تم النقل (${counts.transferred})` },
                  { id: 'not_transferred', label: `لم يُنقل (${counts.notTransferred})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-teal-700 border-teal-700 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredTransfers.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Ambulance className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-slate-800">
                لا توجد إحالات مسجلة في قائمة النقل الإسعافي
              </div>
              <p className="text-xs text-slate-500">
                اضغط على «أضف جديد» أعلاه لاختيار أي إحالة مقبولة وتوثيق حالة النقل الإسعافي.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
              {filteredTransfers.map((tr) => {
                const ref = referralByRefCode.get(tr.referralRefCode);
                const meta = TRANSFER_STATUS_META[tr.transferStatus];
                const isSelected = activeTransfer?.referralRefCode === tr.referralRefCode;
                return (
                  <button
                    key={tr.referralRefCode}
                    type="button"
                    onClick={() => setSelectedTransferRefCode(tr.referralRefCode)}
                    className={`w-full text-right p-4 transition-colors space-y-2 ${
                      isSelected
                        ? 'bg-teal-50/70 border-r-4 border-r-teal-700'
                        : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {tr.referralRefCode}
                        </span>
                        {ref && <DirectionText direction={ref.direction} />}
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {ref?.patientName ?? 'مريض محال'}
                        </span>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${meta.textClass}`}
                      >
                        {tr.transferStatus === 'transferred' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : tr.transferStatus === 'not_transferred' ? (
                          <XCircle className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{meta.label}</span>
                      </span>
                    </div>

                    {ref && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="truncate">
                          {ref.sourceHospital} ← {ref.targetHospital}
                        </span>
                        {ref.ministerialNumber && (
                          <span className="font-mono tabular-nums text-[11px] text-slate-600">
                            الرقم الوزاري: {ref.ministerialNumber}
                          </span>
                        )}
                      </div>
                    )}

                    {tr.transferStatus === 'not_transferred' && tr.nonTransferReason && (
                      <div className="text-xs text-red-800 bg-red-50 border border-red-200 rounded px-2.5 py-1.5">
                        <span className="font-semibold">سبب عدم النقل: </span>
                        <span>{tr.nonTransferReason}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span>
                        {tr.ambulanceTeam ? `الفرقة: ${tr.ambulanceTeam}` : 'لم تُحدد الفرقة بعد'}
                        {tr.driverOrParamedic ? ` · ${tr.driverOrParamedic}` : ''}
                      </span>
                      <span className="font-mono tabular-nums">
                        آخر تحديث: {tr.updatedAtText}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Selected Transfer Workbench (5 cols) */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          {!activeTransfer ? (
            <div className="p-8 text-center text-xs text-slate-500 space-y-2">
              <Ambulance className="w-7 h-7 text-slate-300 mx-auto" />
              <div>اختر إحالة من القائمة لعرض تفاصيل النقل الإسعافي أو تحديث حالتها.</div>
            </div>
          ) : (
            <form onSubmit={handleSaveEdit} className="p-4 sm:p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {activeTransfer.referralRefCode}
                    </span>
                    {activeReferral && <DirectionText direction={activeReferral.direction} />}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {activeReferral?.patientName ?? 'ملف إحالة'}
                  </div>
                  {activeReferral && (
                    <div className="text-xs text-slate-500">
                      {activeReferral.sourceHospital} ← {activeReferral.targetHospital}
                    </div>
                  )}
                </div>

                {activeReferral && activeRole.id !== 'ambulance_manager' && (
                  <button
                    type="button"
                    onClick={() => setDrawerReferral(activeReferral)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5 text-teal-700" />
                    <span>ملف الإحالة</span>
                  </button>
                )}
              </div>

              {activeReferral && activeReferral.diagnosis && (
                <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">حالة الإحالة الحالية:</span>
                    <StatusLabel status={activeReferral.status} />
                  </div>
                  <div className="text-slate-700">
                    <span className="text-slate-500">التشخيص: </span>
                    {activeReferral.diagnosis}
                  </div>
                  {activeReferral.ministerialNumber && (
                    <div className="text-slate-700 font-mono tabular-nums">
                      <span className="text-slate-500 font-sans">الرقم الوزاري: </span>
                      {activeReferral.ministerialNumber}
                    </div>
                  )}
                </div>
              )}

              {isHistoricalTransfer && (
                <div className="text-[11px] text-slate-700 bg-slate-100 border border-slate-200 rounded px-3 py-2">
                  سجل تاريخي لنقل مكتمل مرتبط بإحالة مغلقة — العرض فقط ولا يمكن تعديل بياناته.
                </div>
              )}

              <fieldset
                disabled={!canEditSelectedTransfer}
                className="space-y-4 border-0 p-0 m-0 min-w-0"
              >
              {/* Binary Transfer Outcome Question: هل تم النقل؟ */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-900">
                  توثيق النقل الإسعافي — هل تم النقل؟
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditStatus('transferred')}
                    className={`flex items-center justify-center gap-2 px-3 py-3 text-xs font-semibold rounded-md border transition-colors ${
                      editStatus === 'transferred'
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-emerald-50 hover:border-emerald-300'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>تم النقل</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditStatus('not_transferred');
                      setEditTeam('');
                      setEditDriver('');
                    }}
                    className={`flex items-center justify-center gap-2 px-3 py-3 text-xs font-semibold rounded-md border transition-colors ${
                      editStatus === 'not_transferred'
                        ? 'bg-red-700 border-red-700 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-red-50 hover:border-red-300'
                    }`}
                  >
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>لم يُنقل</span>
                  </button>
                </div>

                {editStatus !== 'pending' && (
                  <button
                    type="button"
                    onClick={() => setEditStatus('pending')}
                    className="text-[11px] text-slate-500 hover:text-slate-800 underline"
                  >
                    إعادة الحالة إلى «بانتظار تأكيد النقل»
                  </button>
                )}
              </div>

              {/* Mandatory Reason when لم يُنقل */}
              {editStatus === 'not_transferred' && (
                <div className="space-y-2 bg-red-50/70 border border-red-200 rounded-md p-3.5">
                  <label
                    htmlFor="edit-non-transfer-reason"
                    className="block text-xs font-bold text-red-900"
                  >
                    سبب عدم النقل <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    id="edit-non-transfer-reason"
                    rows={3}
                    required
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="اكتب السبب التفصيلي لعدم نقل المريض..."
                    className={`w-full px-3 py-2 text-xs bg-white border rounded-md focus:outline-none ${
                      !editReason.trim()
                        ? 'border-red-500 focus:border-red-700'
                        : 'border-red-200 focus:border-red-600'
                    }`}
                  />
                  {!editReason.trim() && (
                    <p className="text-[11px] font-medium text-red-700">
                      حقل إلزامي: لا يمكن حفظ حالة «لم يُنقل» بدون ذكر سبب عدم النقل.
                    </p>
                  )}
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium text-red-800">أسباب شائعة:</div>
                    <div className="flex flex-wrap gap-1.5">
                      {NON_TRANSFER_PRESET_REASONS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setEditReason(preset)}
                          className="text-[11px] px-2 py-1 rounded border border-red-200 bg-white text-red-800 hover:bg-red-100/70 text-right"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Crew Fields: not applicable when the patient was not transferred */}
              {editStatus !== 'not_transferred' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="edit-ambulance-team"
                    className="block text-[11px] font-medium text-slate-700"
                  >
                    الفرقة الإسعافية / المركبة
                  </label>
                  <input
                    id="edit-ambulance-team"
                    type="text"
                    value={editTeam}
                    onChange={(e) => setEditTeam(e.target.value)}
                    placeholder="مثال: فرقة الإسعاف أ-12"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="edit-driver"
                    className="block text-[11px] font-medium text-slate-700"
                  >
                    المسعف / السائق
                  </label>
                  <input
                    id="edit-driver"
                    type="text"
                    value={editDriver}
                    onChange={(e) => setEditDriver(e.target.value)}
                    placeholder="الاسم"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>
              )}

              {editStatus === 'transferred' && (
                <div className="space-y-1">
                  <label htmlFor="edit-departed-at" className="block text-[11px] font-medium text-slate-700">
                    وقت التحرك الفعلي
                  </label>
                  <input id="edit-departed-at" type="datetime-local" value={editDepartedAt} onChange={(e) => setEditDepartedAt(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-teal-700" />
                  <p className="text-[11px] text-slate-500">يُترك فارغاً حتى يتم توثيق التحرك؛ وقت القرار محفوظ بشكل مستقل.</p>
                </div>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="edit-notes"
                  className="block text-[11px] font-medium text-slate-700"
                >
                  ملاحظات النقل
                </label>
                <textarea
                  id="edit-notes"
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="تفاصيل التسليم أو التجهيزات الطبية أثناء النقل..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-100">
                <span>قرار النقل: {activeTransfer.decisionRecordedAtText}</span>
                <span>التحرك الفعلي: {activeTransfer.departedAtText ?? 'لم يوثق بعد'}</span>
                <span className="font-mono tabular-nums">{activeTransfer.updatedAtText}</span>
              </div>

              {!canEditAmbulance && (
                <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                  عرض فقط — صلاحية التحديث متاحة للمنسق والطبيب وإدارة الأسرّة ومدير النظام.
                </div>
              )}

              <button
                type="submit"
                disabled={
                  !canEditSelectedTransfer ||
                  savingEdit ||
                  (editStatus === 'not_transferred' && !editReason.trim())
                }
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white transition-colors"
              >
                <Save className="w-4 h-4" />
                <span>{savingEdit ? 'جاري الحفظ...' : 'حفظ حالة النقل الإسعافي'}</span>
              </button>
              </fieldset>
            </form>
          )}
        </section>
      </div>

      <ReferralDetailDrawer
        referral={drawerReferral}
        onClose={() => setDrawerReferral(null)}
      />
    </div>
  );
};
