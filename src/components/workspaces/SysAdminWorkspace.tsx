import React, { useMemo, useState } from 'react';
import {
  Users,
  Shield,
  Settings,
  UserPlus,
  CheckCircle2,
  RotateCcw,
  History,
  UserCheck,
  XCircle,
  Check,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PERMISSION_DEFINITIONS } from '../../data/mockData';
import { RoleId } from '../../types/rbac';

type AdminTab = 'registrations' | 'accounts' | 'permissions' | 'technical';

const ROLE_ORDER: RoleId[] = [
  'medical_director',
  'coordinator',
  'physician',
  'bed_manager',
  'ambulance_manager',
  'insurance',
  'sys_admin',
];

export const SysAdminWorkspace: React.FC = () => {
  const {
    state,
    canSwitchRoles,
    toggleRolePermission,
    addUserAccount,
    toggleUserActive,
    updateUserRole,
    approveOrRejectRegistration,
    updateSettings,
    switchUser,
    resetDemoData,
  } = useApp();

  const pendingRegistrations = useMemo(
    () => state.users.filter((u) => u.approvalStatus === 'pending'),
    [state.users]
  );

  const approvedUsers = useMemo(
    () => state.users.filter((u) => u.approvalStatus !== 'pending'),
    [state.users]
  );

  const [activeTab, setActiveTab] = useState<AdminTab>(() =>
    pendingRegistrations.length > 0 ? 'registrations' : 'accounts'
  );
  const [showAddUser, setShowAddUser] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Per-registration role & department draft overrides
  const [regRoles, setRegRoles] = useState<Record<string, RoleId>>({});
  const [regDepartments, setRegDepartments] = useState<Record<string, string>>({});

  // Add user form
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [newRoleId, setNewRoleId] = useState<RoleId>('physician');

  // Technical settings local draft
  const [settingsDraft, setSettingsDraft] = useState(state.settings);

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !username.trim()) return;
    addUserAccount({
      fullName: fullName.trim(),
      username: username.trim(),
      email: email.trim() || `${username.trim()}@hospital.med.sa`,
      department: department.trim() || 'القسم الطبي',
      roleId: newRoleId,
      active: true,
    });
    setNotice(
      `تم إنشاء حساب المستخدم ${fullName.trim()} وتعيين دور ${state.roles[newRoleId].nameAr}.`
    );
    setFullName('');
    setUsername('');
    setEmail('');
    setDepartment('');
    setShowAddUser(false);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(settingsDraft);
    setNotice('تم حفظ الإعدادات التقنية للنظام وتحديث قواعد التكامل في قاعدة البيانات.');
  };

  const handleRegistrationDecision = async (
    userId: string,
    userName: string,
    decision: 'approved' | 'rejected',
    fallbackRole: RoleId,
    fallbackDept: string
  ) => {
    const chosenRole = regRoles[userId] ?? fallbackRole;
    const chosenDept = regDepartments[userId] ?? fallbackDept;
    await approveOrRejectRegistration(userId, decision, chosenRole, chosenDept);
    setNotice(
      decision === 'approved'
        ? `تم اعتماد طلب ${userName} وتعيين دور (${state.roles[chosenRole].nameAr}) وتفعيل دخوله للنظام.`
        : `تم رفض طلب التسجيل الخاص بـ ${userName}.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('registrations')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'registrations'
                ? 'bg-teal-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>طلبات التسجيل الجديدة ({pendingRegistrations.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('accounts')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'accounts'
                ? 'bg-teal-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>إدارة الحسابات ({approvedUsers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('permissions')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'permissions'
                ? 'bg-teal-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>مصفوفة الصلاحيات للأدوار الستة</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('technical')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'technical'
                ? 'bg-teal-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>الإعدادات التقنية وسجل التدقيق</span>
          </button>
        </div>

        {activeTab === 'accounts' && (
          <button
            type="button"
            onClick={() => setShowAddUser((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>{showAddUser ? 'إغلاق النموذج' : 'إضافة حساب جديد'}</span>
          </button>
        )}
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-4 bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-md text-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-medium text-emerald-800 hover:underline"
          >
            إخفاء
          </button>
        </div>
      )}

      {/* Tab 0: Registration Approval Queue */}
      {activeTab === 'registrations' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              شاشة اعتماد طلبات التسجيل الجديدة وتعيين الأدوار
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              يخضع كل مستخدم جديد لمراجعة مدير النظام لاعتماد الحساب وتحديد دوره الوظيفي
              أو رفض الطلب.
            </p>
          </div>

          {pendingRegistrations.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              لا توجد طلبات تسجيل جديدة بانتظار الاعتماد حالياً.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingRegistrations.map((reqUser) => {
                const defaultRequested = reqUser.requestedRole ?? reqUser.roleId;
                const selectedRole = regRoles[reqUser.id] ?? defaultRequested;
                const selectedDept = regDepartments[reqUser.id] ?? reqUser.department;

                return (
                  <div
                    key={reqUser.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-slate-900">
                        {reqUser.fullName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono">
                        {reqUser.email} · {reqUser.username}
                      </div>
                      <div className="text-xs text-amber-800">
                        الدور المطلوب: {state.roles[defaultRequested]?.nameAr} · القسم:{' '}
                        {reqUser.department}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        value={selectedDept}
                        onChange={(e) =>
                          setRegDepartments((prev) => ({
                            ...prev,
                            [reqUser.id]: e.target.value,
                          }))
                        }
                        placeholder="القسم"
                        className="text-xs border border-slate-200 rounded-md px-3 py-2 w-44 focus:outline-none focus:border-teal-700"
                      />

                      <select
                        value={selectedRole}
                        onChange={(e) =>
                          setRegRoles((prev) => ({
                            ...prev,
                            [reqUser.id]: e.target.value as RoleId,
                          }))
                        }
                        className="text-xs border border-slate-200 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-teal-700"
                      >
                        {ROLE_ORDER.map((rid) => (
                          <option key={rid} value={rid}>
                            {state.roles[rid].nameAr}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          handleRegistrationDecision(
                            reqUser.id,
                            reqUser.fullName,
                            'approved',
                            defaultRequested,
                            reqUser.department
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>اعتماد وتعيين الدور</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleRegistrationDecision(
                            reqUser.id,
                            reqUser.fullName,
                            'rejected',
                            defaultRequested,
                            reqUser.department
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-md"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>رفض الطلب</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 1: Accounts Management */}
      {activeTab === 'accounts' && (
        <div className="space-y-5">
          {showAddUser && (
            <form
              onSubmit={handleCreateUser}
              className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
            >
              <h3 className="text-sm font-semibold text-slate-900">
                إنشاء حساب مستخدم جديد وربطه بالدور الوظيفي
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="الاسم الكامل *"
                  className="text-sm border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="اسم المستخدم *"
                  className="text-sm font-mono border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="البريد الإلكتروني"
                  className="text-sm font-mono border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                />
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="القسم / الإدارة"
                  className="text-sm border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                />
                <select
                  value={newRoleId}
                  onChange={(e) => setNewRoleId(e.target.value as RoleId)}
                  className="text-sm border border-slate-200 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-teal-700"
                >
                  {ROLE_ORDER.map((rid) => (
                    <option key={rid} value={rid}>
                      {state.roles[rid].nameAr}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddUser(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
                >
                  حفظ وتفعيل الحساب
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-4 font-medium">المستخدم</th>
                    <th className="py-3 px-4 font-medium">معرف الدخول</th>
                    <th className="py-3 px-4 font-medium">القسم</th>
                    <th className="py-3 px-4 font-medium">الدور الوظيفي</th>
                    <th className="py-3 px-4 font-medium">الحالة</th>
                    <th className="py-3 px-4 font-medium">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {approvedUsers.map((user) => (
                    <tr key={user.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{user.fullName}</div>
                        <div className="text-xs font-mono text-slate-500">{user.email}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">
                        {user.username}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {user.department}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={user.roleId}
                          onChange={(e) =>
                            updateUserRole(user.id, e.target.value as RoleId)
                          }
                          className="text-xs border border-slate-200 rounded px-2 py-1 bg-white focus:outline-none focus:border-teal-700"
                        >
                          {ROLE_ORDER.map((rid) => (
                            <option key={rid} value={rid}>
                              {state.roles[rid].nameAr}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        <span
                          className={
                            user.approvalStatus === 'rejected'
                              ? 'text-red-700'
                              : user.active
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }
                        >
                          {user.approvalStatus === 'rejected'
                            ? 'مرفوض'
                            : user.active
                            ? 'نشط ومعتمد'
                            : 'موقوف'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={() => toggleUserActive(user.id)}
                            className="text-slate-700 hover:text-slate-900 underline whitespace-nowrap"
                          >
                            {user.active ? 'تعطيل' : 'تفعيل'}
                          </button>
                          {canSwitchRoles && user.active && (
                            <button
                              type="button"
                              onClick={() => switchUser(user.id)}
                              className="text-teal-700 hover:text-teal-900 font-medium whitespace-nowrap"
                            >
                              معاينة الحساب
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: RBAC Permissions Matrix */}
      {activeTab === 'permissions' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              مصفوفة الصلاحيات التفصيلية للأدوار الستة (RBAC)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              أي تعديل في هذه المصفوفة يُحفظ مباشرة في قاعدة البيانات وينعكس على واجهات
              المستخدمين
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold min-w-[260px]">
                    الصلاحية الوظيفية
                  </th>
                  {ROLE_ORDER.map((rid) => (
                    <th
                      key={rid}
                      className="py-3 px-3 font-semibold text-center whitespace-nowrap"
                    >
                      {state.roles[rid].nameAr}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {PERMISSION_DEFINITIONS.map((perm) => (
                  <tr key={perm.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 text-sm">
                        {perm.labelAr}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {perm.categoryAr} · {perm.descriptionAr}
                      </div>
                    </td>
                    {ROLE_ORDER.map((rid) => {
                      const checked = state.roles[rid].permissions.includes(perm.id);
                      const lockedAdmin =
                        rid === 'sys_admin' && perm.id === 'manage_system_admin';
                      return (
                        <td key={rid} className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={lockedAdmin}
                            onChange={() => toggleRolePermission(rid, perm.id)}
                            aria-label={`${perm.labelAr} - ${state.roles[rid].nameAr}`}
                            className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700 cursor-pointer disabled:opacity-60"
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Technical Settings & Audit Logs */}
      {activeTab === 'technical' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveSettings}
            className="xl:col-span-6 bg-white border border-slate-200 rounded-lg p-6 space-y-4"
          >
            <div className="pb-3 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">
                الإعدادات التقنية والربط (HIS & البوابة الوزارية)
              </h3>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                اسم المنشأة الصحية المعتمد
              </label>
              <input
                type="text"
                value={settingsDraft.hospitalName}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, hospitalName: e.target.value })
                }
                className="w-full text-sm border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                نقطة تكامل نظام المستشفى (HIS FHIR Endpoint)
              </label>
              <input
                type="url"
                dir="ltr"
                disabled
                value={settingsDraft.hisEndpointUrl}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, hisEndpointUrl: e.target.value })
                }
                className="w-full text-sm font-mono border border-slate-200 rounded-md px-3 py-2 text-left focus:outline-none focus:border-teal-700"
              />
              <p className="mt-1 text-xs text-amber-800">لا يوجد موصل HIS فعلي في التطبيق بعد؛ لن تُستخدم نقطة الاتصال هذه ولا تُسحب بيانات منها.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  بادئة الرقم الوزاري
                </label>
                <input
                  type="text"
                  value={settingsDraft.ministerialPrefix}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      ministerialPrefix: e.target.value,
                    })
                  }
                  className="w-full text-sm font-mono border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  مهلة منقذ حياة (دقيقة)
                </label>
                <input
                  type="number"
                  value={settingsDraft.lifeSavingSlaMinutes}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      lifeSavingSlaMinutes: Number(e.target.value) || 15,
                    })
                  }
                  className="w-full text-sm tabular-nums border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  مهلة حجز السرير (دقيقة)
                </label>
                <input
                  type="number"
                  value={settingsDraft.bedHoldMinutes}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      bedHoldMinutes: Number(e.target.value) || 60,
                    })
                  }
                  className="w-full text-sm tabular-nums border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  disabled
                  checked={settingsDraft.hisAutoSync}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, hisAutoSync: e.target.checked })
                  }
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                />
                <span>السحب الآلي من HIS (غير متاح حتى تنفيذ موصل حقيقي)</span>
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsDraft.strictInsuranceLock}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      strictInsuranceLock: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                />
                <span>حصر صلاحية دور التأمين في DRG وأكواد التأمين وICD فقط</span>
              </label>
            </div>

            {(state.departments.length > 0 || state.hospitals.length > 0) && (
              <div className="pt-2 text-xs text-slate-500 flex items-center gap-4">
                <span>الأقسام المعرّفة: {state.departments.length}</span>
                <span>·</span>
                <span>المستشفيات المرتبطة: {state.hospitals.length}</span>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  resetDemoData();
                  setNotice('تمت مزامنة البيانات مباشرة مع قاعدة البيانات.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تحديث البيانات من القاعدة</span>
              </button>

              <button
                type="submit"
                className="px-5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
              >
                حفظ الإعدادات التقنية
              </button>
            </div>
          </form>

          {/* Audit Log */}
          <div className="xl:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
              <History className="w-4 h-4 text-teal-700" />
              <h3 className="text-sm font-semibold text-slate-900">
                سجل التدقيق الأمني والعمليات ({state.auditLogs.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
              {state.auditLogs.map((log) => (
                <div key={log.id} className="p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="font-medium text-slate-900">
                      {log.userName} · {state.roles[log.roleId]?.nameAr}
                    </span>
                    <span className="font-mono tabular-nums">{log.timestamp}</span>
                  </div>
                  <div className="text-slate-700">{log.action}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
