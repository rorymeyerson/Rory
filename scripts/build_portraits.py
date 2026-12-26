#!/usr/bin/env python3
"""Build one page per watercolor portrait: /portraits/<slug>  (portraits/<slug>.html).

Each page shows the painting large, a short story, the print sizes with an "Add to cart" button,
and the other portraits. Edit PORTRAITS below (the titles must match the site and
api/_finerworks.js exactly), then run:
    python3 scripts/build_pages.py      (builds these pages too, and the sitemap)
"""
import html
import json
from site_chrome import header, FOOTER, GUARANTEE
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://www.avigailmeyerson.com"
SERIES = "Gedolim Portraits"
# Keep in step with PRODUCTS.watercolor in index.html and PRICES in api/create-checkout-session.js
SIZES = [("10 × 14", 79), ("14 × 20", 129), ("18 × 26", 199)]


def special_prices(title):
    """Prices of a painting listed in SPECIAL_PRICES (api/create-checkout-session.js), else {}."""
    js = (ROOT / "api" / "create-checkout-session.js").read_text().split("const SPECIAL_PRICES", 1)[1].split("};", 1)[0]
    m = re.search(r"'" + re.escape(title) + r"': \{([^}]*)\}", js)
    return {k: int(v) for k, v in re.findall(r"'([^']+)': (\d+)", m.group(1))} if m else {}


def print_sizes(title, sizes=SIZES):
    """The sizes offered for one painting: a painting whose line in PRINT_SKUS
    (api/_finerworks.js) leaves a size out is not offered in that size."""
    special = special_prices(title)
    sizes = [(s, special.get(s, p)) for s, p in sizes]
    js = (ROOT / "api" / "_finerworks.js").read_text().split("const PRINT_SKUS", 1)[1].split("};", 1)[0]
    m = re.search(r"'" + re.escape(title) + r"': \{([^}]*)\}", js)
    if not m:
        return list(sizes)
    keys = re.findall(r"'([^']+)':", m.group(1))
    return [(s, p) for s, p in sizes if s in keys]

PORTRAITS = [
    {
        "title": "Chafetz Chaim",
        "name": "the Chafetz Chaim",
        "image": "chafetz-chaim",
        "alt": "Watercolor portrait of the Chafetz Chaim, an elderly rabbi with a white beard and dark yarmulke, over green and orange washes",
        "story": [
            "Rabbi Yisrael Meir Kagan (1838–1933) of Radin is known by the name of his first sefer, Chafetz Chaim, on the laws of guarding one’s speech. He also wrote the Mishnah Berurah, still the standard guide to daily halacha.",
            "Avigail paints him with a quiet, kindly face set in warm washes of orange and green.",
        ],
    },
    {
        "title": "Nesivos Shalom",
        "name": "the Nesivos Shalom",
        "image": "nesivos-shalom-display",
        "alt": "Watercolor portrait of the Nesivos Shalom, a white-bearded rabbi in a black hat and glasses, over washes of yellow, orange and green",
        "story": [
            "Rabbi Shalom Noach Berezovsky (1911–2000), the Slonimer Rebbe in Jerusalem, is remembered for Nesivos Shalom, his seforim on avodas Hashem that are learned around the world.",
            "Here he is in his black hat and glasses, against glowing orange and green.",
        ],
    },
    {
        "title": "Rabbi Lopiansky",
        "name": "Rabbi Lopiansky",
        "image": "rabbi-lopiansky-display",
        "alt": "Watercolor portrait of Rabbi Lopiansky, a bearded rabbi with glasses and a black yarmulke in a blue shirt, against soft washes of blue and rose",
        "story": [
            "Rabbi Aharon Lopiansky is the rosh yeshiva of the Yeshiva of Greater Washington, and a maggid shiur and speaker heard by thousands.",
            "Avigail catches him mid-thought, in loose washes of blue and rose.",
        ],
    },
    {
        "title": "Rabbi Dessler",
        "name": "Rabbi Dessler",
        "image": "rabbi-dessler",
        "alt": "Watercolor portrait of Rabbi Eliyahu Eliezer Dessler in a dark hat, against yellow, green and blue washes",
        "story": [
            "Rabbi Eliyahu Eliezer Dessler (1892–1953) was mashgiach of the Ponevezh Yeshiva in Bnei Brak. His mussar teachings, gathered by his students, became the classic Michtav Me’Eliyahu.",
            "Avigail sets him in a dark hat against bright yellow, green and blue.",
        ],
    },
    {
        "title": "Rabbi Jaeger",
        "name": "Rabbi Jaeger",
        "image": "rabbi-jaeger",
        "alt": "Watercolor portrait of Rabbi Naftali Jaeger, smiling in a brown hat, against pink, green and violet washes",
        "story": [
            "Rabbi Naftali Jaeger is the rosh yeshiva of Sh’or Yoshuv, the yeshiva serving the Far Rockaway and Five Towns community, founded by Rabbi Shlomo Freifeld.",
            "Avigail paints him warm and smiling in a brown hat, in a burst of pink, green and violet. It is one of her most colorful portraits.",
        ],
    },
    {
        "title": "Rabbi Shmuelevitz",
        "name": "Rabbi Shmuelevitz",
        "image": "new-watercolor-portrait",
        "alt": "Watercolor portrait of Rabbi Chaim Shmuelevitz in a black hat, resting his cheek on his hand, against teal-blue washes",
        "story": [
            "Rabbi Chaim Shmuelevitz (1902–1979) was rosh yeshiva of the Mir Yeshiva in Jerusalem; his mussar talks are collected in Sichos Mussar.",
            "Avigail paints him with his cheek resting on his hand, against cool teal-blue washes.",
        ],
    },
    {
        "title": "Rabbi Moshe Feinstein",
        "name": "Rabbi Moshe Feinstein",
        "image": "rabbi-feinstein",
        "alt": "Watercolor portrait of Rabbi Moshe Feinstein, pen in hand over an open sefer, against loose green washes",
        "story": [
            "Rabbi Moshe Feinstein (1895–1986), rosh yeshiva of Mesivtha Tifereth Jerusalem in New York, was the leading posek of his generation; his responsa fill the volumes of Igros Moshe.",
            "Here he sits with pen in hand over an open sefer, against loose green washes.",
        ],
    },
    {
        "title": "Chazon Ish",
        "name": "the Chazon Ish",
        "image": "chazon-ish-display",
        "alt": "Watercolor portrait of the Chazon Ish, an elderly rabbi with a white beard, round glasses and a gray hat, against orange and yellow washes",
        "story": [
            "Rabbi Avraham Yeshaya Karelitz (1878–1953) is known by the name of his seforim, Chazon Ish. From Bnei Brak, where he settled in 1933, he became a leading posek and guide of the Torah world in Eretz Yisrael.",
            "Avigail paints him in a gray hat and round glasses, against warm orange and yellow washes.",
        ],
    },
]


