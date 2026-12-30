Art by Avigail — website source files
=====================================
Updated 2026-09-16.

Contents:
- index.html                    : the site (HTML + CSS + JavaScript)
- assets/                       : all images used by the site (logo, portraits, paintings)
- api/create-checkout-session.js: serverless function that starts a Stripe Checkout session
- package.json                  : declares the "stripe" dependency the function needs
- .env.example                  : shows the one environment variable required (STRIPE_SECRET_KEY)

How the print orders work now:
- The order form no longer opens an email draft or asks for Zelle payment.
- Selecting a size and clicking "Continue to secure checkout" calls
  /api/create-checkout-session, which creates a Stripe Checkout session for
  the chosen artwork/size/price and redirects the buyer there.
- Stripe Checkout collects the card payment, buyer email, and shipping
  address directly — no card details ever touch this site's own code.
- After a successful payment, Stripe redirects back to the site
  (?order=success) which shows an on-page confirmation.
- Order and shipping details show up in the Stripe Dashboard, and Stripe's
  own account notification emails (Settings → Notifications) can alert
  meyersonavigail@gmail.com whenever a payment comes in.

Deploying (Vercel, free tier):
1. Create a free account at https://vercel.com and a Stripe account at
   https://stripe.com (use Stripe test keys first to try it out).
2. Import this GitHub repo into Vercel as a new project. Vercel
   auto-detects index.html/assets as static files and api/ as a
   serverless function — no extra config needed.
3. In the Vercel project's Settings → Environment Variables, add:
     STRIPE_SECRET_KEY = <your Stripe secret key>
   (Test key while testing: starts with sk_test_. Switch to the sk_live_
   key once ready to accept real payments.)
4. Deploy. Vercel gives a *.vercel.app URL immediately; a custom domain
   (e.g. artbyavigail.com) can be attached free under Settings → Domains.
5. In Stripe Dashboard → Settings → Notifications, turn on email
   notifications for successful payments so Avigail is alerted per order.

Print sizes/prices (USD): 10x14 $79, 14x20 $129, 18x26 $199.
These are defined in api/create-checkout-session.js (PRICES), assets/cart.js (PRICES),
scripts/build_portraits.py (SIZES), the sizes list and FAQ in index.html, and the
"from $" text in scripts/build_pages.py and cart.html — update them together if prices change,
then run python3 scripts/build_pages.py.

Section pages (added 2026-10-11):
- about.html, collection.html, kesubahs.html, prints.html, commissions.html are
  GENERATED from index.html by scripts/build_pages.py, so Google can list each
  section as its own page (avigailmeyerson.com/kesubahs, /prints, ...).
- After any change to index.html, run:  python3 scripts/build_pages.py
  and commit the regenerated pages and sitemap.xml along with it.
- vercel.json turns on clean URLs, so /kesubahs serves kesubahs.html.

