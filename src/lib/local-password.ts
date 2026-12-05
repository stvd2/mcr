import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt);
export async function hashPassword(password: string) {
  if (password.length < 12 || password.length > 128) throw new Error('Password must contain 12–128 characters');
  const salt = randomBytes(16).toString('hex');
  const hash = await derive(password,salt,64) as Buffer;
  return salt + ':' + hash.toString('hex');
}
export async function verifyPassword(password: string, stored: string) {
  if (password.length > 128 || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored)) return false;
  const [salt,hash] = stored.split(':');
  const actual = await derive(password,salt,64) as Buffer;
  return timingSafeEqual(actual,Buffer.from(hash,'hex'));
}
