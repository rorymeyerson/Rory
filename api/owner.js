// Backend of the private orders page (/login).
//   POST { do: 'enter', user, password }          sign in; sets a 30-day cookie
//   POST { do: 'link', email }                    email a link to create or replace a password
//                                                 (always answers the same, owner or not)
//   POST { do: 'peek', token }                    whose link is it, and is it still good
//   POST { do: 'choose', token, user, password }  save the username and password, and sign in
//   POST { do: 'leave' }         sign out
//   POST { do: 'clear', id, flag }  finish or dismiss a reminder   (signed in)
//   POST { do: 'change', id, action, address }  hold, release, cancel or re-address a print (signed in)
//   GET                          every order                        (signed in)
const Stripe = require('stripe');
const { OWNERS, ownerOf, verify, signIn, choose, clearCookie, sendLink } = require('./_owner-auth');
const { readOrders, clearFlag } = require('./_orders');
const { changeOrder } = require('./_order-changes');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const FLAGS = ['failed', 'stuck', 'yours', 'address', 'late', 'cancelled'];

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const say = (code, body) => { res.status(code).json(body); };
  try {
    if (req.method === 'GET') {
      const email = await ownerOf(stripe, req);
      if (!email) return say(401, { error: 'Please sign in.' });
      return say(200, { you: OWNERS[email], ...(await readOrders(stripe)) });
    }
    if (req.method !== 'POST') return say(405, { error: 'Method not allowed' });
    // Only this site's own pages may post here.
    let host = '';
    try { host = new URL(req.headers.origin).host; } catch (e) { /* no origin */ }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (host !== req.headers.host || !/^application\/json/.test(req.headers['content-type'] || '')) return say(403, { error: 'Not allowed' });

    if (body.do === 'enter' || body.do === 'choose') {
      const r = body.do === 'enter' ? await signIn(stripe, body.user, body.password) : await choose(stripe, body.token, body.user, body.password);
      if (r.error) return say(r.expired ? 410 : 400, { error: r.error });
      res.setHeader('Set-Cookie', r.cookie);
      return say(200, { ok: true });
    }
    if (body.do === 'link') { await sendLink(stripe, body.email).catch(err => console.error('Login link error:', err)); return say(200, { ok: true }); }
    if (body.do === 'peek') {
      const who = await verify(stripe, 'link', body.token);
      return who ? say(200, { name: OWNERS[who.email], user: who.login.user || '' }) : say(410, { error: 'That link has expired or was already used. Ask for a new one.' });
    }
    if (body.do === 'leave') { res.setHeader('Set-Cookie', clearCookie()); return say(200, { ok: true }); }
    if (!await ownerOf(stripe, req)) return say(401, { error: 'Please sign in.' });
    if (body.do === 'clear' && /^pi_[A-Za-z0-9]{8,64}$/.test(body.id) && FLAGS.includes(body.flag)) {
      await clearFlag(stripe, body.id, body.flag);
      return say(200, { ok: true });
    }
    if (body.do === 'change' && /^pi_[A-Za-z0-9]{8,64}$/.test(body.id)) {
      try { await changeOrder(stripe, body.id, body.action, body.address); } catch (err) {
        if (!err.say) throw err;
        console.error('Order change refused:', err.message);
        return say(409, { error: err.say });
      }
      return say(200, { ok: true });
    }
    return say(400, { error: 'Bad request' });
  } catch (err) {
    console.error('Owner page error:', err);
    return say(500, { error: 'Something went wrong. Please try again.' });
  }
};
