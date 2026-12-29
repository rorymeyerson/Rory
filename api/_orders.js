// Puts each order together for the owner page: the sale from Stripe, printing and cost from FinerWorks.
// There is no database; both are read fresh each time.
const { orderStatuses, orderTotals, isConfigured } = require('./_finerworks');
const { shippingOf, itemsOf } = require('./_fulfil');
const { stateOf, checkShipments } = require('./_shipping-email');
const ShipTo = require('../assets/ship-to');

const MAX_ORDERS = 300;
const LATE_DAYS = 9;  // calendar days without shipping before an order is flagged
const DAY = 24 * 60 * 60 * 1000;

async function readOrders(stripe) {
  const sessions = [];
  for await (const s of stripe.checkout.sessions.list({ status: 'complete', limit: 100, expand: ['data.payment_intent.latest_charge.balance_transaction'] })) {
    if (s.payment_status === 'paid' && s.payment_intent && typeof s.payment_intent === 'object') sessions.push(s);
    if (sessions.length >= MAX_ORDERS) break;
  }
  const ids = sessions.map(s => s.payment_intent.metadata.finerworks_order).filter(Boolean);
  const notes = [];
  let statuses = new Map(), totals = new Map();
  if (ids.length && isConfigured()) {
    const [a, b] = await Promise.allSettled([orderStatuses(ids), orderTotals(ids)]);
    if (a.status === 'fulfilled') statuses = a.value; else { console.error(a.reason); notes.push('FinerWorks didn’t answer, so print status may be missing.'); }
    if (b.status === 'fulfilled') totals = b.value; else { console.error(b.reason); notes.push('FinerWorks costs couldn’t be read, so profit is missing.'); }
  }
  if (statuses.size) {
    try { await checkShipments(stripe, { sessions, statuses }); } catch (err) { console.error('Shipment check failed:', err); }
  }
  return { orders: sessions.map(s => describe(s, statuses, totals)), notes, capped: sessions.length >= MAX_ORDERS };
}

function describe(session, statuses, totals) {
  const pi = session.payment_intent, m = pi.metadata || {};
  const charge = pi.latest_charge && typeof pi.latest_charge === 'object' ? pi.latest_charge : {};
  const items = itemsOf(session), ship = shippingOf(session), cust = session.customer_details || {};
  const fw = m.finerworks_order || '', status = statuses.get(fw);
  const paid = (session.amount_total || 0) / 100, refunded = (charge.amount_refunded || 0) / 100;
  const fee = charge.balance_transaction && typeof charge.balance_transaction === 'object' ? charge.balance_transaction.fee / 100 : null;
  const test = m.finerworks_test === 'true';

  let state = 'yours';                                   // Avigail or Rory handles it
  if (fw) state = status ? stateOf(status) : m.shipped_email === 'sent' ? 'shipped' : 'unknown';
  else if (m.finerworks_status === 'failed') state = 'failed';
  else if (m.finerworks_status !== 'handled') state = 'sending';
  if (m.owner_done && (state === 'yours' || state === 'failed')) state = 'finished';
  if (fw && m.finerworks_cancelled === fw && /printing|unknown/.test(state)) state = 'cancelling';  // asked, not confirmed
  const held = state === 'printing' && m.finerworks_held === fw;
  const stillPrinting = /printing|unknown/.test(state);  // a refund doesn't stop FinerWorks
  if (refunded && refunded >= paid) state = 'refunded';

  const original = items.every(i => i.product === 'original');  // nothing to print; your own shipping isn't known here
  const cost = state === 'cancelled' || test || original ? 0 : fw ? (totals.has(fw) ? totals.get(fw) : null) : state === 'refunded' ? 0 : null;
  const a = (ship && ship.address) || {};
  const flags = [];
  const flag = (id, title, text) => { if (!String(m.owner_dismissed || '').split(',').includes(id)) flags.push({ id, title, text }); };
  if (state === 'failed') flag('failed', 'This print didn’t go to FinerWorks', String(m.finerworks_error || 'FinerWorks refused the order.'));
  if (state === 'sending' && Date.now() - session.created * 1000 > 15 * 60 * 1000) flag('stuck', 'This order never reached FinerWorks', 'It was paid, but nothing has been sent to print yet.');
  if (state === 'yours') flag('yours', items.some(i => i.product === 'original') ? 'Pack and ship this original' : 'This order needs you', items.some(i => i.product === 'original') ? 'Originals ship from Avigail, not FinerWorks.' : String(m.finerworks_note || 'It couldn’t be printed automatically.'));
  if (state === 'cancelled') flag('cancelled', 'This print was cancelled', 'The customer has paid. Refund them in Stripe, or send the print again.');
  if (state === 'printing' && status && !test) {
    const wrong = a.line1 && ShipTo.regionProblem(a);
    if (wrong) flag('address', 'Check this address', `${wrong.message} Ask the customer which is right, then have FinerWorks fix it before it ships.`);
    if (Date.now() - session.created * 1000 > LATE_DAYS * DAY) flag('late', 'This print is late', `It was ordered ${Math.floor((Date.now() - session.created * 1000) / DAY)} days ago and hasn’t shipped.`);
  }
  return {
    id: pi.id, number: fw || pi.id.slice(-6).toUpperCase(), printer: fw, test,
    date: session.created * 1000, state, printerSays: status ? status.label : '',
    customer: cust.name || (ship && ship.name) || '', email: cust.email || '', phone: cust.phone || '',
    to: ship ? { name: ship.name, line1: a.line1, line2: a.line2, city: a.city, state: a.state, zip: a.postal_code, country: a.country } : null,
    items: items.map(i => ({ artwork: i.artwork, size: i.size, product: i.product, qty: i.qty })),
    paid, refunded, fee, cost, profit: cost == null || fee == null ? null : Math.round((paid - refunded - fee - cost) * 100) / 100,
    tracking: status ? status.shipments.filter(s => s.number) : [],
    held, can: test || original ? [] : fw && stillPrinting ? [held ? 'release' : 'hold', 'cancel'] : !refunded && (state === 'cancelled' || state === 'failed') ? ['address'] : [],
    original, thanked: m.customer_email === 'sent', shippedEmail: m.shipped_email === 'sent', flags,
  };
}

// Clears a reminder: marks an order you handle yourself as finished, or dismisses a flag.
async function clearFlag(stripe, id, flag) {
  const pi = await stripe.paymentIntents.retrieve(id);
  const m = pi.metadata || {};
  // A failed print marked finished was placed by hand: also stop the site from ever sending it itself.
  const metadata = flag === 'yours' || flag === 'failed' ? { owner_done: new Date().toISOString().slice(0, 10), ...(flag === 'failed' && { finerworks_status: 'handled' }) }
    : { owner_dismissed: [...new Set([...String(m.owner_dismissed || '').split(',').filter(Boolean), flag])].join(',') };
  await stripe.paymentIntents.update(id, { metadata });
}

module.exports = { readOrders, clearFlag, describe };
