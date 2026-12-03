import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  GitCompareArrows,
  Stethoscope,
  BedDouble,
  ShieldCheck,
  SlidersHorizontal,
  Menu,
  X,
  UserCheck,
  Bell,
  LogOut,
  CheckCheck,
  Ambulance,
} from 'lucide-react';
import { isReferralAcceptedForAmbulance, useApp } from '../context/AppContext';
import { ReferralCase, RoleId } from '../types/rbac';
import { ReferralDetailDrawer } from './shared/ReferralDetailDrawer';
import { PERMISSION_DEFINITIONS } from '../data/mockData';

export type WorkspaceRoute =
  | 'director_dashboard'
  | 'coordinator_hub'
  | 'physician_desk'
  | 'bed_management'
  | 'ambulance_transport'
  | 'drg_coding'
  | 'insurance_coding'
  | 'system_admin';

interface LayoutProps {
  currentRoute: WorkspaceRoute;
  onNavigate: (route: WorkspaceRoute) => void;
  children: React.ReactNode;
}

const ROLE_ORDER: RoleId[] = [
  'medical_director',
  'coordinator',
  'physician',
  'bed_manager',
  'ambulance_manager',
  'insurance',
  'sys_admin',
];

export const Layout: React.FC<LayoutProps> = ({
  currentRoute,
  onNavigate,
  children,
}) => {
  const {
    state,
    activeUser,
    activeRole,
    canSwitchRoles,
    hasPermission,
    switchRoleDemo,
    markNotificationsRead,
    signOutUser,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifReferral, setNotifReferral] = useState<ReferralCase | null>(null);

  const navItems = useMemo(() => {
    const items: {
      id: WorkspaceRoute;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      visible: boolean;
    }[] = [
      {
        id: 'director_dashboard',
        label: 'لوحة المدير الطبي',
        icon: Activity,
        visible: hasPermission('view_executive_dashboard'),
      },
      {
        id: 'coordinator_hub',
        label: 'مكتب تنسيق الإحالات',
        icon: GitCompareArrows,
        visible:
          hasPermission('classify_referrals') ||
          hasPermission('pull_his_data') ||
          hasPermission('issue_ministerial_number') ||
          hasPermission('close_referral'),
      },
      {
        id: 'physician_desk',
        label: 'المكتب السريري للطبيب',
        icon: Stethoscope,
        visible:
          hasPermission('create_outbound_referral') ||
          hasPermission('manage_service_purchase') ||
          hasPermission('respond_inbound_medical'),
      },
      {
        id: 'bed_management',
        label: 'إدارة الأسرّة والتسكين',
        icon: BedDouble,
        visible:
          hasPermission('check_and_assign_bed') || hasPermission('route_to_insurance'),
      },
      {
        id: 'ambulance_transport',
        label: 'النقل الإسعافي',
        icon: Ambulance,
        visible:
          hasPermission('view_ambulance_transport') ||
          hasPermission('view_outbound_referrals') ||
          hasPermission('view_inbound_referrals') ||
          hasPermission('close_referral'),
      },
      {
        id: 'drg_coding',
        label: 'ترميز DRG',
        icon: ShieldCheck,
        visible: hasPermission('edit_insurance_coding'),
      },
      {
        id: 'insurance_coding',
        label: 'الترميز الطبي والتأمين',
        icon: ShieldCheck,
        visible: hasPermission('edit_insurance_coding'),
      },
      {
        id: 'system_admin',
        label: 'إدارة النظام والصلاحيات',
        icon: SlidersHorizontal,
        visible: hasPermission('manage_system_admin'),
      },
    ];
    return items.filter((item) => item.visible);
  }, [hasPermission]);

  const roleNotifications = useMemo(
    () => state.notifications.filter((n) => n.targetRole === activeRole.id),
    [state.notifications, activeRole.id]
  );

  const unreadCount = useMemo(
    () => roleNotifications.filter((n) => !n.isRead).length,
    [roleNotifications]
  );

  const pendingRegistrationsCount = useMemo(
    () => state.users.filter((u) => u.approvalStatus === 'pending').length,
    [state.users]
  );

  const ambulanceReadyCount = useMemo(() => {
    const existingSet = new Set(state.ambulanceTransfers.map((t) => t.referralRefCode));
    return state.referrals.filter(
      (r) => isReferralAcceptedForAmbulance(r) && !existingSet.has(r.id)
    ).length;
  }, [state.referrals, state.ambulanceTransfers]);

  // Ensure currentRoute stays authorized whenever role or permissions change
  useEffect(() => {
    const isCurrentAllowed = navItems.some((item) => item.id === currentRoute);
    if (!isCurrentAllowed) {
      const preferred = activeRole.defaultRoute as WorkspaceRoute;
      if (navItems.some((item) => item.id === preferred)) {
        onNavigate(preferred);
      } else if (navItems[0]) {
        onNavigate(navItems[0].id);
      }
    }
  }, [navItems, currentRoute, activeRole.defaultRoute, onNavigate]);

  const currentNavLabel =
    navItems.find((n) => n.id === currentRoute)?.label ?? 'بوابة الإحالات';

  const handleSelectRole = (rid: RoleId) => {
    if (!canSwitchRoles) return;
    switchRoleDemo(rid);
    const targetRoute = state.roles[rid].defaultRoute as WorkspaceRoute;
    onNavigate(targetRoute);
    setMobileMenuOpen(false);
  };

  const handleOpenNotificationRef = (refCode: string) => {
    if (activeRole.id === 'ambulance_manager') return;
    const found = state.referrals.find((r) => r.id === refCode);
    if (found) {
      setNotifReferral(found);
      setNotifOpen(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-66 lg:shrink-0 flex-col bg-white border-l border-slate-200 print:hidden">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            بوابة الإحالات الطبية
          </span>
        </div>

        {/* Active Role Profile */}
        <div className="p-4 border-b border-slate-200 space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500">الدور الوظيفي النشط</div>
          <div className="text-sm font-semibold text-slate-900">{activeRole.nameAr}</div>
          <div className="text-xs text-slate-600 truncate">{activeUser.fullName}</div>
          <div className="text-[11px] text-slate-500">{activeUser.department}</div>
        </div>

        {/* Authorized Navigation */}
        <nav className="flex-1 p-3 space-y-1" aria-label="التنقل الرئيسي">
          <div className="px-2 py-1.5 text-[11px] font-medium text-slate-400">
            الواجهات المصرح بها ({navItems.length})
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-md transition-colors text-right whitespace-nowrap ${
                  active
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'system_admin' && pendingRegistrationsCount > 0 && (
                  <span
                    className={`font-mono tabular-nums text-[11px] font-semibold ${
                      active ? 'text-teal-100' : 'text-amber-700'
                    }`}
                  >
                    {pendingRegistrationsCount}
                  </span>
                )}
                {item.id === 'ambulance_transport' && ambulanceReadyCount > 0 && (
                  <span
                    className={`font-mono tabular-nums text-[11px] font-semibold ${
                      active ? 'text-teal-100' : 'text-teal-700'
                    }`}
                  >
                    {ambulanceReadyCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Role Switcher — available ONLY for System Admin */}
        {canSwitchRoles && (
          <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <UserCheck className="w-3.5 h-3.5 text-teal-700" />
              <span>معاينة الأدوار الستة</span>
            </div>
            <div className="grid grid-cols-1 gap-1">
              {ROLE_ORDER.map((rid, index) => {
                const role = state.roles[rid];
                const isActive = activeRole.id === rid;
                return (
                  <button
                    key={rid}
                    type="button"
                    onClick={() => handleSelectRole(rid)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded transition-colors text-right ${
                      isActive
                        ? 'bg-white border border-teal-700 text-teal-800 font-semibold'
                        : 'text-slate-600 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    <span>
                      <span className="font-mono tabular-nums text-slate-400 ml-1.5">
                        {index + 1}.
                      </span>
                      {role.nameAr}
                    </span>
                    <span className="font-mono tabular-nums text-[10px] text-slate-400">
                      {role.permissions.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Sign Out */}
        <div className="p-3 border-t border-slate-200">
          <button
            type="button"
            onClick={signOutUser}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-slate-900/40 print:hidden">
          <div className="w-72 bg-white h-full border-l border-slate-200 flex flex-col">
            <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-900">بوابة الإحالات الطبية</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-900"
                aria-label="إغلاق القائمة"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 space-y-1 flex-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = currentRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-sm font-medium rounded-md ${
                      active ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'ambulance_transport' && ambulanceReadyCount > 0 && (
                      <span
                        className={`font-mono tabular-nums text-[11px] font-semibold ${
                          active ? 'text-teal-100' : 'text-teal-700'
                        }`}
                      >
                        {ambulanceReadyCount}
                      </span>
                    )}
                  </button>
                );
              })}

              {canSwitchRoles && (
                <div className="pt-4 mt-4 border-t border-slate-200 space-y-1">
                  <div className="px-2 text-xs font-semibold text-slate-500">
                    معاينة الأدوار الستة
                  </div>
                  {ROLE_ORDER.map((rid) => (
                    <button
                      key={rid}
                      type="button"
                      onClick={() => handleSelectRole(rid)}
                      className={`w-full text-right px-3 py-2 text-xs rounded ${
                        activeRole.id === rid
                          ? 'bg-teal-50 text-teal-800 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {state.roles[rid].nameAr}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="p-3 border-t border-slate-200">
              <button
                type="button"
                onClick={signOutUser}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-md border border-slate-200"
              aria-label="فتح القائمة"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
                <span>{state.settings.hospitalName}</span>
                <span aria-hidden="true">/</span>
                <span className="text-slate-800 font-medium">{activeRole.nameAr}</span>
              </div>
              <h1 className="text-base font-semibold text-slate-900 truncate">
                {currentNavLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Instant In-App Notifications Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative inline-flex items-center gap-2 px-3 py-2 text-xs font-medium border border-slate-200 rounded-md bg-white hover:bg-slate-50 text-slate-800 whitespace-nowrap"
                aria-label="الإشعارات الفورية"
              >
                <Bell className="w-4 h-4 text-teal-700" />
                <span className="hidden sm:inline">الإشعارات</span>
                {unreadCount > 0 && (
                  <span className="font-mono tabular-nums text-xs font-bold text-amber-700">
                    ({unreadCount})
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute left-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-lg z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
                    <span className="text-xs font-semibold text-slate-900">
                      إشعارات {activeRole.nameAr} ({roleNotifications.length})
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markNotificationsRead(activeRole.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>تحديد الكل كمقروء</span>
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {roleNotifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        لا توجد إشعارات واردة لهذا الدور حالياً.
                      </div>
                    ) : (
                      roleNotifications.map((notif) => (
                        <div
                          key={notif.id}
                          className={`p-3.5 text-xs space-y-1 ${
                            notif.isRead ? 'bg-white' : 'bg-teal-50/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">
                              {notif.title}
                            </span>
                            <span className="font-mono tabular-nums text-[11px] text-slate-400">
                              {notif.createdAtText}
                            </span>
                          </div>
                          <p className="text-slate-600 leading-relaxed">{notif.message}</p>
                          <div className="pt-1 flex items-center justify-between">
                            <span className="font-mono text-[11px] text-slate-500">
                              {notif.referralRefCode}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenNotificationRef(notif.referralRefCode)}
                              className="text-[11px] font-medium text-teal-700 hover:underline"
                            >
                              فتح المعاملة
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {canSwitchRoles ? (
              <>
                <label htmlFor="quick-role-select" className="sr-only">
                  تغيير الدور الوظيفي
                </label>
                <select
                  id="quick-role-select"
                  value={activeRole.id}
                  onChange={(e) => handleSelectRole(e.target.value as RoleId)}
                  className="text-xs font-medium border border-slate-200 rounded-md px-3 py-2 bg-slate-50 text-slate-800 focus:outline-none focus:border-teal-700 whitespace-nowrap"
                >
                  {ROLE_ORDER.map((rid) => (
                    <option key={rid} value={rid}>
                      معاينة: {state.roles[rid].nameAr}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <div className="hidden sm:block text-xs text-slate-600 border border-slate-200 rounded-md px-3 py-2 bg-slate-50 whitespace-nowrap">
                {activeUser.fullName}
              </div>
            )}
          </div>
        </header>

        {/* Role Scope Summary Bar */}
        <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 print:hidden">
          <div>
            <span className="font-semibold text-slate-900">صلاحيات الدور الحالي: </span>
            <span>{activeRole.shortDescAr}</span>
          </div>
          <div className="font-mono tabular-nums text-slate-500 whitespace-nowrap">
            الصلاحيات المفعّلة: {activeRole.permissions.length} / {PERMISSION_DEFINITIONS.length}
          </div>
        </div>

        {/* Workspace Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto print:p-0">
          {children}
        </main>
      </div>

      <ReferralDetailDrawer
        referral={notifReferral}
        onClose={() => setNotifReferral(null)}
      />
    </div>
  );
};
