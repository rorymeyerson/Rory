const Stripe = require('stripe');
const { ORIGINALS, RESERVATION_MINUTES, originalStatus } = require('./_originals');
const SHOP = require('./_shop');
const { PRINT_SKUS, KESUBAH_SKUS } = require('./_finerworks');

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
};

// Prints that can go in the cart: the titles must match the site exactly.
const CATALOG = { watercolor: Object.keys(PRINT_SKUS), kesubah: Object.keys(KESUBAH_SKUS) };
const MAX_CART_LINES = 10;

// Cart checkout: several prints (portrait and kesubah prints, never originals) in one payment.
async function cartCheckout(req, res, rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length < 1 || rawItems.length > MAX_CART_LINES) {
    res.status(400).json({ error: `Your cart can hold 1–${MAX_CART_LINES} different prints.` });
    return;
  }
  const items = [];
  for (const raw of rawItems) {
    const product = raw && raw.product === 'kesubah' ? 'kesubah' : 'watercolor';
    const artwork = raw && typeof raw.artwork === 'string' ? raw.artwork.trim() : '';
    const size = raw && typeof raw.size === 'string' ? raw.size : '';
    const qty = Math.trunc(Number(raw && raw.quantity) || 0);
    const amount = PRICES[product][size];
    if (!CATALOG[product].includes(artwork) || !amount) {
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
    const session = await stripe.checkout.sessions.create({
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
      shipping_address_collection: { allowed_countries: SHOP.SHIP_COUNTRIES },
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
    });
    res.status(200).json({ url: session.url });
  } catch (err) {
    console.error('Stripe cart checkout error:', err);
    res.status(500).json({ error: 'Could not start checkout. Please try again shortly.' });
  }
}

// TEMPORARY: a hidden $1 test order (/test-print) that runs the whole order path,
// Stripe -> /api/stripe-webhook -> FinerWorks, for Chafetz Chaim 10 × 14.
// It is refused while FINERWORKS_LIVE is "true", so a $1 order can never be printed for real.
const TEST_PRINT = { artwork: 'Chafetz Chaim', size: '10 × 14', usd: 1 };

async function testCheckout(req, res) {
  if (process.env.FINERWORKS_LIVE === 'true') {
    res.status(403).json({ error: 'The $1 test order is switched off while live printing is on.' });
    return;
  }
  const origin = req.headers.origin || `https://${req.headers.host}`;
  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: {
            name: `TEST ORDER — ${TEST_PRINT.artwork} ${TEST_PRINT.size} print (FinerWorks test mode, not printed)`,
            description: 'Checks the order path from payment to FinerWorks. Nothing is printed or shipped.',
          },
          unit_amount: TEST_PRINT.usd * 100,
        },
        quantity: 1,
      }],
      adaptive_pricing: { enabled: false },
      shipping_address_collection: { allowed_countries: SHOP.SHIP_COUNTRIES },
      shipping_options: [{
        shipping_rate_data: {
          type: 'fixed_amount',
          display_name: 'No shipping charge (test order)',
          fixed_amount: { amount: 0, currency: 'usd' },
        },
      }],
      phone_number_collection: { enabled: true },
      success_url: `${origin}/test-print?order=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/test-print?order=cancelled`,
      metadata: { artwork: TEST_PRINT.artwork, size: TEST_PRINT.size, product: 'testprint', qty: '1' },
    });
    res.status(200).json({ url: session.url });
  } catch (err) {
    console.error('Stripe test checkout error:', err);
    res.status(500).json({ error: 'Could not start the test checkout.' });
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  if (req.body && req.body.items !== undefined) {
    await cartCheckout(req, res, req.body.items);
    return;
  }

  const { artwork, size, image, product = 'watercolor' } = req.body || {};
  if (product === 'testprint') {
    await testCheckout(req, res);
    return;
  }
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
  const amount = sizes[size];
  if (!amount) {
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

    const session = await stripe.checkout.sessions.create({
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
      shipping_address_collection: { allowed_countries: SHOP.SHIP_COUNTRIES },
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
    });

    res.status(200).json({ url: session.url });
  } catch (err) {
    console.error('Stripe checkout session error:', err);
    res.status(500).json({ error: 'Could not start checkout. Please try again shortly.' });
  }
};
