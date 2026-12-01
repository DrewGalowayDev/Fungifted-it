const crypto = require('crypto');

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function getOrCreateSessionId(req, res) {
  const headerSid = String(req.headers['x-session-id'] || '').trim();
  const cookies = parseCookies(req);
  let sid = headerSid || cookies.gifoy_sid || '';
  if (!sid || !/^[a-zA-Z0-9_-]{8,64}$/.test(sid)) {
    sid = crypto.randomBytes(16).toString('hex');
    res.setHeader('Set-Cookie', `gifoy_sid=${encodeURIComponent(sid)}; Path=/; SameSite=Lax; Max-Age=2592000`);
  }
  return sid;
}

module.exports = { parseCookies, getOrCreateSessionId };