Commission requests (added 2026-10-21):
- The commission form posts to /api/commission-request, which emails the
  request (with up to 5 reference photos, shrunk to JPEG) to
  meyersonavigail@gmail.com through Resend (https://resend.com). Replying to
  that email replies straight to the customer.
- Needs RESEND_API_KEY in Vercel → Settings → Environment Variables.
  Until it is set, the form falls back to opening the visitor's email app.
- Optional: COMMISSION_TO (recipient) and COMMISSION_FROM (sender). The default
  sender, onboarding@resend.dev, only delivers to the email the Resend account
  was created with. To send from your own domain, verify avigailmeyerson.com in
  Resend → Domains; emails then come from requests@avigailmeyerson.com
  automatically (until then the code falls back to the shared sender).

Original paintings (added 2026-10-22):
- Originals for sale are listed in api/_originals.js (ORIGINALS: title -> USD
  price). The title must match data-title on the painting's card in index.html,
  and its button uses data-product="original".
- Stripe is the record of what sold — no database. Each original's checkout is
  tagged with metadata.original. Once a paid order exists, /api/originals
  reports it as sold, the page swaps its button to "Sold" automatically
  (within about a minute), and checkout refuses any further purchase.
- While one buyer is on the Stripe payment page, the painting is held for them
  for up to 30 minutes; if they press back/cancel it is released immediately
  (/api/release-checkout).
- After a sale you may still want to change the card to the static
  <span class="sold-out">Sold</span> so it shows even if Stripe is unreachable.

Images (added 2026-10-22):
- The page shows light WebP copies from assets/web/ (cards 900px wide). The
  full-size originals in assets/ are only loaded when a visitor clicks a piece
  (lightbox, magnifier, print order window, Stripe product image).
- When adding a new piece: put the full image in assets/, make a 900px-wide
  WebP copy in assets/web/ for the card's <img src>, and point data-src at
  the full image.

Automatic print fulfillment with FinerWorks (added 2026-10-22):
- When a checkout is paid, Stripe notifies /api/stripe-webhook. It fetches the
  order from Stripe and, for a print, places it with FinerWorks
  (api/_finerworks.js → POST /v3/submit_orders_v2) using the buyer's shipping
  address. Avigail gets an email either way.
- Portrait and kesubah prints are sent (SKUs in PRINT_SKUS / KESUBAH_SKUS).
  Originals and prints with no SKU set are NOT sent; Avigail is
  emailed the order details to handle by hand.
- Setup:
  1. FinerWorks: upload each hi-res image to your inventory, create the four
     print sizes as products, and paste each product's SKU into PRINT_SKUS in
     api/_finerworks.js. Keep a payment method on file in FinerWorks.
  2. Vercel env vars: FINERWORKS_WEB_API_KEY, FINERWORKS_APP_KEY.
     Orders go in TEST MODE until FINERWORKS_LIVE=true is also set.
  3. Stripe → Developers → Webhooks → Add endpoint:
     https://www.avigailmeyerson.com/api/stripe-webhook, event
     checkout.session.completed. Snapshot or Thin payloads both work. (No signing
     secret needed: the endpoint re-reads every order from Stripe directly.)
- The FinerWorks order number is saved on the Stripe payment (metadata
  finerworks_order), which also prevents duplicate orders.

Structured data for Google & AI search (added 2026-11-22):
- Every page carries a hidden schema.org JSON-LD block (<script type="application/ld+json">)
  that tells Google, ChatGPT, Gemini and Perplexity who Avigail is and what each page offers:
  the artist, the business, commissions (custom kesubah, custom oil painting), each Gedolim
  portrait print and kesubah print with its prices, the original for sale, and the FAQ.
- It is generated by scripts/build_schema.py, which build_pages.py runs automatically. It reads
  the art cards and FAQ in index.html and the prices in api/create-checkout-session.js and
  api/_originals.js, so just keep running:  python3 scripts/build_pages.py
- When an original sells, change its card to <span class="sold-out">Sold</span> (see above) and
  rebuild, so the structured data also shows it as sold.
- Check a page any time at https://search.google.com/test/rich-results

Pages for originals (added 2026-12-14):
- Each original for sale has its own page, e.g. avigailmeyerson.com/originals/rav-chaim-kanievsky,
  with the painting, its story, the price and a "Buy the original" button that goes straight to
  Stripe Checkout (and comes back to that page afterward). It shows "Sold" by itself once paid.
- The pages are built by scripts/build_originals.py (edit ORIGINALS there; prices come from
  api/_originals.js). build_pages.py runs it, and adds the pages to sitemap.xml.

Watermark and hover zoom on the portrait and original pages (added 2026-12-15):
- On the Gedolim prints, clicking the picture, the name or "Buy print" opens the portrait's own
  page (no more quick order pop-up).
- The painting on each portrait and original page carries an "Art by Avigail" watermark and
  magnifies where the mouse hovers (on phones: tap to magnify, drag to look around, tap again).
  The watermark stays on while zoomed. The full-size file is only loaded when someone zooms.
- Code: assets/art-zoom.css and assets/art-zoom.js, used by scripts/build_portraits.py and
  scripts/build_originals.py.
- Nesivos Shalom: assets/nesivos-shalom-display.jpg (new painting photo, 2026-12-15; master assets/nesivos-shalom.jpg).
- Chazon Ish and Rabbi Lopiansky: the site shows assets/rabbi-lopiansky-display.jpg (new painting photo, 2026-12-15) and assets/chazon-ish-display.jpg (lighting evened so the paper is white, thin paper strip to exactly 3:4,
  made by scripts/make_display_border.py). The original scan assets/chazon-ish.jpg is kept as is.

Order confirmation without the webhook (added 2026-12-15):
- After payment, Stripe sends the buyer back with ?order=success&session_id=cs_...
  assets/cart.js then calls /api/confirm-order, which looks the payment up in Stripe and
  sends the order on (FinerWorks + Gail's email). /api/stripe-webhook does the same as a
  backup. Both use api/_fulfil.js, and an order is never sent twice.

Kesubahs are painted to order, not sold as prints (2026-12-15):
- Each kesubah card has "Painted to order" and a "Get one like this" button. It opens the commission
  form set to Kesubah, with a "Starting from …" box showing that design; the request email to Avigail
  includes "Design: Kesubah like “…”".
- Checkout refuses kesubah prints (CATALOG in api/create-checkout-session.js), and any kesubah print
  left in a shopper's saved cart is dropped (assets/cart.js). Search listings show the kesubahs as
  artworks with the custom-kesubah service (scripts/build_schema.py).

Customer thank-you email (added 2026-12-26):
- As soon as an order is paid, the buyer gets a branded email (api/_customer-email.js) with their
  order, shipping address and 10% off a commission (code THANKYOU10, applied by Avigail by hand).
  Replies go to meyersonavigail@gmail.com; Rory gets a hidden copy (COPY_TO). Sent once per order (payment metadata customer_email).
- The offer is the OFFER line at the top of that file. Pictures: scripts/build_email_images.py.

Sample kesubahs (added 2026-12-26):
- /samples/kesubah is a printed sample ($25, 12 × 16) that people can order to feel the paper
  and see the lettering. Its card is the last one on the Kesubahs page. See scripts/build_samples.py.
- Its FinerWorks SKU is in SAMPLE_SKUS in api/_finerworks.js. If a SKU is blank, paid orders are emailed
  to Avigail and Rory and nothing is printed.

Owner page (added 2026-12-27): https://www.avigailmeyerson.com/login
- Private orders page for Rory and Avigail (login.html, assets/owner.*, api/owner.js). Not linked
  from the site. Username and password; who may have one is OWNERS in api/_owner-auth.js
  (new logins are closed: NEW_LOGINS there), and the
  scrambled passwords sit on the Stripe customer "Owner sign-in". No database: sales come from
  Stripe, print status, tracking and cost from FinerWorks (api/_orders.js).
- Address step before payment: assets/ship-to.js, checked again in api/create-checkout-session.js.
- "On the way" email with tracking: api/_shipping-email.js, run daily by /api/ship-check (vercel.json)
  and whenever the owner page is opened. Set CRON_SECRET in Vercel to lock that address.
