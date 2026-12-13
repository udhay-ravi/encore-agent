/*
  Instagram does not take uploads. It downloads the image from a public address. So Post it saves
  the image here for a few minutes, Instagram fetches it from /media/<key>, and it is deleted once
  the post is live. Netlify Blobs holds it on Netlify. LOCAL_MEDIA_DIR is for local testing only.
*/
import fs from 'node:fs/promises';
import path from 'node:path';

const LOCAL = process.env.LOCAL_MEDIA_DIR;
export const KEY_RE = /^[a-f0-9]{32}\.jpg$/;

async function blobs() {
  const { getStore } = await import('@netlify/blobs');
  return getStore('encore-media');
}

export async function putMedia(key, bytes) {
  if (LOCAL) { await fs.mkdir(LOCAL, { recursive: true }); await fs.writeFile(path.join(LOCAL, key), bytes); return; }
  await (await blobs()).set(key, bytes, { metadata: { at: Date.now() } });
}
export async function getMedia(key) {
  if (LOCAL) { try { return await fs.readFile(path.join(LOCAL, key)); } catch { return null; } }
  const ab = await (await blobs()).get(key, { type: 'arrayBuffer' });
  return ab ? Buffer.from(ab) : null;
}
export async function deleteMedia(key) {
  try {
    if (LOCAL) await fs.unlink(path.join(LOCAL, key));
    else await (await blobs()).delete(key);
  } catch { /* already gone */ }
}
