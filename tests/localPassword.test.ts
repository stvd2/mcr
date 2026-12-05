import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/lib/local-password.ts';
test('local password hashes use unique salts and verify only matching passwords',async()=>{
 const password='Synthetic-test-password-2026!';
 const a=await hashPassword(password), b=await hashPassword(password);
 assert.notEqual(a,b);
 assert.equal(await verifyPassword(password,a),true);
 assert.equal(await verifyPassword('incorrect-password',a),false);
 assert.equal(await verifyPassword(password,'bad-hash'),false);
 await assert.rejects(hashPassword('short'));
});
