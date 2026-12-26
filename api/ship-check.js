// GET /api/ship-check: once a day (vercel.json "crons"), emails buyers whose prints have shipped.
// Safe to call at any time: each buyer is emailed once, and nothing about orders is returned.
const Stripe = require('stripe');
const { checkShipments } = require('./_shipping-email');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    await checkShipments(stripe);
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('ship-check error:', err);
    res.status(500).json({ ok: false });
  }
};
