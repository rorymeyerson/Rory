// Username and password sign-in for the private orders page (/login).
//
// Each owner chooses their own username and password. To create them, or replace a forgotten one, they
// open a link emailed to their own address (OWNERS), so nobody else can make an account.
// There is no database: a scrambled (scrypt) copy of each password, never the password itself, is kept in
// the metadata of one Stripe customer record called "Owner sign-in". Don't delete that record; if it
// goes missing, the owners just create their passwords again.
// Links and cookies are signed with a key made from STRIPE_SECRET_KEY. Changing a password signs out
// every other device and cancels any link still in an inbox.
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

const OWNERS = { 'rorymeyerson@gmail.com': 'Rory', 'meyersonavigail@gmail.com': 'Avigail' };
// New logins are closed: only someone who already has one can sign in or reset their password.
// To let the other owner create theirs, set this to true for a while.
const NEW_LOGINS = false;
const SITE = 'https://www.avigailmeyerson.com';
const FROM = process.env.ORDERS_FROM || 'Art by Avigail Orders <orders@avigailmeyerson.com>';
const COOKIE = '__Host-owner';
const LINK_MS = 20 * 60 * 1000;
const RESEND_MS = 10 * 60 * 1000;       // at most one link per owner in this window
const SESSION_S = 30 * 24 * 60 * 60;
const TRIES = 8, LOCK_MS = 15 * 60 * 1000;
const STORE_EMAIL = 'owner-sign-in@avigailmeyerson.com';
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function key() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error('STRIPE_SECRET_KEY is not set');
  return crypto.createHmac('sha256', process.env.STRIPE_SECRET_KEY).update('owner-page-v1').digest();
}
const mac = body => crypto.createHmac('sha256', key()).update(body).digest('base64url');
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };

/* ---------- saved sign-ins ---------- */
const slotOf = email => `login_${Object.keys(OWNERS).indexOf(email)}`;
async function store(stripe) {
  const { data } = await stripe.customers.list({ email: STORE_EMAIL, limit: 1 });
  return data[0] || null;
}
// { user, salt, hash, fails, until } for one owner
function readLogin(record, email) {
  try { return JSON.parse((record && record.metadata[slotOf(email)]) || '{}'); } catch (e) { return {}; }
}
async function saveLogin(stripe, record, email, login) {
  const metadata = { [slotOf(email)]: JSON.stringify(login) };
  if (record) await stripe.customers.update(record.id, { metadata });
  else await stripe.customers.create({ email: STORE_EMAIL, name: 'Owner sign-in (do not delete)', description: 'Used by the private orders page. Not a customer.', metadata }, { idempotencyKey: `owner-store-${mac(JSON.stringify(metadata)).slice(0, 24)}` });
}
// Changes whenever the password does, so old cookies and links stop working.
const versionOf = login => mac(`version:${login.hash || 'none'}`).slice(0, 16);
const hashOf = async (password, salt) => (await scrypt(password.normalize('NFKC'), Buffer.from(salt, 'base64url'), 32, SCRYPT)).toString('base64url');

/* ---------- signed links and cookies ---------- */
function sign(use, email, expires, version) {
  const body = Buffer.from(JSON.stringify({ use, email, expires, version })).toString('base64url');
  return `${body}.${mac(body)}`;
}
function open(use, token) {
  const [body, sig, extra] = String(token || '').split('.');
  if (!body || !sig || extra !== undefined || !same(mac(body), sig)) return null;
  try {
    const t = JSON.parse(Buffer.from(body, 'base64url').toString());
    return t.use === use && t.expires > Date.now() && Object.hasOwn(OWNERS, t.email) ? t : null;
  } catch (e) { return null; }
}
async function verify(stripe, use, token) {
  const t = open(use, token);
  if (!t) return null;
  const record = await store(stripe), login = readLogin(record, t.email);
  if (!login.hash && !NEW_LOGINS) return null;
  return t.version === versionOf(login) ? { email: t.email, record, login } : null;
}
async function ownerOf(stripe, req) {
  const hit = String(req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(`${COOKIE}=`));
  const ok = hit && await verify(stripe, 'session', hit.slice(COOKIE.length + 1));
  return ok ? ok.email : null;
}
const cookie = (value, age) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
const sessionCookie = (email, login) => cookie(sign('session', email, Date.now() + SESSION_S * 1000, versionOf(login)), SESSION_S);
const clearCookie = () => cookie('', 0);

/* ---------- signing in ---------- */
const recent = new Map();  // wrong tries seen by this server, in case many arrive at once
const cleanUser = u => String(u || '').trim().toLowerCase();

