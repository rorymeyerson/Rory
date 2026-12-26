const Stripe = require('stripe');
const { ORIGINALS, RESERVATION_MINUTES, originalStatus } = require('./_originals');
const SHOP = require('./_shop');
const { PRINT_SKUS, KESUBAH_SKUS, SAMPLE_SKUS } = require('./_finerworks');
const ShipTo = require('../assets/ship-to');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const PRICES = {
  watercolor: {
    '10 × 14': 79,
    '14 × 20': 129,
    '18 × 26': 199,
  },
  kesubah: {
    '12 × 18': 300,
  },
  // Sample kesubahs (scripts/build_samples.py; keep in step with PRICES in assets/cart.js)
  sample: {
    '12 × 16': 25,
  },
};

// Paintings whose prints cost something other than PRICES.watercolor (delete a line to go back
// to the normal price). Keep in step with SPECIAL_PRICES in assets/cart.js and index.html;
// the portrait pages and structured data read it from here (scripts/build_portraits.py).
const SPECIAL_PRICES = {};  // e.g. { 'Painting title': { '10 × 14': 60, '14 × 20': 99, '18 × 26': 150 } }
const priceFor = (product, artwork, size) =>
  ((product === 'watercolor' && SPECIAL_PRICES[artwork]) || PRICES[product])[size];

// Prints that can go in the cart: the titles must match the site exactly.
// Kesubahs are no longer sold as prints (Dec 15): they are painted to order through the commission form.
const CATALOG = { watercolor: Object.keys(PRINT_SKUS), kesubah: [], sample: Object.keys(SAMPLE_SKUS) };
// A painting listed in PRINT_SKUS / KESUBAH_SKUS is offered only in the sizes on its line.
const offersSize = (product, artwork, size) => {
  if (product === 'sample') return Boolean(SAMPLE_SKUS[artwork] && size in SAMPLE_SKUS[artwork]);
  const row = (product === 'kesubah' ? KESUBAH_SKUS : PRINT_SKUS)[artwork];
  return !row || Object.prototype.hasOwnProperty.call(row, size);
};
const MAX_CART_LINES = 10;

// The address step (assets/ship-to.js) sends ship: { name, line1, ... }. It is checked again here and
// saved on the payment. Without one (an old page still open in a browser), Stripe asks for it instead.
const asksStripe = { shipping_address_collection: { allowed_countries: SHOP.SHIP_COUNTRIES } };
function addressOf(ship) {
  if (!ship) return { params: asksStripe };
  const problem = ShipTo.check(ship);
  if (problem) return { problem };
  const { name, ...address } = ShipTo.clean(ship);
  return { params: { payment_intent_data: { shipping: { name, address } } } };
}
async function createSession(params, address) {
  const merge = extra => ({
    ...params, ...extra,
    ...((params.payment_intent_data || extra.payment_intent_data) && { payment_intent_data: { ...params.payment_intent_data, ...extra.payment_intent_data } }),
  });
  try {
    return await stripe.checkout.sessions.create(merge(address.params));
  } catch (err) {
    if (address.params === asksStripe || err.type !== 'StripeInvalidRequestError') throw err;
    // Never lose a sale over the address step: let Stripe collect the address instead.
    console.error('Checkout with a saved address was refused, asking on Stripe instead:', err.message);
    return stripe.checkout.sessions.create(merge(asksStripe));
  }
}

