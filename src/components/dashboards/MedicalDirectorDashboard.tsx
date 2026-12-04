import React, { useMemo, useState } from 'react';
import {
  ArrowUpLeft,
  ArrowDownRight,
  Ambulance,
  BedDouble,
  Search,
  Eye,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CLASSIFICATION_LABELS, WEEKLY_REFERRAL_SERIES } from '../../data/mockData';
import { ReferralCase } from '../../types/rbac';
import { ClassificationText, DirectionText, StatusLabel } from '../shared/StatusText';
import { ReferralDetailDrawer } from '../shared/ReferralDetailDrawer';

export const MedicalDirectorDashboard: React.FC = () => {
  const { state } = useApp();
  const [chartWindow, setChartWindow] = useState<'week' | 'today'>('week');
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);
  const [directionFilter, setDirectionFilter] = useState<'all' | 'outbound' | 'inbound' | 'transferred'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReferral, setSelectedReferral] = useState<ReferralCase | null>(null);

  const metrics = useMemo(() => {
    const outboundCount = state.referrals.filter((r) => r.direction === 'outbound').length;
    const inboundCount = state.referrals.filter((r) => r.direction === 'inbound').length;
    const transferredCount = state.referrals.filter((r) =>
      [
        'transferred',
        'bed_assigned',
        'closed',
        'closed_internal',
        'awaiting_patient_arrival',
        'pending_receiving_hospital',
      ].includes(r.status)
    ).length;

    const totalBeds = state.beds.length;
    const availableBeds = state.beds.filter((b) => b.status === 'available').length;
    const occupiedBeds = state.beds.filter(
      (b) => b.status === 'occupied' || b.status === 'reserved'
    ).length;
    const maintenanceBeds = state.beds.filter((b) => b.status === 'maintenance').length;
    const occupancyRate = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

    return {
      outboundCount,
      inboundCount,
      transferredCount,
      totalBeds,
      availableBeds,
      occupiedBeds,
      maintenanceBeds,
      occupancyRate,
    };
  }, [state.referrals, state.beds]);

  const wardBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { ward: string; wardCode: string; total: number; occupied: number; available: number; maintenance: number }
    >();

    state.beds.forEach((bed) => {
      const entry = map.get(bed.ward) ?? {
        ward: bed.ward,
        wardCode: bed.wardCode,
        total: 0,
        occupied: 0,
        available: 0,
        maintenance: 0,
      };
      entry.total += 1;
      if (bed.status === 'occupied' || bed.status === 'reserved') entry.occupied += 1;
      else if (bed.status === 'available') entry.available += 1;
      else if (bed.status === 'maintenance') entry.maintenance += 1;
      map.set(bed.ward, entry);
    });

    return Array.from(map.values());
  }, [state.beds]);

  const classificationBreakdown = useMemo(() => {
    const counts: Record<string, number> = {
      life_saving: 0,
      emergency: 0,
      inpatient: 0,
      outpatient: 0,
      service_purchase: 0,
    };
    state.referrals.forEach((r) => {
      const key =
        r.classification in counts
          ? r.classification
          : r.classification === 'urgent'
          ? 'emergency'
          : 'inpatient';
      counts[key] = (counts[key] ?? 0) + 1;
    });
    return Object.entries(counts).map(([key, count]) => ({
      key,
      label: CLASSIFICATION_LABELS[key] ?? key,
      count,
      percent: state.referrals.length ? Math.round((count / state.referrals.length) * 100) : 0,
    }));
  }, [state.referrals]);

  const chartData = useMemo(() => {
    const today = {
      day: 'اليوم (حي)',
      outbound: metrics.outboundCount,
      inbound: metrics.inboundCount,
      transferred: metrics.transferredCount,
    };
    return chartWindow === 'today' ? [today] : WEEKLY_REFERRAL_SERIES;
  }, [chartWindow, metrics]);

  const maxChartVal = useMemo(() => {
    const vals = chartData.flatMap((d) => [d.outbound, d.inbound, d.transferred]);
    return Math.max(20, ...vals);
  }, [chartData]);

  const filteredReferrals = useMemo(() => {
    return state.referrals.filter((r) => {
      if (directionFilter === 'outbound' && r.direction !== 'outbound') return false;
      if (directionFilter === 'inbound' && r.direction !== 'inbound') return false;
      if (
        directionFilter === 'transferred' &&
        ![
          'transferred',
          'bed_assigned',
          'closed_internal',
          'awaiting_patient_arrival',
          'pending_receiving_hospital',
        ].includes(r.status)
      )
        return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const match =
          r.patientName.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          (r.ministerialNumber ?? '').toLowerCase().includes(q) ||
          r.specialty.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [state.referrals, directionFilter, searchQuery]);

  // Donut stroke math for Bed Status
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const occupiedArc = (metrics.occupiedBeds / Math.max(1, metrics.totalBeds)) * circumference;
  const availableArc = (metrics.availableBeds / Math.max(1, metrics.totalBeds)) * circumference;
  const maintenanceArc = (metrics.maintenanceBeds / Math.max(1, metrics.totalBeds)) * circumference;

  return (
    <div className="space-y-6">
      {/* Live KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>الإحالات الصادرة</span>
            <ArrowUpLeft className="w-4 h-4 text-teal-700" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-slate-900 tabular-nums">
              {metrics.outboundCount}
            </span>
            <span className="text-xs text-slate-500">طلب نشط ومسجل</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>الإحالات الواردة</span>
            <ArrowDownRight className="w-4 h-4 text-slate-600" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-slate-900 tabular-nums">
              {metrics.inboundCount}
            </span>
            <span className="text-xs text-slate-500">حالة محولة للمستشفى</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>الحالات المنقولة والمسكّنة</span>
            <Ambulance className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-slate-900 tabular-nums">
              {metrics.transferredCount}
            </span>
            <span className="text-xs text-emerald-700 font-medium">منقولة أو مغلقة</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>الأسرّة المتبقية الشاغرة</span>
            <BedDouble className="w-4 h-4 text-teal-700" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-teal-700 tabular-nums">
              {metrics.availableBeds}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              من أصل {metrics.totalBeds} سرير · إشغال {metrics.occupancyRate}%
            </span>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Referral Trends Chart (7 cols) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                حركة الإحالات الصادرة والواردة والمنقولة
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                متابعة حية للأحجام اليومية ومعدل إتمام النقل الفعلي
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setChartWindow('week')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  chartWindow === 'week'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                آخر 7 أيام
              </button>
              <button
                type="button"
                onClick={() => setChartWindow('today')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  chartWindow === 'today'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                اليوم (مباشر)
              </button>
            </div>
          </div>

          <div className="mt-5 relative">
            {/* Legend */}
            <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600 mb-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-teal-700 inline-block" />
                <span>صادرة</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-600 inline-block" />
                <span>واردة</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                <span>منقولة / منجزة</span>
              </span>
            </div>

            {chartWindow === 'week' && chartData.length === 0 && (
              <p className="mb-2 text-xs text-slate-500">لا تتوفر بيانات أسبوعية تاريخية في قاعدة البيانات بعد.</p>
            )}
            {/* Responsive SVG Bar Chart */}
            <div className="w-full overflow-x-auto">
              <svg
                viewBox="0 0 640 220"
                className="w-full h-56"
                role="img"
                aria-label="رسم بياني للإحالات الصادرة والواردة والمنقولة"
              >
                {/* Horizontal grid lines */}
                {[0, 0.25, 0.5, 0.75, 1].map((step, i) => {
                  const y = 180 - step * 150;
                  const val = Math.round(step * maxChartVal);
                  return (
                    <g key={i}>
                      <line
                        x1="40"
                        y1={y}
                        x2="625"
                        y2={y}
                        stroke="#E2E8F0"
                        strokeDasharray={step === 0 ? undefined : '3 3'}
                      />
                      <text
                        x="30"
                        y={y + 4}
                        textAnchor="end"
                        className="fill-slate-400 text-[10px] font-mono tabular-nums"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {chartData.map((item, idx) => {
                  const slotWidth = 560 / chartData.length;
                  const centerX = 55 + idx * slotWidth + slotWidth / 2;
                  const barWidth = chartData.length === 1 ? 38 : 14;
                  const gap = chartData.length === 1 ? 12 : 4;

                  const hOut = (item.outbound / maxChartVal) * 150;
                  const hIn = (item.inbound / maxChartVal) * 150;
                  const hTrans = (item.transferred / maxChartVal) * 150;

                  const x1 = centerX - barWidth * 1.5 - gap;
                  const x2 = centerX - barWidth * 0.5;
                  const x3 = centerX + barWidth * 0.5 + gap;

                  return (
                    <g
                      key={item.day}
                      onMouseEnter={() => setHoveredDayIndex(idx)}
                      onMouseLeave={() => setHoveredDayIndex(null)}
                      className="cursor-pointer"
                    >
                      {hoveredDayIndex === idx && (
                        <rect
                          x={centerX - slotWidth / 2 + 4}
                          y={16}
                          width={slotWidth - 8}
                          height={166}
                          fill="#F1F5F9"
                          rx="4"
                        />
                      )}
                      <rect
                        x={x1}
                        y={180 - hOut}
                        width={barWidth}
                        height={Math.max(2, hOut)}
                        rx="2"
                        fill="#0F766E"
                      />
                      <rect
                        x={x2}
                        y={180 - hIn}
                        width={barWidth}
                        height={Math.max(2, hIn)}
                        rx="2"
                        fill="#475569"
                      />
                      <rect
                        x={x3}
                        y={180 - hTrans}
                        width={barWidth}
                        height={Math.max(2, hTrans)}
                        rx="2"
                        fill="#059669"
                      />
                      <text
                        x={centerX}
                        y="202"
                        textAnchor="middle"
                        className="fill-slate-600 text-[11px]"
                      >
                        {item.day}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {hoveredDayIndex !== null && chartData[hoveredDayIndex] && (
              <div className="mt-2 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs text-slate-700 tabular-nums">
                <span className="font-semibold text-slate-900">
                  {chartData[hoveredDayIndex].day}:
                </span>
                <span>صادرة: {chartData[hoveredDayIndex].outbound}</span>
                <span aria-hidden="true">·</span>
                <span>واردة: {chartData[hoveredDayIndex].inbound}</span>
                <span aria-hidden="true">·</span>
                <span>منقولة: {chartData[hoveredDayIndex].transferred}</span>
              </div>
            )}
          </div>
        </div>

        {/* Bed Status Donut + Ward Remaining Capacity (5 cols) */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div className="pb-4 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">
              حالة الأسرّة والأسرّة المتبقية
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              توزيع السعة الاستيعابية الحية للأقسام السريرية
            </p>
          </div>

          <div className="py-5 flex flex-col sm:flex-row items-center gap-6">
            <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 140 140" className="w-36 h-36 -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="14"
                />
                {/* Occupied */}
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#B91C1C"
                  strokeWidth="14"
                  strokeDasharray={`${occupiedArc} ${circumference}`}
                  strokeDashoffset="0"
                />
                {/* Available */}
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#0F766E"
                  strokeWidth="14"
                  strokeDasharray={`${availableArc} ${circumference}`}
                  strokeDashoffset={-occupiedArc}
                />
                {/* Maintenance */}
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#D97706"
                  strokeWidth="14"
                  strokeDasharray={`${maintenanceArc} ${circumference}`}
                  strokeDashoffset={-(occupiedArc + availableArc)}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-bold text-slate-900 tabular-nums">
                  {metrics.availableBeds}
                </span>
                <span className="text-[11px] text-slate-500">سرير متبقي</span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-teal-700" />
                  <span>أسرّة متاحة للتسكين</span>
                </span>
                <span className="font-mono font-semibold text-teal-700 tabular-nums">
                  {metrics.availableBeds}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-red-700" />
                  <span>أسرّة مشغولة حالياً</span>
                </span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {metrics.occupiedBeds}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-600" />
                  <span>تحت الصيانة والتعقيم</span>
                </span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {metrics.maintenanceBeds}
                </span>
              </div>
            </div>
          </div>

          {/* Ward capacity bars */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            {wardBreakdown.map((w) => {
              const occPct = Math.round((w.occupied / Math.max(1, w.total)) * 100);
              return (
                <div key={w.ward} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">{w.ward}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      متبقي{' '}
                      <strong
                        className={w.available === 0 ? 'text-red-700' : 'text-teal-700'}
                      >
                        {w.available}
                      </strong>{' '}
                      / {w.total}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
                    <div
                      className="bg-slate-700 h-full transition-all"
                      style={{ width: `${occPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Classification Breakdown Strip */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          توزيع تصنيف الحالات الحالية
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          {classificationBreakdown.map((item) => (
            <div key={item.key} className="border-r border-slate-200 pr-3 first:border-r-0 first:pr-0">
              <div className="text-xs text-slate-500">{item.label}</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-xl font-semibold text-slate-900 tabular-nums">
                  {item.count}
                </span>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  ({item.percent}%)
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Executive Read-Only Oversight Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              سجل المتابعة التنفيذية للإحالات
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              عرض مباشر لمسارات الصادر والوارد والحالات المنقولة (صلاحية الاطلاع الإشرافي)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بالاسم أو الرقم..."
                className="pr-9 pl-3 py-1.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-teal-700 w-52"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'outbound', label: 'الصادرة' },
                  { id: 'inbound', label: 'الواردة' },
                  { id: 'transferred', label: 'المنقولة' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDirectionFilter(tab.id)}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    directionFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 font-medium">رقم الطلب</th>
                <th className="py-3 px-4 font-medium">المريض</th>
                <th className="py-3 px-4 font-medium">المسار</th>
                <th className="py-3 px-4 font-medium">التصنيف</th>
                <th className="py-3 px-4 font-medium">الرقم الوزاري</th>
                <th className="py-3 px-4 font-medium">الحالة</th>
                <th className="py-3 px-4 font-medium">عرض</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReferrals.map((ref) => (
                <tr key={ref.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-4 font-mono tabular-nums text-xs font-medium text-slate-900">
                    {ref.id}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{ref.patientName}</div>
                    <div className="text-xs text-slate-500">
                      {ref.specialty} · {ref.targetHospital}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <DirectionText direction={ref.direction} />
                  </td>
                  <td className="py-3 px-4">
                    <ClassificationText classification={ref.classification} />
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700">
                    {ref.ministerialNumber ?? '—'}
                  </td>
                  <td className="py-3 px-4">
                    <StatusLabel status={ref.status} />
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => setSelectedReferral(ref)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>التفاصيل</span>
                    </button>
                  </td>
                </tr>
              ))}
              {filteredReferrals.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    لا توجد إحالات مطابقة لمعايير التصفية الحالية.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ReferralDetailDrawer
        referral={selectedReferral}
        onClose={() => setSelectedReferral(null)}
      />
    </div>
  );
};
