// The "it's on its way" email, with tracking. Sent once per order, to the buyer (hidden copy to Rory).
// /api/ship-check runs once a day (vercel.json) and the owner page runs it too, so it goes out soon
// after FinerWorks ships. "Sent" is saved on the Stripe payment (metadata shipped_email).
const { orderStatuses, isConfigured } = require('./_finerworks');
const { shippingOf, itemsOf } = require('./_fulfil');
const { SITE, FROM, REPLY_TO, COPY_TO, esc, greetingName, pictureOf } = require('./_customer-email');

const DAY = 24 * 60 * 60 * 1000;
const SINCE_DAYS = 60;

// Only "shipped" once there is a tracking number, or FinerWorks says Shipped with a date that has passed.
const past = d => Boolean(d) && new Date(d) < new Date();
function stateOf(s) {
  // "Cancellation Request" only means FinerWorks was asked; their team still has to confirm it.
  const asked = /cancel/i.test(s.label) && /request|pending/i.test(s.label);
  if (!asked && /cancel|void/i.test(s.label)) return 'cancelled';
  if (/\bdelivered\b/i.test(s.label) || (s.shipments.length && s.shipments.every(x => past(x.delivered)))) return 'delivered';
  if (s.shipments.some(x => x.number)) return 'shipped';
  return /\bshipped\b/i.test(s.label) && s.shipments.some(x => past(x.shipped)) ? 'shipped' : asked ? 'cancelling' : 'printing';
}

