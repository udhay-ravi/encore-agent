(() => {
  const CODE_KEY = 'encore:access-code';
  const getCode = () => {
    try { return localStorage.getItem(CODE_KEY) || ''; }
    catch { return ''; }
  };

  async function status(code) {
    try {
      const response = await fetch('/api/claude', {
        headers: { 'x-encore-code': code || '' }
      });
      if (!response.ok) return null;
      return await response.json();
    } catch {
      return null;
    }
  }

  function askCode() {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.style.cssText = 'position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:16px;background:rgba(0,0,0,.4)';
      overlay.innerHTML = `
        <form style="width:min(380px,100%);background:#fff;color:#111;border-radius:20px;padding:22px;display:grid;gap:12px">
          <strong>Enter your access code</strong>
          <input name="code" type="password" autocomplete="current-password" style="height:46px;padding:10px;border:1px solid #ccc;border-radius:10px">
          <div style="display:flex;gap:8px">
            <button type="button" data-skip style="flex:1;height:44px;border:0;border-radius:999px">Not now</button>
            <button type="submit" style="flex:1;height:44px;border:0;border-radius:999px;background:#111;color:#fff">Continue</button>
          </div>
        </form>`;
      const form = overlay.querySelector('form');
      const finish = (value) => { overlay.remove(); resolve(value); };
      overlay.querySelector('[data-skip]').onclick = () => finish(null);
      form.onsubmit = async (event) => {
        event.preventEvent?.();
        event.preventDefault();
        const code = form.code.value.trim();
        const result = await status(code);
        if (result?.ready && result?.authorized) {
          localStorage.setItem(CODE_KEY, code);
          finish(result);
        } else {
          form.code.setCustomValidity('That code did not work.');
          form.code.reportValidity();
        }
      };
      document.body.append(overlay);
      form.code.focus();
    });
  }

  const blobToBase64 = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

  let samplePromise = null;

  async function makeSample() {
    let current = await status(getCode());
    if (!current?.ready) return null;
    if (!current.authorized) {
      current = await askCode();
      if (!current) return null;
    }

    const call = async (input, options = {}) => {
      const images = [];
      const supplied = options.images
        ? (Array.isArray(options.images) ? options.images : [options.images])
        : [];
      for (const blob of supplied.slice(0, 2)) {
        if (blob instanceof Blob) {
          images.push({
            media_type: blob.type || 'image/jpeg',
            data: await blobToBase64(blob)
          });
        }
      }
      const response = await fetch('/api/claude', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-encore-code': getCode()
        },
        body: JSON.stringify({
          input,
          tier: options.modelTier || 'default',
          images,
          json: Boolean(options.json)
        })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw Object.assign(new Error(body.error || 'Claude call failed'), {
          code: response.status === 401
            ? 'not_granted'
            : response.status === 429 ? 'rate_limited' : 'failed'
        });
      }
      return body;
    };

    const sample = async (input, options) => ({
      text: (await call(input, options)).text,
      truncated: false
    });
    sample.json = async (input, options = {}) => {
      const { text } = await call(input, { ...options, json: true });
      const cleaned = String(text || '')
        .replace(/^\s*```(?:json)?\s*/i, '')
        .replace(/\s*```\s*$/, '');
      try { return JSON.parse(cleaned); }
      catch {
        const start = cleaned.indexOf('{');
        const end = cleaned.lastIndexOf('}');
        if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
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
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename || 'download';
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
  };

  window.claude = {
    use(name) {
      if (name === 'sample') return (samplePromise ||= makeSample());
      if (name === 'downloads') return Promise.resolve(downloads);
      return Promise.resolve(null);
    }
  };
})();
