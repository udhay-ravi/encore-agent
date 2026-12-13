import crypto from 'node:crypto';
import { IG_AUTH, SCOPES, igConfigured, redirectUri, stateCookie } from '../../lib/auth.mjs';

/* Sends the visitor to Instagram's own login page. Encore never sees the password. */
export default async (req) => {
  if (!igConfigured()) return new Response(null, { status: 302, headers: { location: '/?ig_error=not_set_up#profile' } });
  const state = crypto.randomBytes(16).toString('hex');
  const q = new URLSearchParams({
    enable_fb_login: '0', force_authentication: '1', client_id: process.env.INSTAGRAM_APP_ID,
    redirect_uri: redirectUri(req), response_type: 'code', scope: SCOPES.join(','), state
  });
  return new Response(null, { status: 302, headers: { location: `${IG_AUTH}/oauth/authorize?${q}`, 'set-cookie': stateCookie(req, state), 'cache-control': 'no-store' } });
};
export const config = { path: '/auth/instagram/start' };
