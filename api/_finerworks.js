// FinerWorks print fulfillment: settings and the API call that places an order.
// API docs: https://api.finerworks.com/Help  (POST /v3/submit_orders_v2)
//
// Environment variables (Vercel → Settings → Environment Variables):
//   FINERWORKS_WEB_API_KEY  - from finerworks.com → My Account → Web API
//   FINERWORKS_APP_KEY      - application key issued by FinerWorks
//   FINERWORKS_LIVE         - set to "true" to place REAL orders. Anything else
//                             (or unset) sends orders in test mode: FinerWorks
//                             checks them but does not print, ship or bill them.
//   FINERWORKS_SHIPPING     - optional: a shipping method code to use for every order.
//                             Leave it unset to use the cheapest option FinerWorks offers
//                             for each order and address (asked for just before ordering).

// Which FinerWorks product to print for each print sold on the site
// (watercolor portrait prints in PRINT_SKUS, kesubah prints in KESUBAH_SKUS).
// Each print size of each painting is a product in Gail's FinerWorks
// "virtual inventory" (upload the hi-res image there, create the print sizes,
// and copy each product's SKU here). Titles and sizes must match the site exactly.
// A blank SKU means that print is NOT sent automatically; Gail gets an email
// with the order details instead, so she can place it by hand.
// A size left out of a painting's line is not offered for that painting at all:
// the site does not show it and checkout refuses it.
const PRINT_SKUS = {
  'Chafetz Chaim': { '10 × 14': 'AP108179P715513', '14 × 20': 'AP108179P715517', '18 × 26': 'AP108179P715501' },
  'Nesivos Shalom': { '10 × 14': 'AP108179P715510', '14 × 20': 'AP108179P715518', '18 × 26': 'AP108179P715514' },
  'Rabbi Lopiansky': { '10 × 14': 'AP108179P715511', '14 × 20': 'AP108179P715515', '18 × 26': 'AP108179P715516' },
  'Rabbi Dessler': { '10 × 14': 'AP108179P715503', '14 × 20': 'AP108179P715508', '18 × 26': 'AP108179P715506' },
  // Rabbi Jaeger: all three sizes again (Dec 15), at Rory's request. His photo (1263 × 1744) is
  // low-resolution for 14 × 20 and 18 × 26; upload a sharper photo to FinerWorks for those.
  'Rabbi Jaeger': { '10 × 14': 'AP108179P715530', '14 × 20': 'AP108179P715531', '18 × 26': 'AP108179P715532' },
  'Rabbi Shmuelevitz': { '10 × 14': 'AP108179P715528', '14 × 20': 'AP108179P715529', '18 × 26': 'AP108179P715527' },
  'Rabbi Moshe Feinstein': { '10 × 14': 'AP108179P715512', '14 × 20': 'AP108179P715519', '18 × 26': 'AP108179P715502' },
  'Chazon Ish': { '10 × 14': 'AP108179P715505', '14 × 20': 'AP108179P715504', '18 × 26': 'AP108179P715507' },
};

const KESUBAH_SKUS = {
  'River in the Valley': { '12 × 18': '' },
  'River Rocks': { '12 × 18': '' },
  'Canopy of Trees': { '12 × 18': '' },
};

// Sample kesubahs (page: /samples/<name>). Each is one size.
// While the SKU is blank, a paid order is emailed to Avigail and Rory instead of being printed.
const SAMPLE_SKUS = {
  'Sample Kesubah': { '12 × 16': 'AP108179P717857' },
};
const SKUS = { watercolor: PRINT_SKUS, kesubah: KESUBAH_SKUS, sample: SAMPLE_SKUS };

const API_URL = 'https://v2.api.finerworks.com/v3/submit_orders_v2';
const SHIPPING_URL = 'https://v2.api.finerworks.com/v3/list_shipping_options_multiple';
// Used only if FinerWorks can't list the options for an order (the code the site always used before).
const FALLBACK_SHIPPING = 'SD';