// Returns { cookie } or { error }.
async function signIn(stripe, rawUser, rawPassword) {
  const user = cleanUser(rawUser), password = String(rawPassword || '').slice(0, 200);
  const record = await store(stripe);
  const email = Object.keys(OWNERS).find(e => { const l = readLogin(record, e); return l.hash && (l.user === user || e === user); });
  const login = email ? readLogin(record, email) : {};
  const wrong = { error: 'That username and password don’t match.' };
  const wait = { error: 'Too many wrong tries. Wait 15 minutes, or use “Forgot password” below.' };
  const id = email || user, seen = recent.get(id) || { n: 0, at: 0 };
  if (Date.now() - seen.at > LOCK_MS) seen.n = 0;
  if ((login.until || 0) > Date.now() || seen.n >= TRIES) return wait;
  seen.n += 1; seen.at = Date.now(); recent.set(id, seen);
  if (recent.size > 500) recent.delete(recent.keys().next().value);
  // The same work is done for an unknown username, so timing gives nothing away.
  const got = await hashOf(password, login.salt || 'AAAAAAAAAAAAAAAAAAAAAA');
  if (!email || !same(got, login.hash)) {
    if (email) {
      const fails = (login.until && login.until < Date.now() ? 0 : login.fails || 0) + 1;
      await saveLogin(stripe, record, email, { ...login, fails: fails % TRIES, until: fails >= TRIES ? Date.now() + LOCK_MS : 0 });
    }
    return wrong;
  }
  recent.delete(id);
  if (login.fails || login.until) await saveLogin(stripe, record, email, { ...login, fails: 0, until: 0 });
  return { cookie: sessionCookie(email, login) };
}

// Creates or replaces a username and password, from an emailed link.
async function choose(stripe, token, rawUser, rawPassword) {
  const who = await verify(stripe, 'link', token);
  if (!who) return { expired: true, error: 'That link has expired or was already used. Ask for a new one.' };
  const user = cleanUser(rawUser), password = String(rawPassword || '');
  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(user)) return { error: 'Choose a username of 3 to 30 letters or numbers, with no spaces.' };
  if (Object.keys(OWNERS).some(e => e !== who.email && readLogin(who.record, e).user === user)) return { error: 'That username is taken. Choose another.' };
  if (password.length < 10) return { error: 'Use at least 10 characters for the password.' };
  if (password.length > 200) return { error: 'That password is too long.' };
  if (password.toLowerCase().includes(user) || /^(.)\1+$/.test(password) || /^(password|1234567890|qwertyuiop)/i.test(password)) return { error: 'That password is too easy to guess. Try a few unrelated words.' };
  const salt = crypto.randomBytes(16).toString('base64url');
  const login = { user, salt, hash: await hashOf(password, salt), fails: 0, until: 0 };
  await saveLogin(stripe, who.record, who.email, login);
  recent.delete(who.email);
  return { cookie: sessionCookie(who.email, login) };
}

// Emails a link to create or replace a password. Does nothing for anyone who isn't an owner.
async function sendLink(stripe, rawEmail) {
  const email = cleanUser(rawEmail);
  if (!Object.hasOwn(OWNERS, email) || !process.env.RESEND_API_KEY) return;
  const login = readLogin(await store(stripe), email), version = versionOf(login), again = Boolean(login.hash);
  if (!again && !NEW_LOGINS) return;
  // Same link and same Idempotency-Key for the whole window, so repeated requests send one email.
  const slot = Math.floor(Date.now() / RESEND_MS);
  const link = `${SITE}/login#${sign('link', email, slot * RESEND_MS + RESEND_MS + LINK_MS, version)}`;
  const what = again ? 'choose a new password' : 'create your username and password';
  const text = `Hi ${OWNERS[email]},\n\nOpen this link to ${what} for your orders page:\n${link}\n\nIt works once, for about 20 minutes. If you didn't ask for it, ignore this email and nothing will change.`;
  const html = `<div style="background:#f5f0e8;padding:32px 12px"><div style="max-width:460px;margin:0 auto;background:#fff;padding:36px 32px;font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:25px;color:#271d19">
<div style="font-family:Georgia,serif;font-size:28px;line-height:34px;margin-bottom:12px">Hi ${OWNERS[email]}</div>
<p style="margin:0 0 24px">Use this button to ${what} for your Art by Avigail orders page.</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#271d19" style="border-radius:26px"><a href="${link}" style="display:block;padding:14px 32px;color:#fff;font-weight:bold;text-decoration:none">${again ? 'Choose a new password' : 'Create my login'}</a></td></tr></table>
<p style="margin:24px 0 0;font-size:14px;line-height:22px;color:#6b5c54">It works once, for about 20 minutes. If you didn’t ask for it, ignore this email and nothing will change.</p></div></div>`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `owner-link-${mac(email).slice(0, 12)}-${slot}-${version}` },
    body: JSON.stringify({ from: FROM, to: [email], subject: again ? 'Choose a new password' : 'Create your login', text, html }),
  });
  if (!r.ok) console.error('Login email failed:', r.status, await r.text());
}

module.exports = { OWNERS, ownerOf, verify, signIn, choose, clearCookie, sendLink };
