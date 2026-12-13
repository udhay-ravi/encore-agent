/*
  Encore's AI calls go through this function so the Anthropic API key never reaches the browser.

  Environment variables, set in Netlify under Site configuration, Environment variables:
    ANTHROPIC_API_KEY  Required to turn the AI on.
    ACCESS_CODE        Optional once Instagram sign in is on. Without Instagram sign in, set it so
                       strangers who find the link cannot spend your API credit.
    MODEL_QUICK, MODEL_DEFAULT, MODEL_COMPLEX  Optional model overrides.
    ANTHROPIC_BASE_URL Optional, for testing against a stand-in server.
*/
import { getSession, igConfigured } from '../../lib/auth.mjs';

const MODELS = {
  quick: process.env.MODEL_QUICK || 'claude-haiku-5-5',
  default: process.env.MODEL_DEFAULT || 'claude-sonnet-5-5',
  complex: process.env.MODEL_COMPLEX || 'claude-opus-5-5'
};
const MAX_INPUT = 60000;
const MAX_IMAGE = 3_000_000;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
});

/* Signed in with Instagram, or holding the access code. With neither set up, the site is open. */
function authorized(req) {
  if (igConfigured() && getSession(req)) return true;
  const need = process.env.ACCESS_CODE;
  if (!need) return !igConfigured();
  const got = req.headers.get('x-encore-code') || '';
  if (got.length !== need.length) return false;
  let diff = 0;
  for (let i = 0; i < need.length; i++) diff |= need.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

export default async (req) => {
  const ready = Boolean(process.env.ANTHROPIC_API_KEY);
  if (req.method === 'GET') return json(200, { ready, authorized: authorized(req) });
  if (req.method !== 'POST') return json(405, { error: 'Use GET or POST.' });
  if (!ready) return json(503, { error: 'AI is not set up. Add ANTHROPIC_API_KEY in Netlify.' });
  if (!authorized(req)) return json(401, { error: 'Access code needed.' });

  let body;
  try { body = await req.json(); } catch { return json(400, { error: 'Send JSON.' }); }
  const { input, tier = 'default', images = [], json: wantJson = false } = body || {};

  let messages;
  if (typeof input === 'string') messages = [{ role: 'user', content: input }];
  else if (Array.isArray(input) && input.length && input.every((m) => ['user', 'assistant'].includes(m?.role) && typeof m.content === 'string')) messages = input.map((m) => ({ role: m.role, content: m.content }));
  else return json(400, { error: 'input must be text or a list of turns.' });
  if (JSON.stringify(messages).length > MAX_INPUT) return json(413, { error: 'That request is too long.' });

  const pics = (Array.isArray(images) ? images : []).slice(0, 2).filter((im) => IMAGE_TYPES.has(im?.media_type) && typeof im.data === 'string' && im.data.length <= MAX_IMAGE);
  if (pics.length) {
    const last = messages[messages.length - 1];
    last.content = [...pics.map((im) => ({ type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } })), { type: 'text', text: last.content }];
  }

  const system = wantJson
    ? 'You are part of Encore, an app that promotes dance workshops on Instagram. Reply with only one valid JSON object and no other text.'
    : 'You are part of Encore, an app that promotes dance workshops on Instagram.';

  let r;
  try {
    r = await fetch(`${process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com'}/v1/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODELS[tier] || MODELS.default, max_tokens: 2500, system, messages })
    });
  } catch {
    return json(502, { error: 'Could not reach Claude.' });
  }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error('Anthropic error', r.status, out?.error?.type, out?.error?.message);
    return json(r.status === 429 ? 429 : 502, { error: r.status === 429 ? 'Claude is busy. Try again in a moment.' : 'Claude could not answer just now.' });
  }
  const text = (out.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  return json(200, { text });
};

export const config = { path: '/api/claude' };
