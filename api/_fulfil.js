// Handles one paid Stripe Checkout session: sends its prints to FinerWorks, or emails Gail
// when an order needs her (originals, prints without a SKU, missing keys...), and always
// emails Gail the result. Used by both:
//   - /api/stripe-webhook   (Stripe calls it when a checkout is paid), and
//   - /api/confirm-order    (the thank-you page calls it right after payment),
// so an order goes through even if one of the two never arrives.
//
// Stripe is the record: the result is saved on the payment (metadata finerworks_order /
// finerworks_status), and a short "sending" claim stops the two calls from both sending
// the same order. Repeat calls never place a second order.
const { randomUUID } = require('crypto');
const { isConfigured, isLive, skuFor, recipientFrom, submitOrder } = require('./_finerworks');
const { notify } = require('./_email');
const { thankCustomer } = require('./_customer-email');

const LOCK_MS = 2 * 60 * 1000;

// Claims an order for this call. The webhook and the thank-you page often arrive in the same
// second, so both can read the payment as unclaimed. Both then use the same idempotency key with
// a different value: Stripe accepts the first and refuses the second, so only one can win.
async function claim(stripe, pi) {
  const m = pi.metadata || {};
  try {
    await stripe.paymentIntents.update(
      pi.id,
      { metadata: { finerworks_status: 'sending', finerworks_lock: `${Date.now()}-${randomUUID()}` } },
      { idempotencyKey: `fulfil-${pi.id}-${m.finerworks_status || 'new'}-${m.finerworks_lock || '0'}` },
    );
    return true;
  } catch (err) {
    if (err.type === 'StripeIdempotencyError' || err.code === 'idempotency_key_in_use' || err.statusCode === 409) return false;
    throw err;
  }
}

const money = cents => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;

function shippingOf(session) {
  let ship = (session.collected_information && session.collected_information.shipping_details) || session.shipping_details;
  const cust = session.customer_details || {};
  // An address corrected on the orders page (api/_order-changes.js) replaces the one from checkout.
  try {
    const fixed = JSON.parse(session.payment_intent.metadata.ship_to);
    if (fixed && fixed.address) ship = fixed;
  } catch (e) { /* not corrected */ }
  // Orders since Dec 2026: the address is taken on the site first (assets/ship-to.js) and saved on the payment.
  if (!ship && session.payment_intent && session.payment_intent.shipping) ship = session.payment_intent.shipping;
  if (!ship || !ship.address) return null;
  return { name: ship.name || cust.name, address: ship.address, phone: cust.phone, email: cust.email };
}

function addressLines(s) {
  if (!s) return 'not collected';
  const a = s.address;
  return [s.name, a.line1, a.line2, `${a.city || ''}${a.state ? ', ' + a.state : ''} ${a.postal_code || ''}`.trim(), a.country].filter(Boolean).join('\n');
}

// Every order is a list of items: a cart has item_0, item_1, ...; older single orders have artwork/size/product/qty.
function itemsOf(session) {
  const meta = session.metadata || {};
  const items = [];
  if (meta.cart) {
    for (let i = 0; i < Number(meta.cart); i++) {
      try {
        const [artwork, size, product, qty] = JSON.parse(meta[`item_${i}`] || 'null');
        items.push({ artwork, size, product, qty: Math.max(1, Math.trunc(Number(qty) || 1)) });
      } catch (e) { items.push({ artwork: '(unreadable — see Stripe)', size: '', product: '', qty: 1 }); }
    }
  } else {
    items.push({
      product: meta.product || (meta.original ? 'original' : ''),
      artwork: meta.artwork || meta.original || '(unknown — see Stripe)',
      size: meta.size || '',
      qty: Math.max(1, Math.trunc(Number(meta.qty) || 1)),
    });
  }
  return items;
}

// Resolves to { state: 'not_paid' | 'in_progress' | 'done' | 'failed', ... }.
async function fulfilSession(stripe, sessionId) {
  const { customer, ...result } = await sendOrder(stripe, sessionId);
  // The order comes first; then the customer's thank-you email, once per order (saved on the
  // payment, so Stripe's retries of a failed order don't email them again).
  if (customer && !customer.alreadyThanked) {
    try {
      if (await thankCustomer(customer)) {
        await stripe.paymentIntents.update(customer.session.payment_intent.id, { metadata: { customer_email: 'sent' } });
      }
    } catch (err) { console.error('Customer email step failed:', err); }
  }
  return result;
}

