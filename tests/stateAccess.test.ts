import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { filterBootstrapState } from '../src/utils/stateAccess.ts';
import type { ReferralCase, RoleId } from '../src/types/rbac.ts';

type ReferralOverrides = Partial<ReferralCase>;

function referral(overrides: ReferralOverrides = {}): ReferralCase {
  return {
    id: 'ref-1',
    direction: 'inbound',
    patientEligibility: 'eligible',
    patientName: 'مريض تجريبي',
    nationalId: '1000000000',
    mrn: 'MRN-1',
    age: 40,
    gender: 'ذكر',
    specialty: 'العناية المركزة',
    diagnosis: 'حالة اختبار',
    clinicalSummary: 'ملخص',
    vitals: 'مستقرة',
    sourceHospital: 'مستشفى المصدر',
    targetHospital: 'مستشفى الوجهة',
    classification: 'inpatient',
    status: 'pending_medical_review',
    hisPulled: false,
    requiredBedType: 'سرير عناية',
    createdBy: 'منسق الإحالات',
    createdAt: '2026-12-01 10:00',
    updatedAt: '2026-12-01 10:00',
    timeline: [],
    ...overrides,
  };
}

function actor(role: RoleId, overrides: Partial<{ uid: string; fullName: string; department: string }> = {}) {
  return {
    role,
    uid: `uid-${role}`,
    fullName: `مستخدم ${role}`,
    department: 'العناية المركزة',
    ...overrides,
  };
}

function state(referrals: ReferralCase[]) {
  return {
    users: [{ uid: 'uid-physician', fullName: 'مستخدم physician' }],
    referrals,
    settings: {
      hospitalName: 'مستشفى الاختبار',
      hisEndpointUrl: 'https://his.example.test',
      hisAutoSync: true,
      ministerialPrefix: 'W',
      lifeSavingSlaMinutes: 30,
      emergencySlaMinutes: 60,
      bedHoldMinutes: 120,
      strictInsuranceLock: true,
    },
    auditLogs: [{ id: 'audit-1' }],
    notifications: [
      { id: 'n-1', targetRole: 'physician', message: 'للطبيب', createdAt: '2026-12-01', read: false },
      { id: 'n-2', targetRole: 'coordinator', message: 'للمنسق', createdAt: '2026-12-01', read: false },
    ],
  };
}

test('مدير النظام يرى الحالة كاملة دون تصفية', () => {
  const source = state([referral({ status: 'closed' })]);
  assert.deepEqual(filterBootstrapState(source, actor('sys_admin')), source);
});

test('إدارة الأسرّة ترى مسار الأسرّة فقط ولا تحصل على الإعدادات الحساسة', () => {
  const source = state([
    referral({ id: 'bed', status: 'awaiting_bed_check' }),
    referral({ id: 'clinical', status: 'pending_medical_review' }),
  ]);
  const result = filterBootstrapState(source, actor('bed_manager'));
  assert.deepEqual(result.referrals.map((item) => item.id), ['bed']);
  assert.equal(result.auditLogs.length, 0);
  assert.equal(result.settings.hisEndpointUrl, '');
  assert.equal(result.settings.strictInsuranceLock, false);
});

test('الطبيب يرى إحالة الملكية أو الإحالة غير المعيّنة المطابقة لقسمه فقط', () => {
  const source = state([
    referral({ id: 'owned', createdBy: 'د. أحمد' }),
    referral({ id: 'assigned', assignedPhysicianId: 'uid-physician' }),
    referral({ id: 'unassigned', assignedPhysicianId: undefined }),
    referral({ id: 'other', assignedPhysicianId: 'uid-other', specialty: 'الأطفال' }),
  ]);
  const result = filterBootstrapState(
    source,
    actor('physician', { fullName: 'د. أحمد' }),
  );
  assert.deepEqual(result.referrals.map((item) => item.id), ['owned', 'assigned', 'unassigned']);
});

test('المستخدم غير الإداري لا يرى إلا إشعارات دوره', () => {
  const result = filterBootstrapState(state([]), actor('physician'));
  assert.deepEqual(result.notifications.map((notification) => notification.id), ['n-1']);
});
