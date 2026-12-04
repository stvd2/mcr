import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { DEFAULT_ROLES } from '../src/data/mockData.ts';
import { pathForRoute, ROLE_ROUTE_PATHS, routeFromPath, routeIsAllowed } from '../src/utils/roleRoutes.ts';

test('مسارات الإدارات الرئيسية تتطابق مع الروابط المباشرة', () => {
  for (const path of Object.values(ROLE_ROUTE_PATHS)) {
    const route = routeFromPath(path);
    assert.ok(route, path);
    assert.equal(pathForRoute(route), path);
  }
  assert.equal(routeFromPath('/unknown'), null);
});

test('لكل دور افتراضي صلاحية فتح صفحته', () => {
  for (const role of Object.values(DEFAULT_ROLES)) {
    const path = Object.values(ROLE_ROUTE_PATHS).find((path) => routeFromPath(path) === role.defaultRoute);
    assert.ok(path, role.id);
    const route = routeFromPath(path);
    assert.ok(route, role.id);
    assert.ok(routeIsAllowed(route, (permission) => role.permissions.includes(permission)), role.id);
  }
});

test('صفحات الترميز والإدارة تتحقق من صلاحيات المستخدم', () => {
  for (const path of ['/drg', '/insurance']) {
    const route = routeFromPath(path);
    assert.ok(route, path);
    assert.ok(routeIsAllowed(route, (permission) => permission === 'edit_insurance_coding'));
    assert.ok(!routeIsAllowed(route, (permission) => permission === 'respond_inbound_medical'));
  }
  const admin = routeFromPath('/system-admin');
  assert.ok(admin);
  assert.ok(!routeIsAllowed(admin, (permission) => permission === 'edit_insurance_coding'));
});