async function sendOrder(stripe, sessionId) {
  const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ['payment_intent.latest_charge'] });
  const pi = session.payment_intent;
  if (session.payment_status !== 'paid' || !pi || typeof pi !== 'object') {
    return { state: 'not_paid' };
  }

  const piMeta = pi.metadata || {};
  if (piMeta.finerworks_order || piMeta.finerworks_status === 'handled') {
    return { state: 'done', duplicate: true, test: piMeta.finerworks_test === 'true' };
  }
  // Refunded before it was printed (a retry can come days later): don't print it.
  if (pi.latest_charge && pi.latest_charge.refunded) {
    await stripe.paymentIntents.update(pi.id, { metadata: { finerworks_status: 'handled', finerworks_note: 'Refunded before printing.' } });
    return { state: 'done', refunded: true };
  }
  // Another call (the webhook or the thank-you page) is sending this order right now.
  if (piMeta.finerworks_status === 'sending' && Date.now() - (parseInt(piMeta.finerworks_lock, 10) || 0) < LOCK_MS) {
    return { state: 'in_progress' };
  }

  const ship = shippingOf(session);
  const markHandled = extra => stripe.paymentIntents.update(pi.id, { metadata: { finerworks_status: 'handled', ...extra } });

  const items = itemsOf(session);
  const customer = { session, items, ship, alreadyThanked: piMeta.customer_email === 'sent' };
  const describe = it => (it.product === 'testprint' ? `$1 test print, ${it.size}` : it.product === 'original' ? 'Original painting' : it.product === 'sample' ? `Sample kesubah print, ${it.size}` : it.product === 'kesubah' ? `Kesubah print, ${it.size}` : `Print, ${it.size}`);
  const headline = items.length > 1 ? `${items[0].artwork} + ${items.length - 1} more` : items[0].artwork;
  const rows = [
    ...(items.length > 1
      ? items.map((it, i) => [`Item ${i + 1}`, `${it.artwork} — ${describe(it)} × ${it.qty}`])
      : [['Artwork', items[0].artwork], ['Item', describe(items[0])], ['Quantity', String(items[0].qty)]]),
    ['Paid', money(session.amount_total || 0)],
    ['Buyer email', (session.customer_details || {}).email || '-'],
    ['Ship to', addressLines(ship)],
    ['Stripe payment', pi.id],
  ];

  // Things FinerWorks shouldn't print automatically: Gail handles these herself.
  // If any print in a cart can't go automatically, the whole order comes to her, so it ships together.
  let manualReason = '';
  const noSku = items.filter(it => it.product !== 'original' && it.size && !skuFor(it.artwork, it.size, it.product));
  const isTest = items.some(it => it.product === 'testprint');
  // The old $1 test order (removed Dec 15) must never print for real if one is ever confirmed late.
  if (isTest && isLive()) manualReason = 'This was a $1 TEST order, but live printing (FINERWORKS_LIVE) is on, so it was NOT sent to FinerWorks. Please refund it in Stripe.';
  else if (items.some(it => it.product === 'original')) manualReason = 'This is the ORIGINAL painting, so it ships from you, not FinerWorks.';
  else if (items.some(it => !it.product || !it.size)) manualReason = 'This order was placed before automatic printing was set up.';
  else if (noSku.length) manualReason = `There is no FinerWorks SKU yet for ${noSku.map(it => `“${it.artwork}” at ${it.size}`).join(', ')} (api/_finerworks.js), so please place this print order in FinerWorks yourself.`;
  else if (!isConfigured()) manualReason = 'FinerWorks API keys are not set in Vercel yet, so please place this print order in FinerWorks yourself.';
  else if (!ship) manualReason = 'Stripe did not collect a shipping address for this order.';

  // Claim the order before acting on it, so the webhook and the thank-you page never both do.
  if (!(await claim(stripe, pi))) return { state: 'in_progress' };

  if (manualReason) {
    await notify(`New order to handle: ${headline}`, `A new order was paid on avigailmeyerson.com.\n${manualReason}`, rows);
    await markHandled({ finerworks_lock: '', finerworks_note: manualReason.slice(0, 450) });
    return { state: 'done', manual: true, customer };
  }

  let sent;
  try {
    sent = await submitOrder({
      orderPo: pi.id,
      forceTest: isTest,
      recipient: recipientFrom(ship),
      items: items.map(it => ({ sku: skuFor(it.artwork, it.size, it.product), title: `${it.artwork} ${it.size}`, qty: it.qty })),
    });
  } catch (err) {
    // Tell Gail once; Stripe will keep retrying the webhook for up to 3 days.
    console.error(err);
    if (piMeta.finerworks_status !== 'failed') {
      await notify(
        `Action needed: print order not sent to FinerWorks (${headline})`,
        `A print order was paid for, but sending it to FinerWorks failed. The site will keep retrying automatically; if you don't get a "sent to FinerWorks" email soon, please place it in FinerWorks by hand.\n\nError: ${err.message}`,
        rows,
      );
    }
    await stripe.paymentIntents.update(pi.id, { metadata: { finerworks_status: 'failed', finerworks_lock: `failed-${Date.now()}`, finerworks_error: err.message.slice(0, 450) } });
    return { state: 'failed', customer };
  }

  // FinerWorks has the order: record it first, so no later call can send it again.
  const { orderId, testMode, shipping } = sent;
  await stripe.paymentIntents.update(pi.id, {
    metadata: { finerworks_order: orderId, finerworks_test: String(testMode), finerworks_status: 'handled', finerworks_lock: '' },
  });
  await notify(
    `${testMode ? '[TEST] ' : ''}Print order sent to FinerWorks: ${headline}`,
    testMode
      ? 'A print order was paid for and sent to FinerWorks in TEST MODE. It will NOT be printed. Set FINERWORKS_LIVE=true in Vercel to place real orders.'
      : 'A print order was paid for and automatically sent to FinerWorks for printing and shipping. Nothing for you to do.',
    [...rows, ['FinerWorks order', orderId],
      ['Shipping', shipping ? shipping.method + (shipping.rate != null ? ` ($${shipping.rate.toFixed(2)})` : '') : '']],
  );
  return { state: 'done', sent: true, test: testMode, customer };
}

module.exports = { fulfilSession, shippingOf, itemsOf };
