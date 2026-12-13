import { clearSession, json } from '../../lib/auth.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST.' });
  return json(200, { ok: true }, { 'set-cookie': clearSession(req) });
};
export const config = { path: '/auth/logout' };
