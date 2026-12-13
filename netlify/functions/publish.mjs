import crypto from 'node:crypto';
import { GRAPH_VERSION, IG_GRAPH, getSession, ig, json, siteUrl } from '../../lib/auth.mjs';
import { putMedia } from '../../lib/media.mjs';

const MAX = 7_000_000;

/*
  Step 1 of Post it. Saves the image where Instagram can fetch it and asks Instagram to prepare
  the post. The browser then calls /api/publish/finish until it is live. Two short steps keep each
  call well inside Netlify's time limit.
*/
export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST.' });
  const s = getSession(req);
  if (!s) return json(401, { error: 'Sign in with Instagram first.' });
  let body;
  try { body = await req.json(); } catch { return json(400, { error: 'Send JSON.' }); }
  const kind = body?.kind === 'story' ? 'story' : body?.kind === 'feed' ? 'feed' : null;
  if (!kind) return json(400, { error: 'kind must be feed or story.' });
  if (typeof body.image !== 'string' || body.image.length > MAX) return json(413, { error: 'The image is missing or too large.' });
  const bytes = Buffer.from(body.image, 'base64');
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return json(400, { error: 'Instagram needs a JPEG image.' });
  const caption = String(body.caption || '').slice(0, 2200);

  const key = `${crypto.randomBytes(16).toString('hex')}.jpg`;
  await putMedia(key, bytes);
  const params = kind === 'story'
    ? { media_type: 'STORIES', image_url: `${siteUrl(req)}/media/${key}` }
    : { image_url: `${siteUrl(req)}/media/${key}`, caption };
  try {
    const c = await ig(`${IG_GRAPH}/${GRAPH_VERSION}/${s.uid}/media`, {
      method: 'POST', headers: { authorization: `Bearer ${s.token}` }, body: new URLSearchParams(params)
    });
    return json(200, { containerId: c.id, key });
  } catch (e) {
    console.error('Instagram container failed', kind, e.status, e.message);
    const hint = kind === 'story' && /permission|not supported|business/i.test(e.message) ? ' Stories may need an Instagram Business account.' : '';
    return json(502, { error: `Instagram did not accept the ${kind === 'story' ? 'story' : 'post'}. ${e.message}${hint}` });
  }
};
export const config = { path: '/api/publish' };
