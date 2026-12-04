import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DEFAULT_ROLES } from '../src/data/mockData.ts';
import type { RoleId } from '../src/types/rbac.ts';

const roles: RoleId[] = [
  'medical_director',
  'coordinator',
  'physician',
  'bed_manager',
  'insurance',
  'ambulance_manager',
  'sys_admin',
];

test('صلاحية إدارة النظام مقصورة على مدير النظام في الأدوار الافتراضية', () => {
  assert.deepEqual(Object.keys(DEFAULT_ROLES).sort(), [...roles].sort());
  for (const role of roles) {
    assert.equal(
      DEFAULT_ROLES[role].permissions.includes('manage_system_admin'),
      role === 'sys_admin',
      role,
    );
  }
});

test('إدارة الأسرّة لا تملك صلاحية تحديث النقل الإسعافي', () => {
  assert.ok(DEFAULT_ROLES.ambulance_manager.permissions.includes('manage_ambulance_transfers'));
  assert.ok(!DEFAULT_ROLES.bed_manager.permissions.includes('manage_ambulance_transfers'));
});

test('المسارات المحمية تسجّل حارسي المصادقة والاعتماد قبل المعالج', async () => {
  const server = await readFile(new URL('../server.ts', import.meta.url), 'utf8');
  const routes = [
    ['get', '/api/state'],
    ['post', '/api/referrals/outbound'],
    ['post', '/api/referrals/inbound'],
    ['post', '/api/referrals/:refCode/medical-response'],
    ['post', '/api/referrals/:refCode/reserve-bed'],
    ['post', '/api/referrals/:refCode/insurance-coding'],
    ['post', '/api/referrals/:refCode/issue-ministerial'],
    ['post', '/api/referrals/:refCode/service-purchase'],
    ['post', '/api/ambulance-transfers'],
    ['get', '/api/referrals/:refCode/communications'],
    ['post', '/api/referrals/:refCode/messages'],
    ['post', '/api/referrals/:refCode/attachments'],
    ['get', '/api/attachments/:id/download'],
    ['post', '/api/admin/permissions'],
  ];
  for (const [method, path] of routes) {
    const declaration = new RegExp(
      String.raw`app\.${method}\(\s*'${path}',\s*requireAuth,\s*requireApproved,\s*async\b`,
    );
    assert.match(server, declaration, `${method.toUpperCase()} ${path}`);
  }
});
