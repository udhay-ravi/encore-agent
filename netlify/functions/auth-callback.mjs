import { GRAPH_VERSION, IG_API, IG_GRAPH, allowedUser, clearState, ig, igConfigured, readState, redirectUri, sessionCookie } from '../../lib/auth.mjs';

const back = (req, query, cookies = []) => {
  const h = new Headers({ location: `/?${query}#home`, 'cache-control': 'no-store' });
  for (const c of cookies) h.append('set-cookie', c);
  h.append('set-cookie', clearState(req));
  return new Response(null, { status: 302, headers: h });
};

/* Instagram sends the visitor back here with a one-time code. Trade it for a 60 day token. */
export default async (req) => {
  if (!igConfigured()) return back(req, 'ig_error=not_set_up');
  const url = new URL(req.url);
  if (url.searchParams.get('error')) return back(req, 'ig_error=cancelled');
  const code = (url.searchParams.get('code') || '').replace(/#_$/, '');
  const state = url.searchParams.get('state');
  if (!code || !state || state !== readState(req)) return back(req, 'ig_error=expired');
  try {
    const short = await ig(`${IG_API}/oauth/access_token`, {
      method: 'POST',
      body: new URLSearchParams({ client_id: process.env.INSTAGRAM_APP_ID, client_secret: process.env.INSTAGRAM_APP_SECRET, grant_type: 'authorization_code', redirect_uri: redirectUri(req), code })
    });
    const first = Array.isArray(short.data) ? short.data[0] : short;
    const long = await ig(`${IG_GRAPH}/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(process.env.INSTAGRAM_APP_SECRET)}&access_token=${encodeURIComponent(first.access_token)}`);
    const me = await ig(`${IG_GRAPH}/${GRAPH_VERSION}/me?fields=user_id,username,account_type&access_token=${encodeURIComponent(long.access_token)}`);
    if (!allowedUser(me.username)) return back(req, 'ig_error=not_allowed');
    const s = { uid: String(me.user_id || first.user_id), username: me.username, type: me.account_type || '', token: long.access_token, refreshed: Date.now(), exp: Date.now() + (Number(long.expires_in) || 5184000) * 1000 };
    return back(req, 'ig=connected', [sessionCookie(req, s)]);
  } catch (e) {
    console.error('Instagram sign in failed', e.status, e.message);
    return back(req, 'ig_error=failed');
  }
};
export const config = { path: '/auth/instagram/callback' };
