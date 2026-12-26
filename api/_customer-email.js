// The thank-you email a customer gets as soon as an order is paid (called by api/_fulfil.js).
// It thanks them, shows what they bought and where it ships, and offers 10% off a commission.
//
// Sent through Resend from orders@avigailmeyerson.com; replies go to Avigail (ORDERS_REPLY_TO
// overrides that). Pictures are in assets/email/ (scripts/build_email_images.py).
const SITE = 'https://www.avigailmeyerson.com';
const FROM = process.env.ORDERS_FROM_CUSTOMER || 'Art by Avigail <orders@avigailmeyerson.com>';
const REPLY_TO = process.env.ORDERS_REPLY_TO || 'meyersonavigail@gmail.com';

// Gets a hidden copy (bcc) of every customer email. Customers can't see it.
const COPY_TO = 'rorymeyerson@gmail.com';

// The thank-you offer. Avigail applies it by hand when a customer mentions the code.
const OFFER = { percent: 10, code: 'THANKYOU10' };
const DELIVERY = '5–7 business days';  // as on /shipping-returns

// Paintings with a picture in assets/email/ (the file name is the title in lower case with dashes).
const ART = ['Chafetz Chaim', 'Nesivos Shalom', 'Rabbi Lopiansky', 'Rabbi Dessler', 'Rabbi Jaeger', 'Rabbi Shmuelevitz',
  'Rabbi Moshe Feinstein', 'Chazon Ish', 'Rav Chaim Kanievsky', 'Stories of Our Mountain', 'Sample Kesubah'];
