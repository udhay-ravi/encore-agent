/*
  Shared helpers for the Netlify functions: settings, the sealed session cookie, and calls to Instagram.

  The session is a cookie sealed with AES-256-GCM using SESSION_SECRET. It holds the Instagram
  user id, username and long-lived access token. The browser cannot read or change it, and there
  is no database to run.
*/
import crypto from 'node:crypto';

export const GRAPH_VERSION = process.env.GRAPH_VERSION || 'v27.0';
export const IG_AUTH = process.env.IG_AUTH_BASE || 'https://www.instagram.com';
export const IG_API = process.env.IG_API_BASE || 'https://api.instagram.com';
export const IG_GRAPH = process.env.IG_GRAPH_BASE || 'https://graph.instagram.com';
export const SCOPES = ['instagram_business_basic', 'instagram_business_content_publish'];
const SESSION = 'encore_session';
const STATE = 'encore_oauth_state';
const SIXTY_DAYS = 60 * 24 * 3600;

export const igConfigured = () => Boolean(process.env.INSTAGRAM_APP_ID && process.env.INSTAGRAM_APP_SECRET && process.env.SESSION_SECRET);

/** The site's public address. Meta needs the redirect address to match exactly. */
export function siteUrl(req) {
  return (process.env.PUBLIC_URL || process.env.URL || new URL(req.url).origin).replace(/\/$/, '');
}
export const redirectUri = (req) => `${siteUrl(req)}/auth/instagram/callback`;

export const json = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }
});

const key = () => crypto.createHash('sha256').update(String(process.env.SESSION_SECRET)).digest();
export function seal(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64url');
}
export function unseal(s) {
  try {
    const b = Buffer.from(String(s), 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
  } catch { return null; }
}

export function readCookie(req, name) {
  const raw = req.headers.get('cookie') || '';
  for (const part of raw.split(/;\s*/)) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return null;
}
const secure = (req) => new URL(req.url).protocol === 'https:' ? '; Secure' : '';
export const cookie = (req, name, value, maxAge) => `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure(req)}`;

export const sessionCookie = (req, s) => cookie(req, SESSION, seal(s), SIXTY_DAYS);
export const clearSession = (req) => cookie(req, SESSION, '', 0);
export const stateCookie = (req, v) => cookie(req, STATE, v, 600);
export const clearState = (req) => cookie(req, STATE, '', 0);
export const readState = (req) => readCookie(req, STATE);

/** Returns the signed-in session, or null. Sessions past 60 days are dropped. */
export function getSession(req) {
  if (!process.env.SESSION_SECRET) return null;
  const s = unseal(readCookie(req, SESSION));
  if (!s || !s.token || !s.uid || !s.exp || s.exp < Date.now()) return null;
  return s;
}

/** Usernames allowed to sign in. Empty means anyone Meta lets through. */
export function allowedUser(username) {
  const list = String(process.env.ALLOWED_INSTAGRAM || '').split(',').map((x) => x.trim().replace(/^@/, '').toLowerCase()).filter(Boolean);
  return !list.length || list.includes(String(username || '').toLowerCase());
}

export async function ig(url, opts = {}) {
  const r = await fetch(url, opts);
  const body = await r.json().catch(() => ({}));
  if (!r.ok || body.error) {
    const msg = body.error?.error_user_msg || body.error?.message || body.error_message || `Instagram answered ${r.status}`;
    throw Object.assign(new Error(msg), { status: r.status });
  }
  return body;
}

/** Long-lived tokens last 60 days. Refresh after a week so they never lapse while in use. */
export async function maybeRefresh(s) {
  if (Date.now() - (s.refreshed || 0) < 7 * 864e5) return null;
  try {
    const r = await ig(`${IG_GRAPH}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(s.token)}`);
    if (!r.access_token) return null;
    return { ...s, token: r.access_token, refreshed: Date.now(), exp: Date.now() + (Number(r.expires_in) || SIXTY_DAYS) * 1000 };
  } catch { return null; }
}
