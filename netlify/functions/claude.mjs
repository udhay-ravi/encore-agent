const JSON_HEADERS = {
  'content-type': 'application/json',
  'cache-control': 'no-store'
};

function authorized(event) {
  const required = process.env.ACCESS_CODE;
  if (!required) return true;
  return event.headers['x-encore-code'] === required;
}

function modelForTier(tier) {
  if (tier === 'quick') return process.env.MODEL_QUICK || 'claude-haiku-4-5';
  if (tier === 'complex') return process.env.MODEL_COMPLEX || 'claude-opus-4-5';
  return process.env.MODEL_DEFAULT || 'claude-sonnet-4-5';
}

export default async (request) => {
  const event = {
    headers: Object.fromEntries(request.headers.entries())
  };
  const ready = Boolean(process.env.ANTHROPIC_API_KEY);

  if (request.method === 'GET') {
    return new Response(JSON.stringify({
      ready,
      authorized: authorized(event)
    }), { status: 200, headers: JSON_HEADERS });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: JSON_HEADERS
    });
  }

  if (!ready) {
    return new Response(JSON.stringify({ error: 'AI is not configured' }), {
      status: 503,
      headers: JSON_HEADERS
    });
  }
  if (!authorized(event)) {
    return new Response(JSON.stringify({ error: 'Invalid access code' }), {
      status: 401,
      headers: JSON_HEADERS
    });
  }

  try {
    const body = await request.json();
    const content = [];
    for (const image of body.images || []) {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: image.media_type,
          data: image.data
        }
      });
    }
    content.push({ type: 'text', text: String(body.input || '') });

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: modelForTier(body.tier),
        max_tokens: body.json ? 2000 : 1200,
        messages: [{ role: 'user', content }]
      })
    });
    const result = await response.json();
    if (!response.ok) {
      return new Response(JSON.stringify({
        error: result.error?.message || 'Claude request failed'
      }), { status: response.status, headers: JSON_HEADERS });
    }
    const text = (result.content || [])
      .filter((item) => item.type === 'text')
      .map((item) => item.text)
      .join('');
    return new Response(JSON.stringify({ text }), {
      status: 200,
      headers: JSON_HEADERS
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message || 'Claude request failed' }), {
      status: 500,
      headers: JSON_HEADERS
    });
  }
};
