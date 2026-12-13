import { KEY_RE, getMedia } from '../../lib/media.mjs';

/* Serves a post image to Instagram while it is being published. Keys are random and short lived. */
export default async (req, context) => {
  const k = context?.params?.key || new URL(req.url).pathname.split('/').pop();
  if (!KEY_RE.test(k)) return new Response('Not found', { status: 404 });
  const bytes = await getMedia(k);
  if (!bytes) return new Response('Not found', { status: 404 });
  return new Response(bytes, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'no-store' } });
};
export const config = { path: '/media/:key' };
