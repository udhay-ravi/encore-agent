import { GRAPH_VERSION, IG_GRAPH, getSession, ig, json } from '../../lib/auth.mjs';
import { KEY_RE, deleteMedia } from '../../lib/media.mjs';

/* Step 2 of Post it. Checks whether Instagram is ready and, if so, publishes and returns the link. */
export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST.' });
  const s = getSession(req);
  if (!s) return json(401, { error: 'Sign in with Instagram first.' });
  const { containerId, key } = await req.json().catch(() => ({}));
  if (!/^\d+$/.test(String(containerId || ''))) return json(400, { error: 'Missing container.' });
  const auth = { authorization: `Bearer ${s.token}` };
  try {
    const st = await ig(`${IG_GRAPH}/${GRAPH_VERSION}/${containerId}?fields=status_code`, { headers: auth });
    if (st.status_code === 'IN_PROGRESS') return json(200, { done: false });
    if (st.status_code !== 'FINISHED') {
      if (KEY_RE.test(key || '')) await deleteMedia(key);
      return json(502, { error: `Instagram could not process the image (${st.status_code || 'unknown'}).` });
    }
    const pub = await ig(`${IG_GRAPH}/${GRAPH_VERSION}/${s.uid}/media_publish`, { method: 'POST', headers: auth, body: new URLSearchParams({ creation_id: containerId }) });
    let permalink = null;
    try { permalink = (await ig(`${IG_GRAPH}/${GRAPH_VERSION}/${pub.id}?fields=permalink`, { headers: auth })).permalink || null; } catch { /* stories often have none */ }
    if (KEY_RE.test(key || '')) await deleteMedia(key);
    return json(200, { done: true, mediaId: pub.id, permalink });
  } catch (e) {
    console.error('Instagram publish failed', e.status, e.message);
    return json(502, { error: `Instagram did not publish it. ${e.message}` });
  }
};
export const config = { path: '/api/publish/finish' };