function buildShippingEmail({ session, items, ship, shipments }) {
  const who = greetingName((session.customer_details || {}).name);
  const count = items.reduce((n, it) => n + it.qty, 0);
  const noun = items.length === 1 && items[0].product === 'sample' ? (count > 1 ? 'samples' : 'sample') : count > 1 ? 'prints' : 'print';
  const verb = count > 1 ? 'are' : 'is';
  const subject = `Your ${noun} ${verb} on the way`;
  const hello = who ? `Dear ${who},` : 'Hello,';
  const a = (ship && ship.address) || {};
  const place = [a.city, a.state].filter(Boolean).join(', ');
  const buyer = ((session.customer_details || {}).name || '').trim().toLowerCase();
  const gift = ship && ship.name && buyer && ship.name.trim().toLowerCase() !== buyer;
  const news = `Good news: your ${noun} ${verb} finished and on the way${gift ? ` to ${ship.name}${place ? ` in ${place}` : ''}` : place ? ` to ${place}` : ''}.`;
  const care = `${count > 1 ? 'They may' : 'It may'} arrive rolled in a tube. Unroll ${count > 1 ? 'them' : 'it'} gently with clean, dry hands and let ${count > 1 ? 'them' : 'it'} rest flat before framing.`;
  const tracked = shipments.filter(s => s.number);
  const what = items.map(it => `${it.artwork}${it.size ? `, ${it.size} in` : ''}${it.qty > 1 ? ` × ${it.qty}` : ''}`);

  const text = [hello, '', news, '', ...what, '', ...tracked.map(s => `Tracking: ${s.number}${s.url ? `\n${s.url}` : ''}`), '', care, '',
    'If anything isn’t right when it arrives, reply to this email and I’ll take care of it.', '', 'With gratitude,', 'Avigail', '', SITE].join('\n');

  const serif = "font-family:Georgia,'Times New Roman',serif;font-weight:normal";
  const sans = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif";
  const body = `${sans};font-size:16px;line-height:26px;color:#271d19`;
  const small = `${sans};font-size:14px;line-height:22px;color:#6b5c54`;
  const button = s => `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 10px"><tr><td align="center" bgcolor="#271d19" style="border-radius:26px;mso-padding-alt:14px 30px"><a href="${esc(s.url)}" style="display:block;padding:14px 30px;${sans};font-size:16px;line-height:22px;font-weight:bold;color:#ffffff;text-decoration:none">Track your package</a></td></tr></table>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(subject)}</title>
<style>:root{color-scheme:light} @media (max-width:520px){.pad{padding-left:24px!important;padding-right:24px!important}.outer{padding:0!important}}</style></head>
<body style="margin:0;padding:0;background:#f5f0e8"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${esc(news)}${'&#847;&zwnj;&nbsp;'.repeat(50)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f5f0e8"><tr><td class="outer" align="center" style="padding:32px 12px">
<!--[if mso]><table role="presentation" width="580" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:580px;background:#ffffff">
  <tr><td class="pad" align="center" bgcolor="#fef6eb" style="background:#fef6eb;padding:32px 48px 28px"><a href="${SITE}" style="text-decoration:none"><img src="${SITE}/assets/email/logo.png" width="260" alt="Avigail Fine Art Studios" style="display:block;width:260px;max-width:100%;height:auto;border:0;${serif};font-size:28px;color:#8c6224"></a></td></tr>
  <tr><td class="pad" align="center" style="padding:34px 48px 0"><h1 style="${serif};margin:0;font-size:36px;line-height:42px;color:#271d19">It’s on the way</h1></td></tr>
  <tr><td class="pad" style="padding:22px 48px 26px;${body}"><p style="margin:0 0 16px">${esc(hello)}</p><p style="margin:0">${esc(news)}</p></td></tr>
  ${items.map(it => `<tr><td class="pad" align="center" style="padding:0 48px 24px">${pictureOf(it.artwork) ? `<img src="${pictureOf(it.artwork)}" width="${items.length === 1 ? 240 : 120}" alt="${esc(it.artwork)}" style="display:block;width:${items.length === 1 ? 240 : 120}px;max-width:100%;height:auto;border:0;margin:0 auto 14px">` : ''}<div style="${serif};font-size:22px;line-height:28px;color:#271d19">${esc(it.artwork)}</div><div style="${small}">${it.size ? `${esc(it.size)} in` : ''}${it.qty > 1 ? ` · Quantity: ${it.qty}` : ''}</div></td></tr>`).join('')}
  ${tracked.map(s => `<tr><td class="pad" align="center" style="padding:4px 48px 24px">${s.url ? button(s) : ''}<div style="${small}">${esc(s.carrier ? `${s.carrier} tracking` : 'Tracking')} number: <span style="color:#271d19">${esc(s.number)}</span></div></td></tr>`).join('')}
  <tr><td class="pad" style="padding:8px 48px 0"><div style="border-top:1px solid #d7cbbd;padding-top:24px;${body}"><p style="margin:0 0 16px">${care}</p><p style="margin:0 0 16px">If anything isn’t right when it arrives, reply to this email and I’ll take care of it.</p>
    <p style="margin:0">With gratitude,<br><span style="${serif};font-size:20px;line-height:30px">Avigail</span></p></div></td></tr>
  <tr><td class="pad" align="center" style="padding:30px 48px 38px;${small}"><a href="${SITE}" style="color:#315f78">avigailmeyerson.com</a></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
  return { subject, text, html };
}

async function sendShippingEmail(order) {
  const to = (order.session.customer_details || {}).email;
  if (!to || !process.env.RESEND_API_KEY) return false;
  const bcc = to.trim().toLowerCase() === COPY_TO ? undefined : [COPY_TO];
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `shipped-${order.session.id}` },
    body: JSON.stringify({ from: FROM, to: [to], bcc, reply_to: REPLY_TO, ...buildShippingEmail(order) }),
  });
  if (!r.ok) console.error('Shipping email failed:', r.status, await r.text());
  return r.ok;
}

// Emails every buyer whose print has shipped since the last check. sessions and statuses may be
// passed in by the owner page, which has just read them.
async function checkShipments(stripe, { sessions, statuses } = {}) {
  if (!isConfigured() || !process.env.RESEND_API_KEY) return 0;
  const since = Date.now() - SINCE_DAYS * DAY;
  if (!sessions) {
    sessions = [];
    for await (const s of stripe.checkout.sessions.list({ status: 'complete', limit: 100, created: { gte: Math.floor(since / 1000) }, expand: ['data.payment_intent.latest_charge'] })) sessions.push(s);
  }
  const waiting = sessions.filter(s => {
    const pi = s.payment_intent, m = (pi && pi.metadata) || {};
    const charge = pi && pi.latest_charge;
    return s.payment_status === 'paid' && s.created * 1000 > since && m.finerworks_order && m.finerworks_test !== 'true' && !m.shipped_email && !(charge && charge.refunded);
  });
  if (!waiting.length) return 0;
  statuses = statuses || await orderStatuses(waiting.map(s => s.payment_intent.metadata.finerworks_order));
  let sent = 0;
  for (const session of waiting) {
    const status = statuses.get(session.payment_intent.metadata.finerworks_order);
    if (!status) continue;
    const state = stateOf(status);
    let result = '';
    // Already delivered before we ever noticed: "on the way" would only confuse.
    if (state === 'delivered') result = 'skipped';
    else if (state === 'shipped') {
      try { if (await sendShippingEmail({ session, items: itemsOf(session), ship: shippingOf(session), shipments: status.shipments })) result = 'sent'; } catch (err) { console.error('Shipping email error:', err); }
    }
    if (!result) continue;
    if (result === 'sent') sent += 1;
    session.payment_intent.metadata.shipped_email = result;
    await stripe.paymentIntents.update(session.payment_intent.id, { metadata: { shipped_email: result } });
  }
  return sent;
}

module.exports = { checkShipments, buildShippingEmail, stateOf };
