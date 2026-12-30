// POST /api/stripe-webhook — Stripe calls this when a checkout is paid.
//
// Stripe setup: Dashboard → Developers → Webhooks → Add endpoint
//   URL:    https://www.avigailmeyerson.com/api/stripe-webhook
//   Event:  checkout.session.completed (either payload style, "Snapshot" or "Thin", works)
//
// The thank-you page also confirms each order through /api/confirm-order, so orders
// go through even if this webhook is never called. Both use api/_fulfil.js.
//
// Security: the notification body is not trusted. Only an id is read from it (the event's,
// or for a thin event the checkout's), and the order is then fetched directly from Stripe
// with the secret key, so a fake request can't create an order.
//
// Thin events (object "v2.core.event", type "v1.checkout.session.completed") can't be looked
// up with stripe.events.retrieve; that made every delivery fail until Dec 30, 2026.
//
// What happens for each paid order:
//   - Print with a FinerWorks SKU  -> order placed with FinerWorks automatically
//   - Print or kesubah print with a FinerWorks SKU -> placed with FinerWorks automatically
//   - Print without a SKU, or an original -> Gail is emailed to handle it
// Stripe is the record: the result is saved on the payment (metadata
// finerworks_order / finerworks_status), so repeat notifications never
// place a second order.
const Stripe = require('stripe');
const { fulfilSession } = require('./_fulfil');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

async function readBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  let raw = req.body;
  if (raw === undefined) {
    raw = await new Promise((resolve, reject) => {
      const chunks = [];
      req.on('data', c => chunks.push(c));
      req.on('end', () => resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });
  }
  return JSON.parse(raw.toString());
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// The thank-you page usually sends the order at the same moment. Give it a few seconds to
// finish, so Stripe gets a yes instead of counting a failed delivery.
async function fulfil(sessionId) {
  let result = await fulfilSession(stripe, sessionId);
  for (let i = 0; i < 3 && result.state === 'in_progress'; i++) {
    await wait(2500);
    result = await fulfilSession(stripe, sessionId);
  }
  return result;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  let body, eventId;
  try {
    body = await readBody(req);
    eventId = body.id;
  } catch (e) {
    res.status(400).json({ error: 'Bad request' });
    return;
  }
  if (typeof eventId !== 'string' || !/^evt_[A-Za-z0-9_]+$/.test(eventId)) {
    res.status(400).json({ error: 'Bad request' });
    return;
  }

  try {
    let sessionId;
    if (body.object === 'v2.core.event') {
      if (body.type !== 'v1.checkout.session.completed') {
        res.status(200).json({ ignored: true });
        return;
      }
      sessionId = (body.related_object || {}).id;
      if (typeof sessionId !== 'string' || !/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(sessionId)) {
        res.status(400).json({ error: 'Bad request' });
        return;
      }
    } else {
      const event = await stripe.events.retrieve(eventId);
      if (event.type !== 'checkout.session.completed') {
        res.status(200).json({ ignored: event.type });
        return;
      }
      sessionId = event.data.object.id;
    }
    const result = await fulfil(sessionId);
    // A failed send (or one still in progress elsewhere) answers 500, so Stripe tries again later.
    if (result.state === 'failed' || result.state === 'in_progress') {
      res.status(500).json({ error: 'Order not sent yet; will retry' });
      return;
    }
    res.status(200).json({ ok: true, state: result.state });
  } catch (err) {
    console.error('Stripe webhook error:', err);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
};
