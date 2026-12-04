import React, { useMemo, useState } from 'react';
import {
  BedDouble,
  CheckCircle2,
  Forward,
  Wrench,
  Eye,
  AlertTriangle,
  BookmarkCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ELIGIBILITY_LABELS } from '../../data/mockData';
import { ReferralCase } from '../../types/rbac';
import { ClassificationText, DirectionText, StatusLabel } from '../shared/StatusText';
import { ReferralDetailDrawer } from '../shared/ReferralDetailDrawer';

export const BedManagementWorkspace: React.FC = () => {
  const {
    state,
    hasPermission,
    assignOutboundBedAndCloseInternal,
    routeOutboundNoBed,
    reserveBedForInbound,
    returnInboundNoBed,
    confirmActualBedPlacement,
    toggleBedMaintenance,
  } = useApp();

  const canOutbound = hasPermission('view_outbound_referrals');
  const canInbound = hasPermission('view_inbound_referrals');
  const canAssignBed = hasPermission('check_and_assign_bed');
  const canRouteInsurance = hasPermission('route_to_insurance');

  const [trackFilter, setTrackFilter] = useState<'all' | 'outbound' | 'inbound'>('all');
  const [wardFilter, setWardFilter] = useState<string>('all');
  const [selectedRefId, setSelectedRefId] = useState<string>(
    state.referrals.find((r) =>
      ['awaiting_bed_check', 'awaiting_bed_reservation', 'awaiting_bed_confirmation'].includes(
        r.status
      )
    )?.id ??
      state.referrals[0]?.id ??
      ''
  );
  const [selectedBedId, setSelectedBedId] = useState<string>('');
  const [noBedReason, setNoBedReason] = useState<string>('');
  const [drawerReferral, setDrawerReferral] = useState<ReferralCase | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const queueReferrals = useMemo(() => {
    return state.referrals.filter((r) => {
      if (r.direction === 'outbound' && !canOutbound) return false;
      if (r.direction === 'inbound' && !canInbound) return false;
      if (trackFilter === 'outbound' && r.direction !== 'outbound') return false;
      if (trackFilter === 'inbound' && r.direction !== 'inbound') return false;
      return true;
    });
  }, [state.referrals, canOutbound, canInbound, trackFilter]);

  const activeReferral =
    queueReferrals.find((r) => r.id === selectedRefId) ?? queueReferrals[0] ?? null;

  const wards = useMemo(() => {
    return Array.from(new Set(state.beds.map((b) => b.ward)));
  }, [state.beds]);

  const matchingAvailableBeds = useMemo(() => {
    if (!activeReferral) return [];
    return state.beds.filter(
      (b) =>
        b.status === 'available' &&
        (b.ward === activeReferral.requiredBedType ||
          (activeReferral.requiredBedCategory &&
            b.bedCategory === activeReferral.requiredBedCategory))
    );
  }, [state.beds, activeReferral]);

  const allAvailableBeds = useMemo(
    () => state.beds.filter((b) => b.status === 'available'),
    [state.beds]
  );

  const displayedBeds = useMemo(() => {
    if (wardFilter === 'all') return state.beds;
    return state.beds.filter((b) => b.ward === wardFilter);
  }, [state.beds, wardFilter]);

  const bedSummary = useMemo(() => {
    const available = state.beds.filter((b) => b.status === 'available').length;
    const occupied = state.beds.filter((b) => b.status === 'occupied').length;
    const reserved = state.beds.filter((b) => b.status === 'reserved').length;
    const pendingTasks = state.referrals.filter((r) =>
      ['awaiting_bed_check', 'awaiting_bed_reservation', 'awaiting_bed_confirmation'].includes(
        r.status
      )
    ).length;
    return { available, occupied, reserved, pendingTasks };
  }, [state.beds, state.referrals]);

  const handleOutboundAssignAndClose = () => {
    if (!activeReferral || !selectedBedId) return;
    const bed = state.beds.find((b) => b.id === selectedBedId);
    assignOutboundBedAndCloseInternal(activeReferral.id, selectedBedId);
    setActionBanner(
      `تم تأكيد توفر السرير ${bed?.bedNumber ?? ''} للإحالة ${activeReferral.id} وتحويلها مباشرة إلى المنسق لإصدار الرقم الوزاري.`
    );
    setSelectedBedId('');
  };

  const handleOutboundNoBed = () => {
    if (!activeReferral) return;
    if (!noBedReason.trim()) {
      setActionBanner('لا يمكن متابعة مسار عدم توفر السرير قبل إدخال السبب من الموظف.');
      return;
    }
    const isVisitor = activeReferral.patientEligibility === 'visitor';
    const reasonText = noBedReason.trim();
    routeOutboundNoBed(activeReferral.id, reasonText);
    setActionBanner(
      isVisitor
        ? `تم تحويل معاملة المريض الزائر ${activeReferral.id} آلياً إلى قسم التأمين لعدم توفر السرير.`
        : `تم تحويل معاملة المريض غير الزائر ${activeReferral.id} إلى قسم DRG بعد حفظ سبب عدم توفر السرير.`
    );
    setNoBedReason('');
  };

  const handleInboundReserve = () => {
    if (!activeReferral || !selectedBedId) return;
    const bed = state.beds.find((b) => b.id === selectedBedId);
    reserveBedForInbound(activeReferral.id, selectedBedId);
    setActionBanner(
      `تم حجز السرير ${bed?.bedNumber ?? ''} مبدئياً وإعادة الطلب ${activeReferral.id} للطبيب لإكمال الإجراءات السريرية.`
    );
    setSelectedBedId('');
  };

  const handleInboundNoBed = () => {
    if (!activeReferral) return;
    const reasonText =
      noBedReason.trim() ||
      `عدم توفر سرير (${activeReferral.requiredBedCategory ?? activeReferral.requiredBedType}) حالياً.`;
    returnInboundNoBed(activeReferral.id, reasonText);
    setActionBanner(
      `تمت إعادة الإحالة الواردة ${activeReferral.id} إلى المنسق للاعتذار لعدم توفر السرير.`
    );
    setNoBedReason('');
  };

  const handleConfirmActualPlacement = () => {
    if (!activeReferral) return;
    confirmActualBedPlacement(activeReferral.id);
    setActionBanner(
      `تم تأكيد التسكين الفعلي للسرير للإحالة ${activeReferral.id} وإرسالها للمنسق لمتابعة وصول المريض والإغلاق.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Live Capacity Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">الأسرّة المتاحة حالياً</div>
          <div className="text-2xl font-semibold text-teal-700 mt-1 tabular-nums">
            {bedSummary.available}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">أسرّة محجوزة مبدئياً</div>
          <div className="text-2xl font-semibold text-amber-700 mt-1 tabular-nums">
            {bedSummary.reserved}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">الأسرّة المشغولة فعلياً</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {bedSummary.occupied}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">مهام بانتظار إدارة الأسرّة</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {bedSummary.pendingTasks}
          </div>
        </div>
      </div>

      {actionBanner && (
        <div className="flex items-center justify-between gap-4 bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-md text-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{actionBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-xs font-medium text-emerald-800 hover:underline"
          >
            إخفاء
          </button>
        </div>
      )}

      {/* Dual-Track Queue + Bed Decision Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">
              مسارا الصادر والوارد — إدارة الأسرّة
            </h2>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setTrackFilter('all')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                  trackFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                الكل
              </button>
              {canOutbound && (
                <button
                  type="button"
                  onClick={() => setTrackFilter('outbound')}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                    trackFilter === 'outbound'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  الصادر
                </button>
              )}
              {canInbound && (
                <button
                  type="button"
                  onClick={() => setTrackFilter('inbound')}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                    trackFilter === 'inbound'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  الوارد
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
            {queueReferrals.map((ref) => {
              const isSelected = activeReferral?.id === ref.id;
              return (
                <div
                  key={ref.id}
                  onClick={() => {
                    setSelectedRefId(ref.id);
                    setSelectedBedId('');
                    setNoBedReason('');
                  }}
                  className={`p-4 cursor-pointer transition-colors ${
                    isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {ref.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <DirectionText direction={ref.direction} />
                      <span aria-hidden="true">·</span>
                      <ClassificationText classification={ref.classification} />
                    </div>
                    <StatusLabel status={ref.status} />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-slate-900">{ref.patientName}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {ELIGIBILITY_LABELS[ref.patientEligibility]} · السرير المطلوب:{' '}
                        <span className="font-medium text-slate-700">
                          {ref.requiredBedCategory ? `(${ref.requiredBedCategory}) ` : ''}
                          {ref.requiredBedType}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDrawerReferral(ref);
                      }}
                      className="text-xs text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>عرض</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Decision Workbench */}
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          {!activeReferral ? (
            <div className="py-12 text-center text-sm text-slate-500">
              اختر إحالة لفحص توفر السرير واتخاذ القرار.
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
                <p className="text-xs text-slate-600 mt-1">
                  الأهلية: <strong>{ELIGIBILITY_LABELS[activeReferral.patientEligibility]}</strong>{' '}
                  · السرير المطلوب:{' '}
                  <strong>
                    {activeReferral.requiredBedCategory ? `(${activeReferral.requiredBedCategory}) ` : ''}
                    {activeReferral.requiredBedType}
                  </strong>
                </p>
              </div>

              {/* INBOUND STEP 4: Confirm Actual Bed Placement */}
              {activeReferral.direction === 'inbound' &&
              activeReferral.status === 'awaiting_bed_confirmation' ? (
                <div className="p-4 border border-emerald-200 bg-emerald-50/50 rounded-md space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-950">
                    <BookmarkCheck className="w-4 h-4 text-emerald-700" />
                    <span>تأكيد التسكين الفعلي للسرير المحجوز مبدئياً</span>
                  </div>
                  <p className="text-xs text-emerald-900">
                    أكمل الطبيب الإجراءات السريرية للسرير المحجوز:{' '}
                    <span className="font-mono font-semibold">
                      {state.beds.find((b) => b.id === activeReferral.assignedBedId)?.bedNumber}
                    </span>{' '}
                    ({activeReferral.assignedWard}). اضغط لتأكيد التسكين الفعلي وتحويلها للمنسق لمتابعة وصول المريض.
                  </p>
                  <button
                    type="button"
                    disabled={!canAssignBed}
                    onClick={handleConfirmActualPlacement}
                    className="w-full px-4 py-2.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors"
                  >
                    تأكيد التسكين الفعلي وإحالة الطلب للمنسق
                  </button>
                </div>
              ) : (
                <>
                  {/* Availability Banner */}
                  <div
                    className={`p-3.5 rounded-md border text-xs flex items-start gap-2.5 ${
                      matchingAvailableBeds.length > 0
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                        : 'bg-red-50/70 border-red-200 text-red-900'
                    }`}
                  >
                    {matchingAvailableBeds.length > 0 ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold">
                            يتوفر {matchingAvailableBeds.length} سرير شاغر مطابق لاحتياج المريض
                          </div>
                          <div className="mt-0.5">
                            {activeReferral.direction === 'outbound'
                              ? 'بعد تأكيد توفر السرير تنتقل الإحالة مباشرة إلى المنسق لإصدار الرقم الوزاري دون DRG.'
                              : 'يمكنك حجز السرير مبدئياً وإعادة الطلب للطبيب لإكمال الإجراءات.'}
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold">
                            لا يوجد سرير شاغر في القسم/الفئة المطلوبة حالياً
                          </div>
                          <div className="mt-0.5">
                            {activeReferral.direction === 'outbound'
                              ? activeReferral.patientEligibility === 'visitor'
                                ? 'المريض غير مؤهل (زائر): سيتم تحويل المعاملة آلياً إلى قسم التأمين.'
                                : 'المريض غير زائر: يجب إدخال سبب عدم توفر السرير، ثم تمر المعاملة إلى DRG قبل الرقم الوزاري.'
                              : 'في مسار الوارد: عند عدم توفر السرير تُعاد المعاملة للمنسق للاعتذار.'}
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Option A: Place / Reserve Bed */}
                  <div className="space-y-3 pb-5 border-b border-slate-100">
                    <label className="block text-sm font-semibold text-slate-900">
                      {activeReferral.direction === 'outbound'
                        ? '1. توفر السرير: تأكيد السرير وتحويل الإحالة للمنسق'
                        : '1. توفر السرير: حجز السرير مبدئياً وإعادة الطلب للطبيب'}
                    </label>
                    <select
                      disabled={
                        !canAssignBed ||
                        (activeReferral.direction === 'outbound'
                          ? activeReferral.status !== 'awaiting_bed_check'
                          : activeReferral.status !== 'awaiting_bed_reservation')
                      }
                      value={selectedBedId}
                      onChange={(e) => setSelectedBedId(e.target.value)}
                      className="w-full text-sm border border-slate-200 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-teal-700 disabled:bg-slate-50"
                    >
                      <option value="">-- اختر سريراً شاغراً --</option>
                      {matchingAvailableBeds.length > 0 && (
                        <optgroup label="مطابق لفئة/قسم السرير المطلوب">
                          {matchingAvailableBeds.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.bedNumber} — {b.ward} ({b.bedCategory})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="أسرّة أخرى متاحة">
                        {allAvailableBeds
                          .filter((b) => !matchingAvailableBeds.some((m) => m.id === b.id))
                          .map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.bedNumber} — {b.ward} ({b.bedCategory})
                            </option>
                          ))}
                      </optgroup>
                    </select>

                    {activeReferral.direction === 'outbound' ? (
                      <button
                        type="button"
                        disabled={
                          !canAssignBed ||
                          !selectedBedId ||
                          activeReferral.status !== 'awaiting_bed_check'
                        }
                        onClick={handleOutboundAssignAndClose}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors disabled:bg-slate-200 disabled:text-slate-500"
                      >
                        <BedDouble className="w-4 h-4" />
                        <span>تأكيد توفر السرير وتحويل الإحالة للمنسق</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={
                          !canAssignBed ||
                          !selectedBedId ||
                          activeReferral.status !== 'awaiting_bed_reservation'
                        }
                        onClick={handleInboundReserve}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors disabled:bg-slate-200 disabled:text-slate-500"
                      >
                        <BookmarkCheck className="w-4 h-4" />
                        <span>حجز السرير مبدئياً وإعادة الطلب للطبيب</span>
                      </button>
                    )}
                  </div>

                  {/* Option B: No Bed Available Auto-Routing */}
                  <div className="space-y-3">
                    <label className="block text-sm font-semibold text-slate-900">
                      {activeReferral.direction === 'outbound'
                        ? activeReferral.patientEligibility === 'visitor'
                          ? '2. عدم توفر سرير (زائر): تحويل آلي للتأمين'
                          : '2. عدم توفر سرير (غير زائر): سبب إلزامي ثم DRG'
                        : '2. عدم توفر سرير (وارد): إعادة للمنسق للاعتذار'}
                    </label>
                    <input
                      type="text"
                      disabled={
                        !canRouteInsurance ||
                        (activeReferral.direction === 'outbound'
                          ? activeReferral.status !== 'awaiting_bed_check'
                          : activeReferral.status !== 'awaiting_bed_reservation')
                      }
                      value={noBedReason}
                      onChange={(e) => setNoBedReason(e.target.value)}
                      placeholder={`سبب عدم التوفر في ${activeReferral.requiredBedType}...`}
                      className="w-full text-sm border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700 disabled:bg-slate-50"
                    />
                    <button
                      type="button"
                      disabled={
                        !canRouteInsurance ||
                        (activeReferral.direction === 'outbound'
                          ? activeReferral.status !== 'awaiting_bed_check'
                          : activeReferral.status !== 'awaiting_bed_reservation')
                      }
                      onClick={
                        activeReferral.direction === 'outbound'
                          ? handleOutboundNoBed
                          : handleInboundNoBed
                      }
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium border border-red-700 text-red-800 bg-white hover:bg-red-50 rounded-md transition-colors disabled:opacity-50"
                    >
                      <Forward className="w-4 h-4" />
                      <span>
                        {activeReferral.direction === 'outbound'
                          ? activeReferral.patientEligibility === 'visitor'
                            ? 'عدم توفر سرير — تحويل آلي إلى التأمين'
                            : 'عدم توفر سرير — حفظ السبب ثم تحويل إلى DRG'
                          : 'عدم توفر سرير — إعادة للمنسق للاعتذار'}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Live Hospital Bed Inventory Grid */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              خريطة الأسرّة الحية حسب الأقسام والفئات ({displayedBeds.length} سرير)
            </h3>
          </div>
          <select
            value={wardFilter}
            onChange={(e) => setWardFilter(e.target.value)}
            className="text-xs border border-slate-200 rounded-md px-3 py-1.5 bg-white focus:outline-none focus:border-teal-700"
          >
            <option value="all">جميع الأقسام</option>
            {wards.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {displayedBeds.map((bed) => {
            const isAvailable = bed.status === 'available';
            const isOccupied = bed.status === 'occupied';
            const isReserved = bed.status === 'reserved';
            return (
              <div
                key={bed.id}
                className={`border rounded-md p-3 text-xs space-y-1.5 ${
                  isAvailable
                    ? 'border-teal-300 bg-teal-50/40'
                    : isReserved
                    ? 'border-amber-300 bg-amber-50/50'
                    : isOccupied
                    ? 'border-slate-200 bg-slate-50'
                    : 'border-amber-200 bg-amber-50/30'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-slate-900">{bed.bedNumber}</span>
                  <span
                    className={`font-medium ${
                      isAvailable
                        ? 'text-teal-700'
                        : isReserved
                        ? 'text-amber-700'
                        : isOccupied
                        ? 'text-red-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {isAvailable
                      ? 'متاح'
                      : isReserved
                      ? 'محجوز مبدئياً'
                      : isOccupied
                      ? 'مشغول'
                      : 'صيانة'}
                  </span>
                </div>
                <div className="text-slate-600 truncate">
                  {bed.ward} · {bed.bedCategory}
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-slate-200/70">
                  <span className="text-slate-500 truncate max-w-[140px]">
                    {bed.patientName ?? 'جاهز للتسكين'}
                  </span>
                  {!isOccupied && !isReserved && (
                    <button
                      type="button"
                      onClick={() => toggleBedMaintenance(bed.id)}
                      className="text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
                    >
                      <Wrench className="w-3 h-3" />
                      <span>{bed.status === 'maintenance' ? 'تفعيل' : 'صيانة'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <ReferralDetailDrawer
        referral={drawerReferral}
        onClose={() => setDrawerReferral(null)}
      />
    </div>
  );
};
