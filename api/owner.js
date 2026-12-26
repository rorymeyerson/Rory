// Backend of the private owner page (/owner).
//   POST { do: 'link', email }   email a sign-in link (always answers the same, owner or not)
//   POST { do: 'open', token }   swap a link for a 30-day cookie
//   POST { do: 'leave' }         sign out
//   POST { do: 'clear', id, flag }  finish or dismiss a reminder   (signed in)
//   GET                          every order                        (signed in)
const Stripe = require('stripe');
const { OWNERS, ownerOf, verify, sessionCookie, clearCookie, sendLink } = require('./_owner-auth');
const { readOrders, clearFlag } = require('./_orders');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const FLAGS = ['failed', 'stuck', 'yours', 'address', 'late', 'cancelled'];

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const say = (code, body) => { res.status(code).json(body); };
  try {
    if (req.method === 'GET') {
      const email = ownerOf(req);
      if (!email) return say(401, { error: 'Please sign in.' });
      return say(200, { you: OWNERS[email], ...(await readOrders(stripe)) });
    }
    if (req.method !== 'POST') return say(405, { error: 'Method not allowed' });
    // Only this site's own pages may post here.
    let host = '';
    try { host = new URL(req.headers.origin).host; } catch (e) { /* no origin */ }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (host !== req.headers.host || !/^application\/json/.test(req.headers['content-type'] || '')) return say(403, { error: 'Not allowed' });

    if (body.do === 'link') { await sendLink(body.email).catch(err => console.error('Sign-in link error:', err)); return say(200, { ok: true }); }
    if (body.do === 'open') {
      const email = verify('link', body.token);
      if (!email) return say(401, { error: 'That link has expired. Ask for a new one.' });
      res.setHeader('Set-Cookie', sessionCookie(email));
      return say(200, { ok: true });
    }
    if (body.do === 'leave') { res.setHeader('Set-Cookie', clearCookie()); return say(200, { ok: true }); }
    if (!ownerOf(req)) return say(401, { error: 'Please sign in.' });
    if (body.do === 'clear' && /^pi_[A-Za-z0-9]{8,64}$/.test(body.id) && FLAGS.includes(body.flag)) {
      await clearFlag(stripe, body.id, body.flag);
      return say(200, { ok: true });
    }
    return say(400, { error: 'Bad request' });
  } catch (err) {
    console.error('Owner page error:', err);
    return say(500, { error: 'Something went wrong. Please try again.' });
  }
};