const isLive = () => process.env.FINERWORKS_LIVE === 'true';
const isConfigured = () => Boolean(process.env.FINERWORKS_WEB_API_KEY && process.env.FINERWORKS_APP_KEY);
const skuFor = (artwork, size, product = 'watercolor') =>
  (((SKUS[product] || PRINT_SKUS)[artwork] || {})[size] || '').trim();

const cut = (value, max) => String(value || '').trim().slice(0, max);

// Turn a Stripe shipping address into a FinerWorks recipient.
function recipientFrom({ name, address, phone, email }) {
  const parts = cut(name, 101).split(/\s+/).filter(Boolean);
  const first = parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0] || 'Customer';
  const last = parts.length > 1 ? parts[parts.length - 1] : '-';
  const us = address.country === 'US';
  return {
    first_name: cut(first, 50),
    last_name: cut(last, 50),
    address_1: cut(address.line1, 100),
    address_2: cut(address.line2, 100) || null,
    city: cut(address.city, 50),
    state_code: us ? cut(address.state, 2).toUpperCase() : null,
    province: us ? null : cut(address.state, 50) || null,
    zip_postal_code: cut(address.postal_code, 10),
    country_code: cut(address.country, 2).toUpperCase(),
    phone: cut(phone, 50) || null,
    email: cut(email, 50) || null,
  };
}

// Places one order (one shipment). Pass either a single print (sku, title, qty) or
// items: [{ sku, title, qty }] for a cart. Resolves to { orderId, testMode } or throws
// with FinerWorks' message.
const apiHeaders = () => ({
  'Content-Type': 'application/json',
  web_api_key: process.env.FINERWORKS_WEB_API_KEY,
  app_key: process.env.FINERWORKS_APP_KEY,
});

// Asks FinerWorks for the shipping options for this order and address, and returns the
// cheapest one as { code, method, rate }, or null if they can't be listed. Places no order.
async function cheapestShipping(order) {
  try {
    const response = await fetch(SHIPPING_URL, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({ orders: [order] }),
    });
    const data = await response.json();
    const options = (((data.orders || [])[0] || {}).options || [])
      .filter(o => o && o.shipping_code && Number.isFinite(Number(o.rate)));
    if (!response.ok || !options.length) {
      console.error('FinerWorks shipping options unavailable:', (data.status && data.status.message) || `HTTP ${response.status}`);
      return null;
    }
    const best = options.reduce((a, b) => (Number(b.rate) < Number(a.rate) ? b : a));
    return { code: best.shipping_code, method: best.shipping_method || best.shipping_code, rate: Number(best.rate) };
  } catch (err) {
    console.error('FinerWorks shipping options lookup failed:', err);
    return null;
  }
}

async function submitOrder({ orderPo, recipient, sku, title, qty = 1, items, forceTest = false }) {
  const testMode = forceTest || !isLive();
  const list = items && items.length ? items : [{ sku, title, qty }];
  const order = {
    order_po: cut(orderPo, 50),
    recipient,
    order_items: list.map((it, i) => ({
      product_order_po: cut(list.length > 1 ? `${orderPo}-${i + 1}` : orderPo, 50),
      product_qty: it.qty || 1,
      product_sku: it.sku,
      product_title: cut(it.title, 50),
    })),
    shipping_code: FALLBACK_SHIPPING,
    test_mode: testMode,
    source: 'avigailmeyerson.com',
  };

  // Shipping: the override if one is set, otherwise the cheapest option for this order.
  let shipping = process.env.FINERWORKS_SHIPPING
    ? { code: process.env.FINERWORKS_SHIPPING, method: process.env.FINERWORKS_SHIPPING, rate: null }
    : await cheapestShipping(order);
  if (!shipping) shipping = { code: FALLBACK_SHIPPING, method: `${FALLBACK_SHIPPING} (options could not be listed)`, rate: null };
  order.shipping_code = shipping.code;

  const body = { orders: [order], validate_only: false };

  const response = await fetch(API_URL, {
    method: 'POST',
    headers: apiHeaders(),
    body: JSON.stringify(body),
  });

  const text = await response.text();
  let data = {};
  try { data = JSON.parse(text); } catch (e) { /* not JSON */ }
  const status = data.status || {};
  const placed = (data.orders || [])[0] || {};
  if (!response.ok || status.success === false || !(placed.order_id || placed.order_confirmation_id)) {
    const why = status.message || (data.debug && JSON.stringify(data.debug)) || text.slice(0, 300) || `HTTP ${response.status}`;
    throw new Error(`FinerWorks rejected the order: ${why}`);
  }
  return { orderId: String(placed.order_id || placed.order_confirmation_id), testMode, shipping };
}

