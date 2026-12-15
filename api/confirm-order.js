// POST /api/confirm-order  { session_id }
// Called by the thank-you page right after a Stripe Checkout payment. It looks the
// session up in Stripe with the site's own secret key and, once it is paid, sends the
// order on exactly as /api/stripe-webhook would (api/_fulfil.js). Safe to call many
// times: an order already sent is never sent again.
//
// Security: only the session id is taken from the browser. Whether it is paid, and
// what is in it, comes from Stripe itself.
const Stripe = require('stripe');
const { fulfilSession } = require('./_fulfil');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const id = (req.body || {}).session_id;
  if (typeof id !== 'string' || !/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(id)) {
    res.status(400).json({ error: 'Bad request' });
    return;
  }
  try {
    const result = await fulfilSession(stripe, id);
    // Only a short status goes back to the browser, never order or customer details.
    res.status(200).json({ ok: result.state === 'done', state: result.state, ...(result.test && { test: true }) });
  } catch (err) {
    console.error('confirm-order error:', err);
    res.status(200).json({ ok: false, state: 'error' });
  }
};
