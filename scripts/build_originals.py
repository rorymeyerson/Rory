#!/usr/bin/env python3
"""Build one page per original painting for sale: /originals/<slug>  (originals/<slug>.html).

Each page shows the painting (on the wall and in full), its story, the price and a
"Buy the original" button that goes straight to Stripe Checkout, and turns into "Sold"
automatically once Stripe has a paid order for it (same rules as the homepage).

Edit ORIGINALS below. Each title must match api/_originals.js and data-title on the
painting's card in index.html exactly. Then run:
    python3 scripts/build_pages.py      (builds these pages too, and the sitemap)
When an original sells, you can simply leave its page up: it shows "Sold" by itself.
"""
import html
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://avigailmeyerson.com"

ORIGINALS = [
    {
        "title": "Rav Chaim Kanievsky",
        "medium": "Watercolor",
        "series": "Gedolim Portraits",
        "share": "/assets/kanievsky/full.jpg",
        "views": [
            # (web image, full-size image, caption, alt text)
            ("/assets/web/kanievsky-full.webp", "/assets/kanievsky/full.jpg", "The full painting",
             "Watercolor of Rav Chaim Kanievsky, an elderly rabbi with a white beard and dark yarmulke, "
             "bent over an open sefer against sepia columns of Hebrew print like a page of Gemara"),
            ("/assets/web/kanievsky-room.webp", "/assets/kanievsky-room.jpg", "On the wall",
             "The framed Rav Chaim Kanievsky watercolor in a light-oak frame above a wooden console in a bright living room"),
        ],
        "story": [
            "Rav Chaim Kanievsky (1928–2022) of Bnei Brak gave his whole life to Torah learning, and was known "
            "as the Sar HaTorah. Thousands came to him every day for a bracha and for guidance.",
            "Avigail paints him bent over an open sefer, set against sepia columns of Hebrew print that "
            "recall the pages of the Talmud he spent his life learning.",
        ],
    },
    {
        "title": "Stories of Our Mountain",
        "medium": "Watercolor",
        "series": "Holy scenes",
        "share": "/assets/mountain/full.jpg",
        "views": [
            ("/assets/web/mountain-full.webp", "/assets/mountain/full.jpg", "The full painting",
             "Watercolor of the Temple beneath rainbow-colored beams of light, with Hebrew text, mountains and tiny figures"),
            ("/assets/web/sunshine-on-mountain.webp", "/assets/sunshine-on-mountain.jpg", "On the wall",
             "The framed Stories of Our Mountain watercolor above a beige sofa in a living room"),
        ],
        "story": [
            "A profound expression of the enduring bond between Hashem and His people, revealed through the "
            "holiness of His chosen mountain and the eternal connection it represents.",
            "Woven into the painting are five scenes, each marking a moment in the mountain’s long story, so that one glance holds the generations of history that unfolded on its slopes.",
        ],
    },
]


def slug(title):
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")


def prices():
    """Prices come from api/_originals.js, so the page can never disagree with checkout."""
    block = (ROOT / "api" / "_originals.js").read_text().split("const ORIGINALS", 1)[1].split("};", 1)[0]
    return {k: int(v) for k, v in re.findall(r"'([^']+)': (\d+)", block)}