const pictureOf = title => (ART.includes(title) ? `${SITE}/assets/email/${title.toLowerCase().replace(/ /g, '-')}.jpg` : null);

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const usd = cents => `$${((cents || 0) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;

// "Sarah Cohen" -> "Sarah"; "Rabbi Avi Cohen" stays whole.
function greetingName(name) {
  const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const first = clean.split(' ')[0];
  if (!first || first.length < 2 || /^(rabbi|rav|reb|rebbetzin|r|mr|mrs|ms|miss|dr|prof)\.?$/i.test(first) || /\.$/.test(first)) return clean;
  return first === first.toUpperCase() || first === first.toLowerCase() ? first[0].toUpperCase() + first.slice(1).toLowerCase() : first;
}

// items: [{ artwork, size, product, qty }], ship: { name, address } or null.
function buildCustomerEmail({ session, items, ship }) {
  const who = greetingName((session.customer_details || {}).name);
  const hasOriginal = items.some(it => it.product === 'original');
  const count = items.reduce((n, it) => n + it.qty, 0);
  const piece = hasOriginal ? 'painting' : count > 1 ? 'prints' : 'print';
  const describe = it => (it.product === 'original' ? 'One-of-a-kind original painting' : it.product === 'sample' ? `Sample kesubah print, ${it.size} in, unframed` : `Fine-art print, ${it.size} in, unframed`);
  const total = session.amount_total || 0;
  const shipping = (session.total_details || {}).amount_shipping || 0;
  const subtotal = session.amount_subtotal == null ? total - shipping : session.amount_subtotal;
  const a = (ship && ship.address) || {};
  const address = ship ? [ship.name, a.line1, a.line2, [a.city, [a.state, a.postal_code].filter(Boolean).join(' ')].filter(Boolean).join(', '),
    { US: 'United States', CA: 'Canada' }[a.country] || a.country].filter(Boolean) : [];

  const hello = who ? `Dear ${who},` : 'Hello,';
  const thanks = `Thank you so much for your order. It means a great deal to me that you chose my art, and I hope it brings light and inspiration wherever it hangs.`;
  const next = hasOriginal
    ? 'I’ll be in touch personally about getting your original painting safely to you.'
    : `Your ${piece} ${count > 1 ? 'are' : 'is'} being made to order, then should arrive in ${DELIVERY}.`;
  // Prints go to the printer right away, so don't promise that an address can still be changed.
  const check = hasOriginal
    ? 'Please check your address. If anything needs fixing, just reply to this email before your painting ships.'
    : 'Please check your address. If anything is wrong, reply to this email right away and I’ll do my best to correct it before your order ships.';
  const offerTitle = `${OFFER.percent}% off a commissioned painting`;
  const offerText = 'A portrait of someone you love, a custom kesubah, a place close to your heart: I’d be honored to paint it for you. To use your gift, include this code in the “Tell us about your idea” box, or just reply to this email.';
  const guarantee = 'If you’re not happy with your print, you get 100% of your money back.';

  const subject = who ? `Thank you for your order, ${who}` : 'Thank you for your order';

  const text = [
    'AVIGAIL FINE ART STUDIOS', '', hello, '', thanks, '', next, '', 'With gratitude,', 'Avigail', '',
    'YOUR ORDER', ...items.map(it => `${it.artwork}: ${describe(it)}${it.qty > 1 ? ` × ${it.qty}` : ''}`),
    `Subtotal: ${usd(subtotal)}`, `Shipping: ${shipping ? usd(shipping) : 'Free'}`, `Total paid: ${usd(total)}`, '',
    ...(address.length ? ['SHIPPING TO', ...address, '', check, ''] : []),
    `A THANK-YOU GIFT: ${offerTitle}`, offerText, `Code: ${OFFER.code}`, `${SITE}/commissions`, '',
    ...(hasOriginal ? [] : [`100% satisfaction guarantee. ${guarantee}`, '']),
    `Questions? Reply to this email, or call or WhatsApp +1 848 373 6066.`, SITE,
  ].join('\n');

  const serif = "font-family:Georgia,'Times New Roman',serif;font-weight:normal";
  const sans = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif";
  const label = `${sans};font-size:12px;line-height:18px;letter-spacing:2px;text-transform:uppercase;font-weight:bold;color:#8c6224`;
  const body = `${sans};font-size:16px;line-height:26px;color:#271d19`;
  const small = `${sans};font-size:14px;line-height:22px;color:#6b5c54`;

  const picture = (it, width) => {
    const src = pictureOf(it.artwork);
    return src ? `<img src="${src}" width="${width}" alt="${esc(it.artwork)}, painted by Avigail" style="display:block;width:${width}px;max-width:100%;height:auto;border:0">` : '';
  };
  const single = items.length === 1;
  const itemsHtml = single
    ? `<tr><td align="center" style="padding:0 0 18px">${picture(items[0], 280)}</td></tr>
       <tr><td align="center" style="padding:0 0 24px"><div style="${serif};font-size:24px;line-height:30px;color:#271d19">${esc(items[0].artwork)}</div>
         <div style="${small};padding-top:4px">${esc(describe(items[0]))}${items[0].qty > 1 ? `<br>Quantity: ${items[0].qty}` : ''}</div></td></tr>`
    : items.map(it => `<tr><td style="padding:0 0 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
         <td width="92" valign="middle">${picture(it, 92)}</td>
         <td valign="middle" style="padding-left:20px"><div style="${serif};font-size:20px;line-height:26px;color:#271d19">${esc(it.artwork)}</div>
           <div style="${small}">${esc(describe(it))}${it.qty > 1 ? `<br>Quantity: ${it.qty}` : ''}</div></td></tr></table></td></tr>`).join('');
  const line = (k, v, bold) => `<tr><td style="${bold ? body + ';font-weight:bold' : small};padding:${bold ? '10px 0 0' : '3px 0'}">${k}</td>
         <td align="right" style="${bold ? body + ';font-weight:bold' : small};padding:${bold ? '10px 0 0' : '3px 0'}">${v}</td></tr>`;

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(subject)}</title>
<style>:root{color-scheme:light} @media (max-width:520px){.pad{padding-left:24px!important;padding-right:24px!important}.outer{padding:0!important}}</style></head>
<body style="margin:0;padding:0;background:#f5f0e8">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">Your order is confirmed, and there’s a small thank-you gift inside.${'&#847;&zwnj;&nbsp;'.repeat(60)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f5f0e8"><tr><td class="outer" align="center" style="padding:32px 12px">
<!--[if mso]><table role="presentation" width="580" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:580px;background:#ffffff">

  <tr><td class="pad" align="center" bgcolor="#fef6eb" style="background:#fef6eb;padding:32px 48px 28px">
    <a href="${SITE}" style="text-decoration:none"><img src="${SITE}/assets/email/logo.png" width="300" alt="Avigail Fine Art Studios" style="display:block;width:300px;max-width:100%;height:auto;border:0;${serif};font-size:28px;color:#8c6224"></a></td></tr>

  <tr><td class="pad" align="center" style="padding:30px 48px 0"><h1 style="${serif};margin:0;font-size:36px;line-height:42px;color:#271d19">Thank you</h1></td></tr>
  <tr><td class="pad" style="padding:22px 48px 36px;${body}">
    <p style="margin:0 0 16px">${esc(hello)}</p><p style="margin:0 0 16px">${thanks}</p><p style="margin:0 0 16px">${next}</p>
    <p style="margin:0">With gratitude,<br><span style="${serif};font-size:20px;line-height:30px">Avigail</span></p></td></tr>

  <tr><td class="pad" style="padding:0 48px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #d7cbbd">
    <tr><td align="${single ? 'center' : 'left'}" style="padding:30px 0 20px;${label}">Your order</td></tr>${itemsHtml}</table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    ${line('Subtotal', usd(subtotal))}${line('Shipping', shipping ? usd(shipping) : 'Free')}${line('Total paid', usd(total), true)}</table></td></tr>
