import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { HttpError, isLocal } from './http.js';

const COOKIE = 'musef_access';
const WEEK = 7 * 24 * 60 * 60;

const sign = (expires: string) =>
  createHmac('sha256', process.env.ACCESS_CODE ?? '').update(`access:${expires}`).digest('hex');

function sameText(a: string, b: string): boolean {
  const hash = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(hash(a), hash(b));
}

/** Locally the code is optional. Online a missing code closes the site instead of opening it. */
function codeRequired(): boolean {
  if (process.env.ACCESS_CODE) return true;
  if (!isLocal()) throw new HttpError(503, 'not_configured');
  return false;
}

export function hasAccess(req: Request): boolean {
  if (!codeRequired()) return true;
  const value = req.headers.get('cookie')?.match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`))?.[1];
  const [expires, signature] = value?.split('.') ?? [];
  if (!expires || !signature || !(Number(expires) > Date.now())) return false;
  return sameText(signature, sign(expires));
}

export function checkCode(code: string): boolean {
  return !codeRequired() || sameText(code.trim(), process.env.ACCESS_CODE!.trim());
}

export function accessCookie(clear = false): string {
  const expires = String(Date.now() + WEEK * 1000);
  const value = clear ? '' : `${expires}.${sign(expires)}`;
  const secure = isLocal() ? '' : '; Secure';
  return `${COOKIE}=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : WEEK}${secure}`;
}
