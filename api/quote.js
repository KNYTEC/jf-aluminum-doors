import nodemailer from 'nodemailer';

const MAX_FILES = 4;
const MAX_FILE_BYTES = 1_500_000;
const MAX_TOTAL_BYTES = 3_200_000;
const MIN_FILL_MS = 2500;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT = 8;

const hits = new Map();

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

export function resetRateLimit() {
  hits.clear();
}

function text(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function digits(value) {
  return String(value ?? '').replace(/\D/g, '');
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 120;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

function safeName(name, type) {
  const cleaned = String(name || 'attachment')
    .replace(/[/\\]/g, '')
    .replace(/[^\w.\- ]+/g, '')
    .trim()
    .slice(0, 80);
  if (cleaned) return cleaned;
  if (type === 'application/pdf') return 'plan.pdf';
  return 'photo.jpg';
}

function matchesType(bytes, type) {
  if (bytes.length < 12) return false;
  if (type === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === 'image/png') return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (type === 'image/gif') return bytes.toString('ascii', 0, 4) === 'GIF8';
  if (type === 'application/pdf') return bytes.toString('ascii', 0, 4) === '%PDF';
  if (type === 'image/webp') return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (type === 'image/heic' || type === 'image/heif') return bytes.toString('ascii', 4, 8) === 'ftyp';
  return false;
}

function readFiles(list) {
  if (list == null) return { files: [] };
  if (!Array.isArray(list)) return { error: 'file_type' };
  if (list.length > MAX_FILES) return { error: 'too_many_files' };
  const files = [];
  let total = 0;
  for (const item of list) {
    const type = text(item && item.type, 40).toLowerCase();
    if (!ALLOWED_TYPES.has(type)) return { error: 'file_type' };
    const data = String((item && item.data) || '').replace(/\s/g, '');
    if (!data || !/^[A-Za-z0-9+/]+=*$/.test(data)) return { error: 'file_type' };
    const bytes = Buffer.from(data, 'base64');
    if (!bytes.length || bytes.length > MAX_FILE_BYTES) return { error: 'file_too_large' };
    total += bytes.length;
    if (total > MAX_TOTAL_BYTES) return { error: 'payload_too_large' };
    if (!matchesType(bytes, type)) return { error: 'file_type' };
    files.push({ filename: safeName(item.name, type), content: bytes, contentType: type });
  }
  return { files };
}

export function assessQuote(body, now = Date.now()) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'generic' };
  if (text(body.company_website, 200)) return { dropped: true };

  const started = Number(body.started);
  if (!Number.isFinite(started) || now - started < MIN_FILL_MS || now - started > MAX_AGE_MS) {
    return { error: 'too_fast' };
  }

  const name = text(body.name, 120);
  const phone = text(body.phone, 40);
  const email = text(body.email, 120);
  const address = text(body.address, 300);
  const notes = text(body.notes, 4000);
  const openings = Array.isArray(body.openings)
    ? body.openings.map((item) => text(item, 120)).filter(Boolean).slice(0, 12)
    : [];

  if (name.length < 2) return { error: 'missing_name' };
  if (!phone && !email) return { error: 'missing_contact' };
  if (phone && digits(phone).length < 7) return { error: 'missing_contact' };
  if (email && !validEmail(email)) return { error: 'bad_email' };
  if (address.length < 5) return { error: 'missing_address' };
  if (!openings.length) return { error: 'missing_opening' };

  const files = readFiles(body.files);
  if (files.error) return { error: files.error };

  return { quote: { name, phone, email, address, notes, openings, files: files.files } };
}

function mailSettings(env) {
  const host = text(env.SMTP_HOST, 200);
  const user = text(env.SMTP_USER, 200);
  const pass = String(env.SMTP_PASS || '');
  if (!host || !user || !pass) return null;
  const port = Number(env.SMTP_PORT || 465);
  const secure = env.SMTP_SECURE != null && env.SMTP_SECURE !== ''
    ? env.SMTP_SECURE !== 'false' && env.SMTP_SECURE !== '0'
    : port === 465;
  return {
    host,
    port,
    secure,
    user,
    pass,
    to: text(env.MAIL_TO, 500) || 'info@jfaluminumdoors.com',
    from: text(env.MAIL_FROM, 200) || user,
  };
}

function message(quote, settings) {
  const lines = [
    'New quote request from jfaluminumdoors.com',
    '',
    `Name: ${quote.name}`,
    `Phone: ${quote.phone || '—'}`,
    `Email: ${quote.email || '—'}`,
    `Jobsite: ${quote.address}`,
    '',
    'Openings (rough width × height):',
    ...quote.openings.map((opening) => `- ${opening}`),
  ];
  if (quote.notes) lines.push('', 'Notes:', quote.notes);
  if (quote.files.length) lines.push('', `Attachments: ${quote.files.length}`);

  const rows = [
    ['Name', quote.name],
    ['Phone', quote.phone || '—'],
    ['Email', quote.email || '—'],
    ['Jobsite', quote.address],
    ['Openings', quote.openings.join('\n')],
  ];
  if (quote.notes) rows.push(['Notes', quote.notes]);
  const html = `<p>New quote request from jfaluminumdoors.com</p><table>${rows
    .map(([label, value]) => `<tr><th align="left">${escapeHtml(label)}</th><td>${escapeHtml(value).replace(/\n/g, '<br>')}</td></tr>`)
    .join('')}</table>`;

  const subject = `Quote request: ${quote.name} — ${quote.address}`.replace(/[\r\n]+/g, ' ').slice(0, 180);
  return {
    from: `"JF Aluminum Doors website" <${settings.from}>`,
    to: settings.to,
    replyTo: quote.email || undefined,
    subject,
    text: lines.join('\n'),
    html,
    attachments: quote.files,
  };
}

export async function deliverQuote(quote, env = process.env) {
  const settings = mailSettings(env);
  if (!settings) return { error: 'mail_unconfigured' };
  const jsonTransport = env.SMTP_JSON_TRANSPORT === '1' && env.NODE_ENV !== 'production';
  const transporter = jsonTransport
    ? nodemailer.createTransport({ jsonTransport: true })
    : nodemailer.createTransport({
      host: settings.host,
      port: settings.port,
      secure: settings.secure,
      auth: { user: settings.user, pass: settings.pass },
    });
  try {
    const info = await transporter.sendMail(message(quote, settings));
    return { ok: true, preview: jsonTransport ? info.message : undefined };
  } catch (error) {
    console.error('quote mail failed', error && error.message ? error.message : error);
    return { error: 'mail_failed' };
  }
}

function clientIp(req) {
  const forwarded = req.headers && (req.headers['x-forwarded-for'] || req.headers['X-Forwarded-For']);
  if (typeof forwarded === 'string' && forwarded.trim()) return forwarded.split(',')[0].trim();
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function limited(ip, now) {
  const recent = (hits.get(ip) || []).filter((time) => now - time < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method' });
  }
  const length = Number(req.headers && req.headers['content-length']);
  if (Number.isFinite(length) && length > 4_200_000) return res.status(413).json({ error: 'payload_too_large' });

  const now = Date.now();
  if (limited(clientIp(req), now)) return res.status(429).json({ error: 'rate_limited' });

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'generic' }); }
  }
  const result = assessQuote(body, now);
  if (result.dropped) return res.status(200).json({ ok: true });
  if (result.error) return res.status(400).json({ error: result.error });

  const sent = await deliverQuote(result.quote);
  if (sent.error === 'mail_unconfigured') return res.status(503).json({ error: sent.error });
  if (sent.error) return res.status(502).json({ error: sent.error });
  return res.status(200).json({ ok: true });
}
