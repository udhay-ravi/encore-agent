import { GRAPH_VERSION, IG_GRAPH, getSession, igConfigured, json, maybeRefresh, sessionCookie } from '../../lib/auth.mjs';

/* Who is signed in, and what this site has switched on. */
export default async (req) => {
  // Names of settings still missing, so the sign in screen can say what to add. Never the values.
  const missing = ['INSTAGRAM_APP_ID', 'INSTAGRAM_APP_SECRET', 'SESSION_SECRET', 'ANTHROPIC_API_KEY'].filter((k) => !process.env[k]);
  const base = { instagram: igConfigured(), ai: Boolean(process.env.ANTHROPIC_API_KEY), code: Boolean(process.env.ACCESS_CODE), missing };
  const s = igConfigured() ? getSession(req) : null;
  if (!s) return json(200, { ...base, user: null });
  const fresh = await maybeRefresh(s);
  const cur = fresh || s;
  let picture = null;
  try { picture = (await (await fetch(`${IG_GRAPH}/${GRAPH_VERSION}/me?fields=profile_picture_url&access_token=${encodeURIComponent(cur.token)}`)).json()).profile_picture_url || null; } catch { /* nice to have */ }
  return json(200, { ...base, user: { username: cur.username, type: cur.type, picture } }, fresh ? { 'set-cookie': sessionCookie(req, fresh) } : {});
};
export const config = { path: '/api/me' };