// Production status and tracking for orders already placed: Map of FinerWorks order id ->
// { label, processing, shipments: [{ number, url, carrier, shipped, eta, delivered }] }.
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
async function post(path, body) {
  const response = await fetch(`https://v2.api.finerworks.com/v3/${path}`, {
    method: 'POST', headers: apiHeaders(), body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || (data.status && data.status.success === false)) {
    throw new Error(`FinerWorks ${path}: ${(data.status && data.status.message) || `HTTP ${response.status}`}`);
  }
  return data;
}
async function orderStatuses(orderIds) {
  const found = new Map();
  for (const ids of chunks(orderIds.map(Number).filter(Boolean), 25)) {
    const data = await post('fetch_order_status', { order_pos: null, order_ids: ids, account_key: null });
    for (const o of data.orders || []) {
      found.set(String(o.order_id), {
        label: String(o.order_status_label || ''),
        processing: Boolean(o.processing),
        shipments: (o.shipments || []).filter(Boolean).map(s => ({
          number: String(s.tracking_number || ''),
          url: /^https?:\/\//i.test(s.tracking_url || '') ? s.tracking_url : '',
          carrier: String(s.carrier || ''),
          shipped: s.shipment_date || null, eta: s.eta_date || null, delivered: s.delivery_date || null,
        })),
      });
    }
  }
  return found;
}
// Changes an order that isn't in production yet. command: 'hold', 'pending' (release) or 'cancel'.
// Resolves only if FinerWorks clearly says it worked; err.say is safe to show on the orders page.
async function updateOrder(orderId, command) {
  const response = await fetch('https://v2.api.finerworks.com/v3/update_order', {
    method: 'PUT', headers: apiHeaders(), signal: AbortSignal.timeout(20000),
    body: JSON.stringify({ order_id: Number(orderId), update_command: command, account_key: null }),
  });
  const data = await response.json().catch(() => ({}));
  const status = data.status && typeof data.status === 'object' ? data.status : data;
  if (!response.ok || status.success !== true) {
    const why = status.message || `HTTP ${response.status}`;
    throw Object.assign(new Error(`FinerWorks update_order ${orderId} ${command}: ${why}`), {
      say: `FinerWorks didn’t make the change: ${String(why).slice(0, 200)} If printing has started, contact their support team.`,
    });
  }
}
// What FinerWorks charged for each order: Map of FinerWorks order id -> dollars.
async function orderTotals(orderIds) {
  const found = new Map();
  for (const ids of chunks(orderIds.map(Number).filter(Boolean), 25)) {
    const data = await post('list_orders', { order_ids: ids, per_page: 25, page_number: 1, show_cancelled: true });
    for (const o of data.orders || []) if (Number(o.total) > 0) found.set(String(o.order_id), Number(o.total));
  }
  return found;
}

module.exports = { updateOrder, orderStatuses, orderTotals, PRINT_SKUS, KESUBAH_SKUS, SAMPLE_SKUS, isLive, isConfigured, skuFor, recipientFrom, submitOrder };
