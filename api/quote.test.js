import assert from 'node:assert/strict';
import test from 'node:test';
import handler, { assessQuote, deliverQuote, resetRateLimit } from './quote.js';

function quote(overrides = {}) {
  return {
    name: 'Ana Ruiz',
    phone: '(323) 555-0100',
    email: '',
    address: '100 Main St, Los Angeles',
    openings: ['3 ft x 7 ft'],
    notes: '',
    files: [],
    started: Date.now() - 10_000,
    company_website: '',
    ...overrides,
  };
}

const jpeg = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43, 0x00]),
  Buffer.alloc(8, 0),
  Buffer.from([0xff, 0xd9]),
]);

test('requires a name, a way to reply, an address, and one opening', () => {
  assert.equal(assessQuote(quote({ name: 'A' })).error, 'missing_name');
  assert.equal(assessQuote(quote({ phone: '', email: '' })).error, 'missing_contact');
  assert.equal(assessQuote(quote({ phone: '123', email: '' })).error, 'missing_contact');
  assert.equal(assessQuote(quote({ email: 'not-an-email', phone: '' })).error, 'bad_email');
  assert.equal(assessQuote(quote({ address: 'LA' })).error, 'missing_address');
  assert.equal(assessQuote(quote({ openings: ['  '] })).error, 'missing_opening');
  assert.equal(assessQuote(quote({ started: Date.now() })).error, 'too_fast');
});

test('accepts phone only or email only', () => {
  assert.ok(assessQuote(quote({ email: '' })).quote);
  assert.equal(assessQuote(quote({ phone: '', email: 'ana@example.com' })).quote.email, 'ana@example.com');
});

test('drops a filled honeypot without calling it an error', () => {
  assert.equal(assessQuote(quote({ company_website: 'https://spam.test' })).dropped, true);
});

test('rejects a file that is not a photo or PDF', () => {
  const result = assessQuote(quote({
    files: [{ name: 'note.txt', type: 'text/plain', data: Buffer.from('hello').toString('base64') }],
  }));
  assert.equal(result.error, 'file_type');
});

test('keeps a real jpeg attachment', () => {
  const result = assessQuote(quote({
    files: [{ name: 'front door.jpg', type: 'image/jpeg', data: jpeg.toString('base64') }],
  }));
  assert.equal(result.quote.files.length, 1);
  assert.equal(result.quote.files[0].contentType, 'image/jpeg');
});

test('does not send mail when SMTP is not configured', async () => {
  const assessed = assessQuote(quote());
  const sent = await deliverQuote(assessed.quote, {});
  assert.equal(sent.error, 'mail_unconfigured');
});

test('builds the shop email with the opening and the photo attached', async () => {
  const assessed = assessQuote(quote({
    email: 'ana@example.com',
    notes: 'Front entry',
    files: [{ name: 'front.jpg', type: 'image/jpeg', data: jpeg.toString('base64') }],
  }));
  const sent = await deliverQuote(assessed.quote, {
    SMTP_JSON_TRANSPORT: '1',
    SMTP_HOST: 'smtp.example.com',
    SMTP_USER: 'shop@example.com',
    SMTP_PASS: 'secret',
    MAIL_TO: 'info@jfaluminumdoors.com',
  });
  assert.equal(sent.ok, true);
  const mail = JSON.parse(sent.preview);
  assert.match(mail.subject, /Ana Ruiz/);
  assert.match(mail.text, /3 ft x 7 ft/);
  assert.match(mail.text, /Front entry/);
  assert.equal(mail.to[0].address, 'info@jfaluminumdoors.com');
  assert.equal(mail.replyTo[0].address, 'ana@example.com');
  assert.equal(mail.attachments.length, 1);
  assert.equal(mail.attachments[0].contentType, 'image/jpeg');
});

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

test('the endpoint refuses anything except POST and reports missing mail setup', async () => {
  resetRateLimit();
  const denied = mockRes();
  await handler({ method: 'GET', headers: {}, body: null, socket: {} }, denied);
  assert.equal(denied.statusCode, 405);

  const missing = mockRes();
  const previous = { ...process.env };
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  await handler({
    method: 'POST',
    headers: { 'x-forwarded-for': '203.0.113.10' },
    body: quote(),
    socket: {},
  }, missing);
  Object.assign(process.env, previous);
  assert.equal(missing.statusCode, 503);
  assert.equal(missing.body.error, 'mail_unconfigured');
});