def page(o, price):
    e = html.escape
    s = slug(o["title"])
    path = f"/originals/{s}"
    url = SITE + path
    medium = o["medium"].lower()
    title = f'{o["title"]}: Original {o["medium"]} Painting | Art by Avigail'
    desc = (f'Own Avigail Meyerson’s one-of-a-kind original {medium} painting “{o["title"]}”. '
            f'Hand-painted, only one exists. ${price:,}, shipped to the US & Canada.')
    schema = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Product",
                "@id": f"{url}#original",
                "name": f'{o["title"]} — original {medium} painting',
                "description": " ".join(o["story"]),
                "image": [SITE + v[1] for v in o["views"]],
                "url": url,
                "brand": {"@type": "Brand", "name": "Art by Avigail"},
                "category": "Original paintings",
                "offers": {"@type": "Offer", "price": price, "priceCurrency": "USD", "url": url,
                           "availability": "https://schema.org/InStock", "itemCondition": "https://schema.org/NewCondition"},
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": f"{SITE}/"},
                    {"@type": "ListItem", "position": 2, "name": "Collection", "item": f"{SITE}/collection"},
                    {"@type": "ListItem", "position": 3, "name": o["title"], "item": url},
                ],
            },
        ],
    }
    main_web, main_full, main_cap, main_alt = o["views"][0]
    thumbs = "".join(
        f'<button type="button" data-web="{web}" data-full="{full}" data-cap="{e(cap)}" data-alt="{e(alt)}" '
        f'aria-pressed="{"true" if i == 0 else "false"}"><img src="{web}" alt="" loading="lazy" decoding="async"><span>{e(cap)}</span></button>'
        for i, (web, full, cap, alt) in enumerate(o["views"]))
    story = "".join(f"<p>{e(t)}</p>" for t in o["story"])
    others = "".join(
        f'<a class="other" href="/originals/{slug(x["title"])}"><img src="{x["views"][0][0]}" alt="" loading="lazy" decoding="async">'
        f'<span>{e(x["title"])}</span></a>' for x in ORIGINALS if x is not o)
    more = (f'''
    <section class="more" aria-labelledby="more-title">
      <p class="kicker">Original paintings</p>
      <h2 id="more-title">More originals for sale</h2>
      <div class="others">{others}</div>
    </section>''' if others else "")
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{e(title)}</title>
  <meta name="description" content="{e(desc)}">
  <link rel="canonical" href="{url}">
  <meta property="og:type" content="product">
  <meta property="og:title" content="{e(o["title"])} — original {medium} by Avigail Meyerson">
  <meta property="og:description" content="{e(desc)}">
  <meta property="og:image" content="{SITE}{o["share"]}">
  <meta property="og:url" content="{url}">
  <link rel="icon" href="/favicon.ico">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Newsreader:opsz,wght@6..72,400&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/assets/shop.css">
  <link rel="stylesheet" href="/assets/art-zoom.css">
  <script src="/assets/cart.js"></script>
  <script type="application/ld+json">{json.dumps(schema, ensure_ascii=False)}</script>
  <style>
    .crumbs{{margin:22px 0 0;font-size:.88rem;color:var(--muted)}}
    .crumbs a{{text-decoration:none}}
    .crumbs a:hover{{text-decoration:underline}}
    .original{{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:clamp(32px,6vw,72px);align-items:start;padding:28px 0 0}}
    .art{{margin:0;background:#fff;padding:clamp(12px,2vw,20px);border:1px solid var(--line);box-shadow:0 3px 0 #e6decf}}
    .art figcaption{{margin-top:10px;font-size:.85rem;color:var(--muted);text-align:center}}
    .views{{display:flex;gap:10px;margin-top:14px}}
    .views button{{display:flex;flex-direction:column;align-items:center;gap:6px;width:96px;padding:6px;border:1px solid var(--line);border-radius:8px;background:#fff;color:var(--ink);font:500 .78rem/1.1 "DM Sans",sans-serif;cursor:pointer}}
    .views button img{{width:100%;aspect-ratio:1;object-fit:cover}}
    .views button[aria-pressed="true"]{{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}}
    .info h1{{margin:12px 0 18px;font-size:clamp(2.4rem,5vw,3.6rem);line-height:1}}
    .story p{{margin:0 0 14px;font-size:1.12rem;color:#43352e}}
    .buy{{margin-top:26px;padding-top:24px;border-top:1px solid var(--line)}}
    .price-line{{display:flex;align-items:baseline;gap:12px;margin:0 0 6px}}
    .price-line b{{font:600 2rem/1 "DM Sans",sans-serif}}
    .price-line span{{color:var(--muted);font-size:.95rem}}
    .buy-row{{display:flex;align-items:center;gap:14px;margin-top:18px;flex-wrap:wrap}}
    .buy-row .btn{{flex:1;min-width:220px}}
    .sold-note{{display:inline-block;margin-top:18px;padding:10px 18px;border:1px solid var(--line);border-radius:999px;font:600 .95rem/1 "DM Sans",sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}}
    .notice{{margin:16px 0 0;padding:14px 16px;border-radius:8px;background:var(--paper);font-size:1rem}}
    .facts{{margin:18px 0 0;padding:0;list-style:none;color:var(--muted);font-size:.95rem}}
    .facts li{{padding:3px 0}}
    .facts li::before{{content:"· ";color:var(--gold)}}
    .commission{{margin-top:22px;padding:16px 18px;background:var(--paper);border-radius:8px;font-size:.98rem}}
    .more{{margin-top:80px}}
    .more h2{{font-size:clamp(1.8rem,3.5vw,2.4rem);margin:8px 0 22px}}
    .others{{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}}
    .other{{text-decoration:none;font-size:.95rem}}
    .other img{{aspect-ratio:4/3;object-fit:cover;width:100%;margin-bottom:8px;border:1px solid var(--line);background:#fff}}
    .other:hover span{{text-decoration:underline;text-underline-offset:3px}}
    @media (max-width:860px){{.original{{grid-template-columns:1fr}}.others{{grid-template-columns:repeat(2,minmax(0,1fr))}}}}
  </style>
</head>
<body>
  <div class="wrap">
    <header class="site-head">
      <a class="logo" href="/" aria-label="Art by Avigail home"><span>Art by</span><img src="/assets/web/avigail-logo.webp" alt="" width="986" height="429"></a>
      <nav class="head-links" aria-label="Shop">
        <a href="/collection">Collection</a>
        <a href="/prints">Prints</a>
        <a href="/cart" data-cart-link data-cart-always>Cart<span class="cart-count" data-cart-count>0</span></a>
      </nav>
    </header>
    <p class="crumbs"><a href="/">Home</a> / <a href="/collection">Collection</a> / Originals / {e(o["title"])}</p>

    <main class="original">
      <div>
        <figure class="art">
          <div class="zoom" id="main-zoom" data-full="{main_full}"><img id="main-img" src="{main_web}" alt="{e(main_alt)}"><span class="wm" aria-hidden="true">Art by Avigail</span><p class="zoom-hint" aria-hidden="true">Hover to magnify</p></div>
          <figcaption id="main-cap">{e(main_cap)}</figcaption>
        </figure>
        <div class="views" role="group" aria-label="Views of the painting">{thumbs}</div>
      </div>
      <div class="info">
        <p class="kicker">Original painting · {e(o["series"])} · {e(o["medium"])}</p>
        <h1>{e(o["title"])}</h1>
        <div class="story">{story}</div>
        <div class="buy" data-artwork="{e(o["title"])}" data-image="{SITE}{o["share"]}">
          <p class="price-line"><b>${price:,}</b><span>USD · one of a kind</span></p>
          <div class="buy-row" id="buy-row">
            <button class="btn btn-primary" type="button" id="buy-original">Buy the original</button>
          </div>
          <p class="error" hidden></p>
          <p class="notice" id="notice" hidden></p>
          <ul class="facts">
            <li>Avigail’s original hand-painted {medium}, not a print. Only one exists</li>
            <li>Ships to the US &amp; Canada, free</li>
            <li>Secure checkout with Stripe; your shipping details are collected on the next step</li>
          </ul>
          <p class="commission">Would you like a painting made for you? <a href="/commissions">Commission a piece</a>.</p>
        </div>
      </div>
    </main>
{more}
  </div>

  <footer><div class="wrap">© Avigail Meyerson · Art by Avigail · <a href="/">avigailmeyerson.com</a> · All artwork is the original work of Avigail Meyerson and protected by copyright.</div></footer>

  <script>
  (function () {{
    var box = document.querySelector('.buy'), title = box.dataset.artwork;
    var btn = document.getElementById('buy-original'), err = box.querySelector('.error'), notice = document.getElementById('notice');
    var mainZoom = document.getElementById('main-zoom'), mainCap = document.getElementById('main-cap');

    document.querySelector('.views').addEventListener('click', function (ev) {{
      var b = ev.target.closest('button'); if (!b) return;
      ArtZoom.show(mainZoom, b.dataset.web, b.dataset.full, b.dataset.alt);
      mainCap.textContent = b.dataset.cap;
      this.querySelectorAll('button').forEach(function (x) {{ x.setAttribute('aria-pressed', String(x === b)); }});
    }});

    function markSold() {{
      document.getElementById('buy-row').innerHTML = '<span class="sold-note">Sold</span>';
      err.hidden = true;
    }}

    btn.addEventListener('click', function () {{
      err.hidden = true; btn.disabled = true; btn.textContent = 'Redirecting to checkout…';
      fetch('/api/create-checkout-session', {{
        method: 'POST',
        headers: {{ 'Content-Type': 'application/json' }},
        body: JSON.stringify({{ product: 'original', artwork: title, size: 'Original', quantity: 1,
          image: box.dataset.image, return_path: '{path}' }}),
      }})
        .then(function (r) {{ return r.json().then(function (d) {{ return [r.ok, d]; }}); }})
        .then(function (res) {{
          var d = res[1];
          if (d.sold) {{ markSold(); }}
          if (!res[0] || !d.url) throw new Error(d.error || 'Could not start checkout.');
          window.location.href = d.url;
        }})
        .catch(function (e) {{
          err.textContent = e.message || 'Something went wrong starting checkout. Please try again.';
          err.hidden = false; btn.disabled = false; btn.textContent = 'Buy the original';
        }});
    }});

    // Show "Sold" automatically once Stripe has a paid order for this painting
    fetch('/api/originals').then(function (r) {{ return r.ok ? r.json() : {{}}; }})
      .then(function (s) {{ if (s[title] === 'sold') markSold(); }}).catch(function () {{}});

    var params = new URLSearchParams(location.search);
    if (params.get('order') === 'cancelled' && params.get('cs')) {{
      // Buyer backed out of checkout: release the hold on the painting right away
      fetch('/api/release-checkout', {{ method: 'POST', headers: {{ 'Content-Type': 'application/json' }},
        body: JSON.stringify({{ session_id: params.get('cs') }}) }}).catch(function () {{}});
    }}
    if (params.get('order') === 'success') {{
      markSold();
      notice.textContent = 'Thank you! Your order is confirmed. A receipt is on its way to your email, and Avigail will be in touch about shipping.';
      notice.hidden = false;
    }}
    if (params.has('order')) history.replaceState({{}}, '', location.pathname);
  }})();
  </script>
  <script src="/assets/art-zoom.js"></script>
  <script src="/assets/sale-countdown.js"></script>
</body>
</html>
'''


def build():
    out_dir = ROOT / "originals"
    out_dir.mkdir(exist_ok=True)
    price = prices()
    built = []
    for o in ORIGINALS:
        if o["title"] not in price:
            raise SystemExit(f'"{o["title"]}" has no price in api/_originals.js')
        path = out_dir / f'{slug(o["title"])}.html'
        path.write_text(page(o, price[o["title"]]))
        built.append(path)
    return built


def urls():
    return [f'{SITE}/originals/{slug(o["title"])}' for o in ORIGINALS]


if __name__ == "__main__":
    for path in build():
        print("built", path.relative_to(ROOT))