// Cart checkout: several prints (portrait and kesubah prints, never originals) in one payment.
async function cartCheckout(req, res, rawItems, address) {
  if (!Array.isArray(rawItems) || rawItems.length < 1 || rawItems.length > MAX_CART_LINES) {
    res.status(400).json({ error: `Your cart can hold 1–${MAX_CART_LINES} different prints.` });
    return;
  }
  const items = [];
  for (const raw of rawItems) {
    const product = raw && ['kesubah', 'sample'].includes(raw.product) ? raw.product : 'watercolor';
    const artwork = raw && typeof raw.artwork === 'string' ? raw.artwork.trim() : '';
    const size = raw && typeof raw.size === 'string' ? raw.size : '';
    const qty = Math.trunc(Number(raw && raw.quantity) || 0);
    const amount = priceFor(product, artwork, size);
    if (!CATALOG[product].includes(artwork) || !amount || !offersSize(product, artwork, size)) {
      res.status(400).json({ error: `“${artwork || 'An item'}” is not available in that size. Please remove it and add it again.` });
      return;
    }
    if (qty < 1 || qty > SHOP.MAX_QTY) {
      res.status(400).json({ error: `You can order up to ${SHOP.MAX_QTY} copies of each print.` });
      return;
    }
    const dupe = items.find(it => it.product === product && it.artwork === artwork && it.size === size);
    if (dupe) dupe.qty = Math.min(SHOP.MAX_QTY, dupe.qty + qty);
    else items.push({ product, artwork, size, qty, amount, image: raw.image });
  }

  const subtotal = items.reduce((sum, it) => sum + it.amount * it.qty, 0);
  const freeShipping = SHOP.FREE_SHIPPING_MIN_USD != null && subtotal >= SHOP.FREE_SHIPPING_MIN_USD;
  const shippingUsd = freeShipping ? 0 : SHOP.SHIPPING_USD;
  const delivery = SHOP.DELIVERY_DAYS
    ? { minimum: { unit: 'business_day', value: SHOP.DELIVERY_DAYS.min }, maximum: { unit: 'business_day', value: SHOP.DELIVERY_DAYS.max } }
    : undefined;
  const origin = req.headers.origin || `https://${req.headers.host}`;

  // Read by /api/stripe-webhook: one key per cart line (Stripe allows 500 characters per value).
  const metadata = {
    cart: String(items.length),
    artwork: (items.length > 1 ? `${items[0].artwork} + ${items.length - 1} more` : items[0].artwork).slice(0, 450),
  };
  items.forEach((it, i) => { metadata[`item_${i}`] = JSON.stringify([it.artwork, it.size, it.product, it.qty]).slice(0, 490); });

  try {
    const session = await createSession({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: items.map(it => ({
        price_data: {
          currency: 'usd',
          product_data: {
            name: `${it.artwork} — ${it.size} ${it.product === 'kesubah' ? 'kesubah print' : 'print'}`,
            description: [`${it.size} in`, SHOP.PRINT_DETAILS].filter(Boolean).join(' · '),
            images: typeof it.image === 'string' && it.image.startsWith('http') ? [it.image] : undefined,
          },
          unit_amount: it.amount * 100,
        },
        quantity: it.qty,
      })),
      adaptive_pricing: { enabled: false },
      shipping_options: [
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            display_name: shippingUsd ? 'Shipping (US & Canada)' : 'Free shipping (US & Canada)',
            fixed_amount: { amount: shippingUsd * 100, currency: 'usd' },
            ...(delivery && { delivery_estimate: delivery }),
          },
        },
      ],
      phone_number_collection: { enabled: true },
      success_url: `${origin}/cart?order=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/cart`,
      metadata,
    }, address);
    res.status(200).json({ url: session.url });
  } catch (err) {
    console.error('Stripe cart checkout error:', err);
    res.status(500).json({ error: 'Could not start checkout. Please try again shortly.' });
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const address = addressOf((req.body || {}).ship);
  if (address.problem) {
    res.status(400).json({ error: address.problem.message, address: true });
    return;
  }
  if (req.body && req.body.items !== undefined) {
    await cartCheckout(req, res, req.body.items, address);
    return;
  }

  const { artwork, size, image, product = 'watercolor' } = req.body || {};
  const qty = Math.trunc(Number((req.body || {}).quantity) || 1);
  const isOriginal = product === 'original';
  const sizes = isOriginal ? { Original: ORIGINALS[artwork] } : PRICES[product];
  if (!sizes) {
    res.status(400).json({ error: 'Invalid product.' });
    return;
  }

  if (typeof artwork !== 'string' || !artwork.trim()) {
    res.status(400).json({ error: 'Missing artwork.' });
    return;
  }
  const amount = isOriginal ? sizes[size] : priceFor(product, artwork.trim(), size);
  if (!amount || (!isOriginal && !offersSize(product, artwork.trim(), size))) {
    res.status(400).json({ error: isOriginal ? 'This original is not available.' : 'Invalid print size.' });
    return;
  }

  if (qty < 1 || qty > SHOP.MAX_QTY || (isOriginal && qty !== 1)) {
    res.status(400).json({ error: 'Invalid quantity.' });
    return;
  }

  // What Stripe shows under the item name in the order summary.
  const details = isOriginal
    ? 'One-of-a-kind original watercolor, painted by hand.'
    : [`${size} in`, SHOP.PRINT_DETAILS].filter(Boolean).join(' · ');
  const delivery = SHOP.DELIVERY_DAYS
    ? { minimum: { unit: 'business_day', value: SHOP.DELIVERY_DAYS.min }, maximum: { unit: 'business_day', value: SHOP.DELIVERY_DAYS.max } }
    : undefined;

  // Flat-rate shipping, free once the items come to FREE_SHIPPING_MIN_USD or more.
  const subtotal = amount * qty;
  const freeShipping = SHOP.FREE_SHIPPING_MIN_USD != null && subtotal >= SHOP.FREE_SHIPPING_MIN_USD;
  const shippingUsd = freeShipping ? 0 : SHOP.SHIPPING_USD;

  const origin = req.headers.origin || `https://${req.headers.host}`;
  // An original's own page (/originals/<name>) asks to come back to itself after checkout.
  const rp = (req.body || {}).return_path;
  const back = isOriginal && typeof rp === 'string' && /^\/originals\/[a-z0-9-]+$/.test(rp) ? rp : '/';
  const imageUrl = typeof image === 'string' && image.startsWith('http') ? image : undefined;

  try {
    if (isOriginal) {
      // Only one buyer can ever pay for an original.
      const status = await originalStatus(stripe, artwork);
      if (status === 'sold') {
        res.status(409).json({ error: 'Sorry, this original painting has already been sold.', sold: true });
        return;
      }
      if (status === 'reserved') {
        res.status(409).json({ error: 'Someone is checking out with this painting right now. If they don’t complete the purchase, it will be available again within 30 minutes.' });
        return;
      }
    }

    const session = await createSession({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: isOriginal
                ? `${artwork} — original watercolor painting`
                : `${artwork} — ${size} ${product === 'kesubah' ? 'kesubah print' : 'print'}`,
              description: details,
              images: imageUrl ? [imageUrl] : undefined,
            },
            unit_amount: amount * 100,
          },
          quantity: qty,
        },
      ],
      // Charge and display in US dollars for everyone. (Adaptive Pricing would
      // otherwise show visitors abroad a converted price, e.g. shekels from Israel.)
      adaptive_pricing: { enabled: false },
      shipping_options: [
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            display_name: shippingUsd ? 'Shipping (US & Canada)' : 'Free shipping (US & Canada)',
            fixed_amount: { amount: shippingUsd * 100, currency: 'usd' },
            ...(delivery && { delivery_estimate: delivery }),
          },
        },
      ],
      phone_number_collection: { enabled: true },
      success_url: `${origin}${back}?order=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}${back}?order=cancelled&cs={CHECKOUT_SESSION_ID}`,
      // Read by /api/stripe-webhook to send the print to FinerWorks.
      metadata: { artwork: artwork.slice(0, 450), size, product, qty: String(qty), ...(isOriginal && { original: artwork }) },
      ...(isOriginal && {
        payment_intent_data: { metadata: { original: artwork } },
        expires_at: Math.floor(Date.now() / 1000) + RESERVATION_MINUTES * 60 + 60,
      }),
    }, address);

    res.status(200).json({ url: session.url });
  } catch (err) {
    console.error('Stripe checkout session error:', err);
    res.status(500).json({ error: 'Could not start checkout. Please try again shortly.' });
  }
};
