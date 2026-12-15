// POST /api/stripe-webhook — Stripe calls this when a checkout is paid.
//
// Stripe setup: Dashboard → Developers → Webhooks → Add endpoint
//   URL:    https://www.avigailmeyerson.com/api/stripe-webhook
//   Event:  checkout.session.completed
//
// The thank-you page also confirms each order through /api/confirm-order, so orders
// go through even if this webhook is never called. Both use api/_fulfil.js.
//
// Security: the notification body is not trusted. Only its event id is read,
// and the event and order are then fetched directly from Stripe with the
// secret key, so a fake request can't create an order.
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

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  let eventId;
  try {
    eventId = (await readBody(req)).id;
  } catch (e) {
    res.status(400).json({ error: 'Bad request' });
    return;
  }
  if (typeof eventId !== 'string' || !/^evt_[A-Za-z0-9_]+$/.test(eventId)) {
    res.status(400).json({ error: 'Bad request' });
    return;
  }

  try {
    const event = await stripe.events.retrieve(eventId);
    if (event.type !== 'checkout.session.completed') {
      res.status(200).json({ ignored: event.type });
      return;
    }
    const result = await fulfilSession(stripe, event.data.object.id);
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