${address.length ? `
  <tr><td class="pad" style="padding:30px 48px 0"><div style="${label};padding-bottom:8px">Shipping to</div>
    <div style="${body}">${address.map(esc).join('<br>')}</div><p style="${small};margin:12px 0 0">${check}</p></td></tr>` : ''}

  <tr><td class="pad" style="padding:40px 48px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f5f0e8">
    <tr><td><img src="${SITE}/assets/email/commission.jpg" width="484" alt="Painting of the Kotel by Avigail" style="display:block;width:100%;height:auto;border:0"></td></tr>
    <tr><td align="center" style="padding:28px 26px 32px"><div style="${label}">A thank-you gift</div>
      <div style="${serif};font-size:28px;line-height:34px;color:#271d19;padding:8px 0 12px">${offerTitle}</div>
      <div style="${body};font-size:15px;line-height:24px">${offerText}</div>
      <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:20px auto"><tr><td align="center" bgcolor="#ffffff" style="border:1px dashed #b88132;background:#ffffff;padding:10px 20px;${sans};font-size:18px;line-height:24px;letter-spacing:3px;font-weight:bold;color:#271d19">${OFFER.code}</td></tr></table>
      <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto"><tr><td align="center" bgcolor="#271d19" style="background:#271d19;border-radius:26px;mso-padding-alt:14px 30px"><a href="${SITE}/commissions" style="display:block;padding:14px 30px;${sans};font-size:16px;line-height:22px;font-weight:bold;color:#ffffff;text-decoration:none">Start a commission</a></td></tr></table></td></tr></table></td></tr>
${hasOriginal ? '' : `
  <tr><td class="pad" style="padding:32px 48px 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="64" valign="middle"><img src="${SITE}/assets/email/guarantee-seal.png" width="64" height="64" alt="" style="display:block;border:0"></td>
    <td valign="middle" style="padding-left:16px;${small}"><strong style="color:#271d19">100% satisfaction guarantee.</strong> ${guarantee} <a href="${SITE}/shipping-returns#guarantee" style="color:#315f78">Details</a></td></tr></table></td></tr>`}

  <tr><td class="pad" align="center" style="padding:34px 48px 40px;${small}">Questions? Reply to this email, or call or WhatsApp <a href="tel:+18483736066" style="color:#315f78;white-space:nowrap">+1 848 373 6066</a>.<br>
    <a href="${SITE}" style="color:#315f78">avigailmeyerson.com</a></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;

  return { subject, text, html };
}

// Resolves to true once Resend accepts it. Never throws: a failed email must not affect the order.
async function thankCustomer({ session, items, ship }) {
  const to = (session.customer_details || {}).email;
  if (!process.env.RESEND_API_KEY || !to) return false;
  const bcc = to.trim().toLowerCase() === COPY_TO ? undefined : [COPY_TO];  // no second copy when Rory is the buyer
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      // Resend ignores a repeat with the same key, so two calls at once still send one email.
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `thank-you-${session.id}` },
      body: JSON.stringify({ from: FROM, to: [to], bcc, reply_to: REPLY_TO, ...buildCustomerEmail({ session, items, ship }) }),
    });
    if (!r.ok) console.error('Customer email failed:', r.status, await r.text());
    return r.ok;
  } catch (err) {
    console.error('Customer email error:', err);
    return false;
  }
}

module.exports = { buildCustomerEmail, thankCustomer, SITE, FROM, REPLY_TO, COPY_TO, OFFER, esc, greetingName, pictureOf };
