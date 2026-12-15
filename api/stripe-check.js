// GET /api/stripe-check — read-only setup check. Says which Stripe account and mode the
// site's secret key belongs to, and whether the other settings exist (true/false only).
// It never shows any key.
const Stripe = require('stripe');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const key = process.env.STRIPE_SECRET_KEY || '';
  const out = {
    stripe_key_set: Boolean(key),
    stripe_mode: key.startsWith('sk_live_') || key.startsWith('rk_live_') ? 'live'
      : key.startsWith('sk_test_') || key.startsWith('rk_test_') ? 'test' : (key ? 'unknown' : 'none'),
    stripe_account: null,
    stripe_account_name: null,
    finerworks_web_api_key_set: Boolean(process.env.FINERWORKS_WEB_API_KEY),
    finerworks_app_key_set: Boolean(process.env.FINERWORKS_APP_KEY),
    finerworks_live: process.env.FINERWORKS_LIVE === 'true',
    resend_api_key_set: Boolean(process.env.RESEND_API_KEY),
  };
  if (key) {
    try {
      const acct = await new Stripe(key).accounts.retrieve();
      out.stripe_account = acct.id || null;
      out.stripe_account_name = (acct.settings && acct.settings.dashboard && acct.settings.dashboard.display_name)
        || (acct.business_profile && acct.business_profile.name) || null;
    } catch (err) {
      out.stripe_error = err && err.type ? err.type : 'could not reach Stripe';
    }
  }
  res.status(200).json(out);
};