def slug(title):
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")


def page(p):
    e = html.escape
    s = slug(p["title"])
    url = f"{SITE}/portraits/{s}"
    sizes = print_sizes(p["title"])
    title = f'{p["title"]} Watercolor Portrait Print | Art by Avigail'
    desc = (f'Fine-art print of Avigail Meyerson’s hand-painted watercolor portrait of {p["name"]}. ' +
            (f'One size, ${sizes[0][1]}' if len(sizes) == 1 else
             f'{["One", "Two", "Three", "Four"][len(sizes) - 1]} sizes from ${sizes[0][1]}') +
            '; free US & Canada shipping over $100.')
    web, full = f'/assets/web/{p["image"]}.webp', f'/assets/{p["image"]}.jpg'
    schema = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Product",
                "name": f'{p["title"]} — watercolor portrait print',
                "description": " ".join(p["story"]),
                "image": SITE + full,
                "url": url,
                "brand": {"@type": "Brand", "name": "Art by Avigail"},
                "category": SERIES,
                "offers": {"@type": "AggregateOffer", "priceCurrency": "USD", "lowPrice": sizes[0][1],
                           "highPrice": sizes[-1][1], "offerCount": len(sizes), "availability": "https://schema.org/InStock"},
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": f"{SITE}/"},
                    {"@type": "ListItem", "position": 2, "name": "Prints", "item": f"{SITE}/prints"},
                    {"@type": "ListItem", "position": 3, "name": p["title"], "item": url},
                ],
            },
        ],
    }
    chips = "".join(
        f'<button type="button" data-size="{e(size)}" data-price="{price}" aria-pressed="false"><b>${price}</b>{e(size)} in</button>'
        for size, price in sizes)
    story = "".join(f"<p>{e(t)}</p>" for t in p["story"])
    others = "".join(
        f'<a class="other" href="/portraits/{slug(o["title"])}"><img src="/assets/web/{o["image"]}.webp" alt="" loading="lazy" decoding="async">'
        f'<span>{e(o["title"])}</span></a>' for o in PORTRAITS if o is not p)
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{e(title)}</title>
  <meta name="description" content="{e(desc)}">
  <link rel="canonical" href="{url}">
  <meta property="og:type" content="product">
  <meta property="og:site_name" content="Art by Avigail">
  <meta property="og:title" content="{e(p["title"])} — watercolor portrait print">
  <meta property="og:description" content="{e(desc)}">
  <meta property="og:image" content="{SITE}{full}">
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
    .portrait{{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(32px,6vw,72px);align-items:start;padding:28px 0 0}}
    .art{{margin:0;background:#fff;padding:clamp(12px,2vw,20px);border:1px solid var(--line);box-shadow:0 3px 0 #e6decf}}
    .art figcaption{{margin-top:10px;font-size:.85rem;color:var(--muted);text-align:center}}
    .info h1{{margin:12px 0 18px;font-size:clamp(2.4rem,5vw,3.6rem);line-height:1}}
    .story p{{margin:0 0 14px;font-size:1.12rem;color:#43352e}}
    .buy{{margin-top:26px;padding-top:24px;border-top:1px solid var(--line)}}
    .buy-label{{margin:0 0 10px;font:600 .78rem/1.2 "DM Sans",sans-serif;letter-spacing:.16em;text-transform:uppercase;color:var(--muted)}}
    .sizes{{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}}
    .sizes button{{display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 6px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);font:500 .9rem/1.1 "DM Sans",sans-serif;cursor:pointer}}
    .sizes button b{{font-size:1.1rem}}
    .sizes button[aria-pressed="true"]{{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}}
    .sizes.invalid button{{border-color:#a0522d}}
    .buy-row{{display:flex;align-items:center;gap:14px;margin-top:18px;flex-wrap:wrap}}
    .buy-row .btn{{flex:1;min-width:200px}}
    .facts{{margin:18px 0 0;padding:0;list-style:none;color:var(--muted);font-size:.95rem}}
    .facts li{{padding:3px 0}}
    .facts li::before{{content:"· ";color:var(--gold)}}
    .commission{{margin-top:22px;padding:16px 18px;background:var(--paper);border-radius:8px;font-size:.98rem}}
    .more{{margin-top:80px}}
    .more h2{{font-size:clamp(1.8rem,3.5vw,2.4rem);margin:8px 0 22px}}
    .others{{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:16px}}
    .other{{text-decoration:none;font-size:.95rem}}
    .other img{{aspect-ratio:3/4;object-fit:cover;width:100%;margin-bottom:8px;border:1px solid var(--line);background:#fff}}
    .other:hover span{{text-decoration:underline;text-underline-offset:3px}}
    .delivery{{margin:14px 0 0;font-weight:600;color:var(--ink);font-size:.98rem}}
    .m-buy{{display:none}}
    @media (max-width:860px){{.portrait{{grid-template-columns:1fr}}.others{{grid-template-columns:repeat(3,minmax(0,1fr))}}
      .m-buy:not([hidden]){{display:flex;position:fixed;z-index:20;left:0;right:0;bottom:0;align-items:center;justify-content:space-between;gap:12px;
        padding:10px 16px calc(10px + env(safe-area-inset-bottom,0px));background:rgba(251,249,245,.97);border-top:1px solid var(--line);box-shadow:0 -6px 18px rgba(39,29,25,.08)}}
      .m-buy span{{font-size:.95rem}} .m-buy b{{font-size:1.15rem}} .m-buy .btn{{min-height:44px;padding:0 20px}}
      body.has-m-buy footer{{padding-bottom:90px}}}}
    @media (max-width:460px){{.sizes{{grid-template-columns:repeat(2,minmax(0,1fr))}}}}
  </style>
</head>
<body>
  <div class="wrap">
{header()}
    <p class="crumbs"><a href="/">Home</a> / <a href="/prints">Prints</a> / {e(p["title"])}</p>

    <main class="portrait">
      <figure class="art">
        <div class="zoom" data-full="{full}"><img src="{web}" alt="{e(p["alt"])}"><span class="wm" aria-hidden="true">Art by Avigail</span><p class="zoom-hint" aria-hidden="true">Hover to magnify</p></div>
        <figcaption>© Avigail Meyerson · Art by Avigail</figcaption>
      </figure>
      <div class="info">
        <p class="kicker">{SERIES} · Watercolor</p>
        <h1>{e(p["title"])}</h1>
        <div class="story">{story}</div>
        <div class="m-buy" hidden><span><b>From ${sizes[0][1]}</b> · {len(sizes)} size{"s" if len(sizes) > 1 else ""}</span><button class="btn btn-primary" type="button">Choose a size</button></div>
        <div class="buy" id="buy" data-artwork="{e(p["title"])}" data-image="{SITE}{full}" data-thumb="{web}" data-url="/portraits/{s}">
          <p class="buy-label" id="size-label">Choose a print size (inches)</p>
          <div class="sizes" role="group" aria-labelledby="size-label">{chips}</div>
          <div class="buy-row">
            <div class="qty" role="group" aria-label="Quantity">
              <button type="button" data-step="-1" aria-label="One fewer" disabled>−</button>
              <output aria-live="polite">1</output>
              <button type="button" data-step="1" aria-label="One more">+</button>
            </div>
            <button class="btn btn-primary add" type="button">Add to cart</button>
          </div>
          <p class="error" role="alert" hidden></p>
          <p class="delivery">Printed to order · arrives in 5–7 business days</p>
          {GUARANTEE}
          <ul class="facts">
            <li>Printed from Avigail’s original hand-painted watercolor</li>
            <li>Unframed</li>
            <li>Ships to the US &amp; Canada · free on orders of $100 or more, otherwise $10</li>
            <li>Sending it as a gift? Enter their address at checkout and it ships straight to them</li>
          </ul>
          <p class="commission">Want the original, or a portrait of your own rav or zaidy? <a href="/commissions">Commission a painting</a>.</p>
        </div>
      </div>
    </main>

    <section class="more" aria-labelledby="more-title">
      <p class="kicker">{SERIES}</p>
      <h2 id="more-title">More portraits</h2>
      <div class="others">{others}</div>
    </section>
  </div>

{FOOTER}

  <script>
  (function () {{
    var box = document.querySelector('.buy'), sizes = box.querySelector('.sizes'), out = box.querySelector('output');
    var minus = box.querySelector('[data-step="-1"]'), plus = box.querySelector('[data-step="1"]'), err = box.querySelector('.error');
    var chosen = null, qty = 1, max = (window.Cart && Cart.MAX_QTY) || 5;
    sizes.addEventListener('click', function (e) {{
      var b = e.target.closest('button'); if (!b) return;
      chosen = b; sizes.classList.remove('invalid'); err.hidden = true;
      sizes.querySelectorAll('button').forEach(function (x) {{ x.setAttribute('aria-pressed', String(x === b)); }});
    }});
    if (sizes.firstElementChild) sizes.firstElementChild.click();  // start with the first size (10 × 14) chosen
    // Phones: keep the price and a "Choose a size" button on screen until the buying section shows
    var mbuy = document.querySelector('.m-buy');
    if (mbuy && 'IntersectionObserver' in window) {{
      mbuy.hidden = false; document.body.classList.add('has-m-buy');
      mbuy.querySelector('button').addEventListener('click', function () {{ box.scrollIntoView({{ behavior: 'smooth', block: 'center' }}); }});
      new IntersectionObserver(function (en) {{ en.forEach(function (x) {{ mbuy.hidden = x.isIntersecting || x.boundingClientRect.top < 0; }}); }}).observe(box);
    }}
    box.querySelector('.qty').addEventListener('click', function (e) {{
      var b = e.target.closest('[data-step]'); if (!b) return;
      qty = Math.max(1, Math.min(max, qty + Number(b.dataset.step)));
      out.textContent = qty; minus.disabled = qty <= 1; plus.disabled = qty >= max;
    }});
    box.querySelector('.add').addEventListener('click', function () {{
      if (!chosen) {{ sizes.classList.add('invalid'); err.textContent = 'Please choose a size.'; err.hidden = false; return; }}
      var ok = window.Cart && Cart.add({{ product: 'watercolor', artwork: box.dataset.artwork, size: chosen.dataset.size,
        price: Number(chosen.dataset.price), qty: qty, image: box.dataset.image, thumb: box.dataset.thumb, url: box.dataset.url }});
      if (!ok) {{ err.textContent = 'Your cart is full (10 different prints). Please check out or remove something first.'; err.hidden = false; return; }}
      Cart.toast('Added: ' + box.dataset.artwork + ', ' + chosen.dataset.size + ' in' + (qty > 1 ? ' × ' + qty : ''));
    }});
  }})();
  </script>
  <script src="/assets/art-zoom.js"></script>
  <script src="/assets/sale-countdown.js"></script>
</body>
</html>
'''


def build():
    out_dir = ROOT / "portraits"
    out_dir.mkdir(exist_ok=True)
    built = []
    for p in PORTRAITS:
        path = out_dir / f'{slug(p["title"])}.html'
        path.write_text(page(p))
        built.append(path)
    return built


def urls():
    return [f'{SITE}/portraits/{slug(p["title"])}' for p in PORTRAITS]


if __name__ == "__main__":
    for path in build():
        print("built", path.relative_to(ROOT))
