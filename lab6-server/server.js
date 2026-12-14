const path = require('node:path');
const { mkdir, appendFile } = require('node:fs/promises');
const { randomUUID } = require('node:crypto');

const Koa = require('koa');
const serve = require('koa-static');
const bodyParser = require('koa-bodyparser');

const HOST = '0.0.0.0';
const PORT = 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const FEEDBACK_FILE = path.join(DATA_DIR, 'feedback.jsonl');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+\d\s()-]+$/;

const app = new Koa();

// Логер
app.use(async (ctx, next) => {
  const start = Date.now();
  await next();
  console.log(`${ctx.method} ${ctx.url} ${ctx.status} - ${Date.now() - start}ms`);
});

// Помилки розбору JSON / завеликого тіла -> JSON-відповідь
app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    if (err.status === 413) {
      ctx.status = 413;
      ctx.body = { ok: false, error: 'Request body is too large.' };
    } else if (err.status === 400 || err.status === 422) {
      ctx.status = 400;
      ctx.body = { ok: false, error: 'Request body must be valid JSON.' };
    } else {
      console.error(err);
      ctx.status = 500;
      ctx.body = { ok: false, error: 'Internal server error.' };
    }
  }
});

app.use(bodyParser({ enableTypes: ['json'], jsonLimit: '10kb' }));

function validate(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return 'Request body must be a JSON object.';
  }
  const { name, email, subject, message, phone } = body;
  for (const [key, value] of Object.entries({ name, email, subject, message })) {
    if (typeof value !== 'string' || value.trim() === '') {
      return `Field "${key}" is required.`;
    }
  }
  if (name.trim().length > 100) return 'Name is too long (max 100).';
  if (email.trim().length > 254 || !EMAIL_RE.test(email.trim())) {
    return 'A valid email address is required.';
  }
  if (subject.trim().length > 150) return 'Subject is too long (max 150).';
  if (message.trim().length > 2000) return 'Message is too long (max 2000).';

  // phone — необов'язкове
  if (phone !== undefined && phone !== null) {
    if (typeof phone !== 'string') return 'Phone must be a string.';
    const p = phone.trim();
    if (p !== '' && (p.length > 30 || !PHONE_RE.test(p))) {
      return 'Phone may contain only +, digits, spaces, ( ) and -.';
    }
  }
  return null;
}

// POST /api/contact
app.use(async (ctx, next) => {
  if (ctx.path !== '/api/contact') return next();
  if (ctx.method !== 'POST') {
    ctx.status = 405;
    ctx.set('Allow', 'POST');
    ctx.body = { ok: false, error: 'Method not allowed.' };
    return;
  }

  const body = ctx.request.body;
  const error = validate(body);
  if (error) {
    ctx.status = 400;
    ctx.body = { ok: false, error };
    return;
  }

  const record = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    name: body.name.trim(),
    email: body.email.trim(),
    phone: typeof body.phone === 'string' ? body.phone.trim() : '',
    subject: body.subject.trim(),
    message: body.message.trim()
  };

  try {
    await mkdir(DATA_DIR, { recursive: true });
    await appendFile(FEEDBACK_FILE, JSON.stringify(record) + '\n', 'utf8');
  } catch (err) {
    console.error('Failed to save feedback:', err);
    ctx.status = 500;
    ctx.body = { ok: false, error: 'Could not save feedback.' };
    return;
  }

  ctx.status = 201;
  ctx.body = { ok: true, message: 'Feedback saved locally.', id: record.id };
});

// Статичні файли з public/ (засіб фреймворку)
app.use(serve(PUBLIC_DIR));

app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});
