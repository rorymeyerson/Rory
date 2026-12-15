#!/usr/bin/env python3
"""Build the policy pages and the error page: /shipping-returns, /privacy and /404.

Only facts the shop actually works by go here. Shipping prices and countries match api/_shop.js;
the delivery time and the satisfaction guarantee come from Rory (Dec 2026). Leave out anything
not confirmed rather than guess.
"""
import html
import json
import pathlib

from site_chrome import header, FOOTER, GUARANTEE

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://www.avigailmeyerson.com"
UPDATED = "December 15, 2026"

STYLE = """  <style>
    .doc{max-width:760px;padding:48px 0 0}
    .doc h1{margin:10px 0 18px;font-size:clamp(2.4rem,5vw,3.4rem);line-height:1.02}
    .doc .lede{font-size:1.15rem;color:#43352e;margin:0 0 8px}
    .doc .updated{color:var(--muted);font-size:.9rem;margin:0 0 30px}
    .doc h2{font-size:clamp(1.5rem,3vw,1.9rem);margin:42px 0 12px;scroll-margin-top:24px}
    .doc p,.doc li{color:#43352e}
    .doc ul{padding-left:20px}
    .doc li{margin:6px 0}
    .doc table{width:100%;border-collapse:collapse;margin:8px 0 4px;font-size:.98rem}
    .doc th,.doc td{text-align:left;padding:10px 12px 10px 0;border-bottom:1px solid var(--line);vertical-align:top}
    .doc th{font:600 .78rem/1.2 "DM Sans",sans-serif;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
    .seal-box{display:flex;gap:20px;align-items:center;padding:22px;background:#fff;border:1px solid var(--line);margin:8px 0 4px}
    .seal-box img{width:96px;height:96px;flex:none}
    .seal-box p{margin:0}
    .seal-box strong{display:block;font:400 1.5rem/1.15 "Newsreader",serif;color:var(--ink);margin-bottom:4px}
    .lost{max-width:620px;padding:70px 0 10px}
    .lost h1{margin:10px 0 16px;font-size:clamp(2.6rem,6vw,4rem);line-height:1}
    .lost p{color:var(--muted);font-size:1.12rem}
    .lost .actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:26px}
    @media (max-width:520px){.seal-box{flex-direction:column;align-items:flex-start}}
  </style>"""


def shell(path, title, description, body, index=True):
    e = html.escape
    canonical = f'\n  <link rel="canonical" href="{SITE}{path}">' if path else ""
    crumbs = ""
    if path:  # Home > this page, so Google can show where the page sits
        name = title.split(" | ")[0]
        ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": f"{SITE}/"},
            {"@type": "ListItem", "position": 2, "name": name, "item": f"{SITE}{path}"}]}
        crumbs = '\n  <script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False) + '</script>'
    robots = "" if index else '\n  <meta name="robots" content="noindex">'
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{e(title)}</title>
  <meta name="description" content="{e(description)}">{canonical}{robots}
  <meta property="og:site_name" content="Art by Avigail">
  <meta property="og:title" content="{e(title)}">
  <meta property="og:description" content="{e(description)}">
  <meta property="og:image" content="{SITE}/assets/hero-kotel-gallery.jpg">
  <link rel="icon" href="/favicon.ico">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">{crumbs}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Newsreader:opsz,wght@6..72,400&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/assets/shop.css">
  <script src="/assets/cart.js"></script>
{STYLE}
</head>
<body>
  <div class="wrap">
{header()}
{body}
  </div>

