// Sign-in for the private owner page (/owner). No passwords: an owner types their email and gets
// a sign-in link; opening it sets a secure cookie on that browser for 30 days.
//
// Links and cookies are signed with a key made from STRIPE_SECRET_KEY, so there is nothing extra
// to set up in Vercel. Changing that Stripe key signs everyone out.
const crypto = require('crypto');

const OWNERS = { 'rorymeyerson@gmail.com': 'Rory', 'meyersonavigail@gmail.com': 'Avigail' };
const SITE = 'https://www.avigailmeyerson.com';
const FROM = process.env.ORDERS_FROM || 'Art by Avigail Orders <orders@avigailmeyerson.com>';
const COOKIE = '__Host-owner';
const LINK_MS = 20 * 60 * 1000;
const RESEND_MS = 10 * 60 * 1000;       // at most one link per owner in this window
const SESSION_S = 30 * 24 * 60 * 60;

function key() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error('STRIPE_SECRET_KEY is not set');
  return crypto.createHmac('sha256', process.env.STRIPE_SECRET_KEY).update('owner-page-v1').digest();
}
const mac = body => crypto.createHmac('sha256', key()).update(body).digest('base64url');

function sign(use, email, expires) {
  const body = Buffer.from(JSON.stringify({ use, email, expires })).toString('base64url');
  return `${body}.${mac(body)}`;
}
// Returns the owner's email, or null.
function verify(use, token) {
  const [body, sig, extra] = String(token || '').split('.');
  if (!body || !sig || extra !== undefined) return null;
  const want = Buffer.from(mac(body)), got = Buffer.from(sig);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  try {
    const t = JSON.parse(Buffer.from(body, 'base64url').toString());
    return t.use === use && t.expires > Date.now() && Object.hasOwn(OWNERS, t.email) ? t.email : null;
  } catch (e) { return null; }
}

function ownerOf(req) {
  const hit = String(req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(`${COOKIE}=`));
  return hit ? verify('session', hit.slice(COOKIE.length + 1)) : null;
}
const cookie = (value, age) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
const sessionCookie = email => cookie(sign('session', email, Date.now() + SESSION_S * 1000), SESSION_S);
const clearCookie = () => cookie('', 0);

// Emails a sign-in link. Does nothing for anyone who isn't an owner.
async function sendLink(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!Object.hasOwn(OWNERS, email) || !process.env.RESEND_API_KEY) return;
  // Same link and same Idempotency-Key for the whole window, so repeated requests send one email.
  const slot = Math.floor(Date.now() / RESEND_MS);
  const link = `${SITE}/owner#${sign('link', email, slot * RESEND_MS + RESEND_MS + LINK_MS)}`;
  const text = `Hi ${OWNERS[email]},\n\nOpen this link to sign in to your orders page:\n${link}\n\nIt works for about 20 minutes. If you didn't ask for it, ignore this email. Nobody can get in without it.`;
  const html = `<div style="background:#f5f0e8;padding:32px 12px"><div style="max-width:460px;margin:0 auto;background:#fff;padding:36px 32px;font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:25px;color:#271d19">
<div style="font-family:Georgia,serif;font-size:28px;line-height:34px;margin-bottom:12px">Hi ${OWNERS[email]}</div>
<p style="margin:0 0 24px">Here’s your sign-in link for the Art by Avigail orders page.</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#271d19" style="border-radius:26px"><a href="${link}" style="display:block;padding:14px 32px;color:#fff;font-weight:bold;text-decoration:none">Sign in</a></td></tr></table>
<p style="margin:24px 0 0;font-size:14px;line-height:22px;color:#6b5c54">It works for about 20 minutes. If you didn’t ask for it, ignore this email. Nobody can get in without it.</p></div></div>`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `owner-link-${email}-${slot}` },
    body: JSON.stringify({ from: FROM, to: [email], subject: 'Your sign-in link', text, html }),
  });
  if (!r.ok) console.error('Sign-in email failed:', r.status, await r.text());
}

module.exports = { OWNERS, ownerOf, verify, sessionCookie, clearCookie, sendLink, sign };
