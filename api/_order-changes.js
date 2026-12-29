// Changes the owners can make to a print order from the orders page: hold, release, ask FinerWorks to
// cancel, or send a cancelled or failed print again. FinerWorks allows changes only until printing
// starts; after that, only their support team can help (https://finerworks.com/contact).
//
// Cancelling is a request: FinerWorks shows "Cancellation Request" and a person there confirms it.
// So a print can be sent again (say, to a corrected address) only after FinerWorks shows it as
// cancelled; sending it sooner could print and bill it twice.
// None of this refunds the customer: that is always done by hand in Stripe.
const { updateOrder, orderStatuses, submitOrder, recipientFrom, skuFor } = require('./_finerworks');
const { shippingOf, itemsOf } = require('./_fulfil');
const { stateOf } = require('./_shipping-email');
const ShipTo = require('../assets/ship-to');

const LOCK_MS = 2 * 60 * 1000;
const ACTIONS = ['hold', 'release', 'cancel', 'address'];
const stop = message => Object.assign(new Error(message), { say: message });

async function changeOrder(stripe, id, action, rawAddress) {
  if (!ACTIONS.includes(action)) throw stop('That change isn’t possible.');
  const [session] = (await stripe.checkout.sessions.list({ payment_intent: id, limit: 1, expand: ['data.payment_intent.latest_charge'] })).data;
  const pi = session && session.payment_intent;
  if (!pi || typeof pi !== 'object' || session.payment_status !== 'paid') throw stop('That order couldn’t be found.');
  const m = pi.metadata || {}, fw = m.finerworks_order || '';
  const save = metadata => stripe.paymentIntents.update(id, { metadata });

  if (!fw && !(action === 'address' && m.finerworks_status === 'failed')) throw stop('This order isn’t at FinerWorks, so there is nothing to change there.');
  if (Date.now() - Number(m.change_lock || 0) < LOCK_MS) throw stop('This order is being changed right now. Wait two minutes, then press Refresh.');

  // Always go by what FinerWorks says now, not by what the page showed.
  let cancelled = false, asked = false;
  if (fw) {
    const now = (await orderStatuses([fw])).get(fw);
    const state = now ? stateOf(now) : 'unknown';
    if (state === 'shipped' || state === 'delivered') throw stop('This print has already shipped, so it can’t be changed.');
    cancelled = state === 'cancelled';
    asked = !cancelled && (state === 'cancelling' || m.finerworks_cancelled === fw);
  }
  if (asked) throw stop('FinerWorks has been asked to cancel this print and hasn’t confirmed it yet.');
  if (fw && !cancelled && action === 'address') throw stop('Cancel this print first. You can send it again once FinerWorks confirms the cancellation.');
  if (cancelled && action !== 'address') throw stop('This order is already cancelled.');

  if (action !== 'address') {
    await updateOrder(fw, action === 'release' ? 'pending' : action);
    await save(action === 'cancel' ? { finerworks_cancelled: fw, finerworks_held: '' } : { finerworks_held: action === 'hold' ? fw : '' });
    return;
  }

  const problem = ShipTo.check(rawAddress);
  if (problem) throw stop(problem.message);
  const charge = pi.latest_charge;
  if (charge && charge.amount_refunded) throw stop('This order was refunded, so it can’t be sent again.');
  const { name, ...address } = ShipTo.clean(rawAddress);
  const shipTo = JSON.stringify({ name, address });
  if (shipTo.length > 500) throw stop('That address is too long.');
  const items = itemsOf(session).map(it => ({ sku: it.product === 'original' ? '' : skuFor(it.artwork, it.size, it.product), title: `${it.artwork} ${it.size}`, qty: it.qty }));
  if (items.some(it => !it.sku)) throw stop('This order can’t be printed automatically, so please place it in FinerWorks by hand.');

  await save({ change_lock: String(Date.now()) });
  let sent;
  try {
    sent = await submitOrder({
      orderPo: id, items, forceTest: m.finerworks_test === 'true',
      recipient: recipientFrom({ ...(shippingOf(session) || {}), name, address }),
    });
  } catch (err) {
    // The lock is left to run out by itself: if FinerWorks did get the order but its answer was lost,
    // a quick second try would print it twice.
    console.error(err);
    throw stop(`The new order may not have gone through. Look in FinerWorks before trying again. (${err.message})`);
  }
  await save({
    finerworks_order: sent.orderId, finerworks_test: String(sent.testMode), finerworks_status: 'handled', finerworks_error: '',
    finerworks_cancelled: '', finerworks_held: '', ship_to: shipTo, change_lock: '',
    ...(fw && { finerworks_previous: [m.finerworks_previous, fw].filter(Boolean).join(',').slice(-450) }),
  });
}

module.exports = { changeOrder };