{FOOTER}
</body>
</html>
'''


SHIPPING = f'''    <main class="doc">
      <p class="kicker">Shipping &amp; returns</p>
      <h1>Shipping, delivery &amp; our guarantee</h1>
      <p class="lede">Every print is printed to order and shipped to you in the United States or Canada.</p>
      <p class="updated">Last updated {UPDATED}</p>

      <h2 id="prints">Prints</h2>
      <table>
        <tr><th scope="row">Ships to</th><td>United States and Canada</td></tr>
        <tr><th scope="row">Shipping cost</th><td>Free on orders of $100 or more. Under $100, a flat $10.</td></tr>
        <tr><th scope="row">Delivery</th><td>Printed to order, then arrives in 5–7 business days.</td></tr>
        <tr><th scope="row">Framing</th><td>Prints are sent unframed.</td></tr>
        <tr><th scope="row">Prices</th><td>All prices are in US dollars. You pay securely on Stripe’s checkout, where you also enter your shipping address.</td></tr>
      </table>

      <h2 id="guarantee">100% satisfaction guarantee</h2>
      <div class="seal-box">
        <img src="/assets/guarantee-seal.svg" alt="Gold seal: 100% satisfaction guaranteed, money back">
        <p><strong>Love your print, or get 100% of your money back.</strong>Every print comes with our 100% satisfaction guarantee. If you’re not happy with it, we give you 100% of your money back.</p>
      </div>
      <p>To use the guarantee, email <a href="mailto:meyersonavigail@gmail.com">meyersonavigail@gmail.com</a> or call / WhatsApp <a href="tel:+18483736066">+1 848 373 6066</a> with your name and what you ordered, and Avigail will take care of it.</p>

      <h2 id="originals">Original paintings</h2>
      <p>Originals bought on this site ship free to the United States and Canada. Each is one of a kind. If you’d like an original sent anywhere else, please <a href="mailto:meyersonavigail@gmail.com">email Avigail</a> before you order.</p>

      <h2 id="commissions">Commissions and kesubahs</h2>
      <p>Commissioned paintings and kesubahs are painted by hand for you and take 3–4 weeks, depending on size. Avigail goes over size, price, timing and delivery with you before she starts, and sends a sketch for your approval first. <a href="/commissions">Start a commission</a>.</p>

      <h2 id="questions">Questions</h2>
      <p>Email <a href="mailto:meyersonavigail@gmail.com">meyersonavigail@gmail.com</a> or call / WhatsApp <a href="tel:+18483736066">+1 848 373 6066</a>.</p>
    </main>'''

PRIVACY = f'''    <main class="doc">
      <p class="kicker">Privacy</p>
      <h1>Privacy policy</h1>
      <p class="lede">Art by Avigail is a small studio. We collect only what we need to make, ship and answer for your order or request, and we never sell it.</p>
      <p class="updated">Last updated {UPDATED}</p>

      <h2>Who we are</h2>
      <p>This site, avigailmeyerson.com, is run by Avigail Meyerson (Art by Avigail) in New Jersey, USA. You can reach us at <a href="mailto:meyersonavigail@gmail.com">meyersonavigail@gmail.com</a> or +1 848 373 6066.</p>

      <h2>What we collect, and why</h2>
      <ul>
        <li><strong>When you buy.</strong> Checkout runs on Stripe. Stripe collects your name, email, phone number, shipping address and card details. We receive your name, email, phone and shipping address so we can make and ship your order. We never see or store your full card number.</li>
        <li><strong>When you send a commission or call request.</strong> The form sends us your name, email, phone (if you give it), your message and any photos you attach, by email, so Avigail can reply.</li>
        <li><strong>When you email, call or message us.</strong> We keep the conversation so we can answer you and fill your order.</li>
        <li><strong>Your cart.</strong> Your cart is saved only in your own browser (local storage). It isn’t sent to us until you check out.</li>
      </ul>

      <h2>Who helps us run the shop</h2>
      <p>We share your details only with the services that do part of the work, and only what each one needs:</p>
      <ul>
        <li><strong>Stripe</strong> processes payments.</li>
        <li><strong>FinerWorks</strong> prints and ships print orders, so it receives your name, shipping address and phone number.</li>
        <li><strong>Resend</strong> delivers the emails that the commission form and new orders send to Avigail.</li>
        <li><strong>Vercel</strong> hosts this site. Like any web host, it keeps short-term technical logs, such as your IP address and the pages requested.</li>
        <li><strong>Google Fonts</strong> supplies the site’s typefaces, so your browser contacts Google to load them.</li>
      </ul>
      <p>We don’t use advertising or tracking tools, and we don’t sell or rent your information to anyone.</p>

      <h2>Cookies</h2>
      <p>This site doesn’t set cookies of its own. Stripe may use cookies on its checkout pages to process your payment safely.</p>

      <h2>How long we keep it</h2>
      <p>We keep order details for as long as we need them for your order, for our guarantee, and for tax and accounting records. Commission requests and messages are kept while we work with you and afterwards for our records, unless you ask us to delete them.</p>

      <h2>Your choices</h2>
      <p>You can ask us at any time to see, correct or delete the personal information we hold about you. Email <a href="mailto:meyersonavigail@gmail.com">meyersonavigail@gmail.com</a> and we’ll answer promptly. We may need to keep some order records where the law requires it.</p>

      <h2>Children</h2>
      <p>This site isn’t meant for children under 13, and we don’t knowingly collect their information.</p>

      <h2>Changes</h2>
      <p>If we change this policy, we’ll update it here and change the date above.</p>
    </main>'''

NOT_FOUND = '''    <main class="lost">
      <p class="kicker">Page not found</p>
      <h1>We couldn’t find that page.</h1>
      <p>The link may be old, or the page may have moved. Here are the best places to start:</p>
      <div class="actions">
        <a class="btn btn-primary" href="/prints">Shop prints</a>
        <a class="btn btn-ghost" href="/collection">See the collection</a>
        <a class="btn btn-ghost" href="/">Home</a>
      </div>
    </main>'''

PAGES = [
    ("shipping-returns.html", "/shipping-returns", "Shipping & Returns | Art by Avigail",
     "Prints ship to the US and Canada, free on orders of $100 or more, and arrive in 5–7 business days. Every print has a 100% money-back guarantee.",
     SHIPPING, True),
    ("privacy.html", "/privacy", "Privacy Policy | Art by Avigail",
     "How Art by Avigail handles your information: what we collect for orders and commission requests, who helps us, and your choices.",
     PRIVACY, True),
    ("404.html", None, "Page not found | Art by Avigail",
     "This page doesn’t exist. Shop prints or see the collection of Avigail Meyerson’s paintings.",
     NOT_FOUND, False),
]


def build():
    out = []
    for name, path, title, desc, body, index in PAGES:
        f = ROOT / name
        f.write_text(shell(path, title, desc, body, index))
        out.append(f)
    return out


def urls():
    return [f"{SITE}{path}" for _n, path, _t, _d, _b, index in PAGES if index]


if __name__ == "__main__":
    for path in build():
        print("built", path.relative_to(ROOT))
