#!/usr/bin/env python3
"""Build the sample kesubah pages: /samples/<slug>  (samples/<slug>.html).

A sample is a printed kesubah people can order to feel the paper and see the lettering.
It is not a kesubah for a wedding, and the page says so. The page reuses the portrait page
(build_portraits.py) with its own words. Price: PRICES.sample in api/create-checkout-session.js
and assets/cart.js. FinerWorks product: SAMPLE_SKUS in api/_finerworks.js.
Search engines are asked not to list these pages, and they are left out of the sitemap.
Run:  python3 scripts/build_pages.py
"""
import html
import pathlib
import re
import build_portraits as bp

ROOT = pathlib.Path(__file__).resolve().parent.parent
SAMPLES = [{
    "slug": "kesubah",
    "title": "Sample Kesubah",
    "size": "12 × 16",
    "image": "sample-kesubah",
    "alt": "Sample kesubah with black Hebrew lettering between two tall stems of line-drawn flowers on white",
    "story": ["Thinking about a kesubah? Order this 12 by 16 inch sample to feel the paper and see the lettering up close.",
              "Hand-drawn flowers frame the words, under the verse “Ani l’dodi v’dodi li,” I am my beloved’s and my beloved is mine."],
}]


def price():
    js = (ROOT / "api" / "create-checkout-session.js").read_text()
    return {k: int(v) for k, v in re.findall(r"'([^']+)': (\d+)", re.search(r"\n  sample: \{([^}]*)\}", js).group(1))}


def page(s):
    e, usd = html.escape, price()[s["size"]]
    p = {"title": s["title"], "name": s["title"], "image": s["image"], "alt": s["alt"], "story": s["story"]}
    doc = bp.page(p)
    url = f'{bp.SITE}/samples/{s["slug"]}'
    title = f'{s["title"]} | Art by Avigail'
    desc = f'A printed {s["size"]} in sample kesubah by Avigail Meyerson, ${usd}: feel the paper and see the lettering before you order your own.'

    def sub(pattern, repl, count=1):
        nonlocal doc
        doc, n = re.subn(pattern, lambda m: repl, doc, flags=re.S)
        assert n == count, (pattern, n)

    old = re.escape(f'/portraits/{bp.slug(s["title"])}')
    sub(r"<title>.*?</title>", f'<title>{e(title)}</title>\n  <meta name="robots" content="noindex">')
    sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{e(desc)}">')
    sub(r'<meta property="og:title" content="[^"]*">', f'<meta property="og:title" content="{e(s["title"])}">')
    sub(r'<meta property="og:description" content="[^"]*">', f'<meta property="og:description" content="{e(desc)}">')
    sub(r'  <script type="application/ld\+json">.*?</script>\n', "")
    sub(re.escape(bp.SITE) + old, url, 2)
    sub(r'data-url="' + old + '"', f'data-url="/samples/{s["slug"]}"')
    sub(r'<a href="/prints">Prints</a> / ', '<a href="/kesubahs">Kesubahs</a> / ')
    sub(r'<p class="kicker">[^<]*· Watercolor</p>', '<p class="kicker">Kesubahs · Sample print · 12 by 16 in</p>')
    sub(r'<div class="m-buy" hidden>.*?</div>', f'<div class="m-buy" hidden><span><b>${usd}</b> · {e(s["size"].replace('×', 'by'))} in</span><button class="btn btn-primary" type="button">Order a sample</button></div>')
    sub(r'Choose a print size \(inches\)', "Sample size (inches)")
    sub(r'(?<=aria-labelledby="size-label">)<button.*?(?=</div>)', f'<button type="button" data-size="{e(s["size"])}" data-price="{usd}" aria-pressed="false"><b>${usd}</b>{e(s["size"].replace('×', 'by'))} in</button>')
    sub(r"<li>Printed from Avigail’s original hand-painted watercolor</li>",
        "<li><strong>For viewing only.</strong> This is a sample, not a kesubah to use at a wedding</li>\n            <li>Printed from Avigail’s original drawing</li>")
    sub(r'<p class="commission">.*?</p>', '<p class="commission">Ready for your own? Every wedding kesubah is painted by hand for the couple. <a href="/commissions#custom-kesubah">Request a custom kesubah</a>.</p>')
    sub(r'\n    <section class="more".*?</section>', "")
    sub(r"product: 'watercolor'", "product: 'sample'")
    return doc


def build():
    out = ROOT / "samples"
    out.mkdir(exist_ok=True)
    built = []
    for s in SAMPLES:
        path = out / f'{s["slug"]}.html'
        path.write_text(page(s))
        built.append(path)
    return built


if __name__ == "__main__":
    for path in build():
        print("built", path.relative_to(ROOT))
