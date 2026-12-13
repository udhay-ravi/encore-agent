/*
  Encore was first built as a page inside Claude, where the page asks Claude for features with
  window.claude.use(name). Outside Claude those features do not exist, so this file provides the
  ones Encore needs.

  sample     Claude answers, through the Netlify function at /api/claude. The Anthropic key stays
             on the server. If the function is not set up, Encore falls back to simple rules.
  downloads  Saves a file with a normal browser download.
  db, user   Not provided. Encore then saves everything in this browser (localStorage).

  It also adds window.encore for the Netlify version: who is signed in with Instagram, sign in and
  out, and Post it, which publishes an image to Instagram through the site's own functions.
*/
(() => {
  const CODE_KEY = 'encore:access-code';
  const getCode = () => { try { return localStorage.getItem(CODE_KEY) || ''; } catch { return ''; } };
  const setCode = (c) => { try { localStorage.setItem(CODE_KEY, c); } catch { /* blocked */ } };

  async function status(code) {
    try {
      const r = await fetch('/api/claude', { headers: { 'x-encore-code': code || '' } });
      if (!r.ok) return null;
      return await r.json();
    } catch { return null; }
  }

  /* A small sheet that asks for the access code once, when the site owner has set one. */
  function askCode() {
    return new Promise((resolve) => {
      const wrap = document.createElement('div');
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-label', 'Access code');
      wrap.style.cssText = 'position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.4);font:16px/1.45 Inter,-apple-system,BlinkMacSystemFont,system-ui,sans-serif';
      wrap.innerHTML = `
        <form style="width:min(380px,100%);background:Canvas;color:CanvasText;border-radius:22px;padding:22px;display:flex;flex-direction:column;gap:12px;box-shadow:0 12px 40px rgba(0,0,0,.25)">
          <b style="font-size:20px;letter-spacing:-.02em">Enter your access code</b>
          <p style="margin:0;opacity:.65;font-size:14px">This turns on the AI features. You only need to do it once on this device.</p>
          <input name="code" type="password" autocomplete="current-password" aria-label="Access code" style="min-height:46px;border-radius:12px;border:1px solid rgba(128,128,128,.35);padding:10px 14px;font:inherit;background:transparent;color:inherit">
          <p data-err style="margin:0;color:#D70015;font-size:14px" hidden>That code did not work.</p>
          <div style="display:flex;gap:8px">
            <button type="button" data-skip style="flex:1;height:44px;border-radius:999px;border:0;background:rgba(128,128,128,.18);color:inherit;font:inherit;font-weight:600;cursor:pointer">Not now</button>
            <button type="submit" style="flex:1;height:44px;border-radius:999px;border:0;background:CanvasText;color:Canvas;font:inherit;font-weight:600;cursor:pointer">Continue</button>
          </div>
        </form>`;
      const form = wrap.querySelector('form');
      const done = (v) => { wrap.remove(); resolve(v); };
      wrap.querySelector('[data-skip]').onclick = () => done(null);
      form.onsubmit = async (e) => {
        e.preventDefault();
        const code = form.code.value.trim();
        const s = await status(code);
        if (s && s.ready && s.authorized) { setCode(code); done(s); } else { wrap.querySelector('[data-err]').hidden = false; }
      };
      const show = () => { document.body.append(wrap); form.code.focus(); };
      if (document.body) show(); else document.addEventListener('DOMContentLoaded', show, { once: true });
    });
  }

  const blobToBase64 = (blob) => new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(',')[1]);
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });

  async function makeSample() {
    let s = await status(getCode());
    if (!s || !s.ready) return null;
    if (!s.authorized) {
      // With Instagram sign in switched on, signing in is the way in, so no code prompt.
      const me = await mePromise;
      if (me?.instagram && !me.code) return null;
      if (me?.instagram && !me.user) return null;
      s = await askCode();
      if (!s) return null;
    }
    const call = async (input, opts = {}) => {
      const imgs = opts.images ? (Array.isArray(opts.images) ? opts.images : [opts.images]) : [];
      const images = [];
      for (const b of imgs.slice(0, 2)) {
        if (b instanceof Blob) images.push({ media_type: b.type || 'image/jpeg', data: await blobToBase64(b) });
      }
      const r = await fetch('/api/claude', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-encore-code': getCode() },
        body: JSON.stringify({ input, tier: opts.modelTier || 'default', images, json: Boolean(opts.json) })
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(body.error || 'Claude call failed'), { code: r.status === 401 ? 'not_granted' : r.status === 429 ? 'rate_limited' : 'failed' });
      return body;
    };
    const sample = async (input, opts) => ({ text: (await call(input, opts)).text, truncated: false });
    sample.json = async (input, opts = {}) => {
      const { text } = await call(input, { ...opts, json: true });
      const t = String(text || '').replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
      try { return JSON.parse(t); } catch {
        const a = t.indexOf('{'), b = t.lastIndexOf('}');
        if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
        throw Object.assign(new Error('Claude did not return JSON'), { code: 'failed' });
      }
    };
    sample.limits = async () => ({ images: true });
    return sample;
  }

  const downloads = {
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename || 'download';
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
  };

  const mePromise = fetch('/api/me', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const post = async (url, body) => {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body || {}) });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(out.error || 'Something went wrong.'), { status: r.status });
    return out;
  };
  window.encore = {
    me: mePromise,
    signIn() { location.href = '/auth/instagram/start'; },
    async signOut() { try { await post('/auth/logout'); } catch { /* still reload */ } location.reload(); },
    /* Publishes one JPEG. kind is 'feed' or 'story'. Resolves with { mediaId, permalink }. */
    async publish({ kind, blob, caption }) {
      const start = await post('/api/publish', { kind, caption, image: await blobToBase64(blob) });
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, i ? 2500 : 1200));
        const f = await post('/api/publish/finish', start);
        if (f.done) return f;
      }
      throw new Error('Instagram is taking too long. Check your profile in a minute before trying again.');
    }
  };

  let samplePromise = null;
  window.claude = {
    use(name) {
      if (name === 'sample') return (samplePromise ||= makeSample());
      if (name === 'downloads') return Promise.resolve(downloads);
      return Promise.resolve(null);
    }
  };
})();
