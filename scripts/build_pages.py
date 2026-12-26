#!/usr/bin/env python3
"""Build the section pages (about, collection, kesubahs, prints, commissions) from index.html.

index.html is the one source of truth. Each section page is a copy of it with:
  - its own <title>, description, canonical link and social-preview tags (what Google shows),
  - a page heading and short introduction in place of the homepage's Kotel opening,
  - the relevant section moved to the top and the right collection tab opened.

Run this after every change to index.html:
    python3 scripts/build_pages.py
"""
import html
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_schema  # noqa: E402  (structured data for Google / AI answer engines)
import build_samples  # noqa: E402  (sample kesubah pages: /samples/<name>)
import build_portraits  # noqa: E402  (one page per watercolor portrait: /portraits/<name>)
import build_originals  # noqa: E402  (one page per original for sale: /originals/<name>)
import build_policies  # noqa: E402  (/shipping-returns, /privacy, 404 page)

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://www.avigailmeyerson.com"

PAGES = [
    {
        "slug": "about",
        "title": "About Avigail Meyerson | Art by Avigail",
        "description": "Meet Avigail Meyerson, an artist from New Jersey who paints portraits, holy scenes, Judaica and kesubahs in oil and watercolor.",
        "image": "/assets/avigail-portrait.jpg",
        "kicker": "Meet Avigail",
        "h1": "About the Artist",
        "lede": "The artist behind Art by Avigail: portraits, holy scenes, Judaica and kesubahs in oil and watercolor.",
        "first": "about",
        "tab": None,
        "body_class": "subpage subpage-about",
        "drop": ["about-gallery", "faq"],
        "faq": None,
        "next": ["collection", "commission", "prints"],
    },
    {
        "slug": "collection",
        "title": "Collection of Paintings | Art by Avigail",
        "description": "Browse Avigail Meyerson's watercolor portraits, original oil paintings and kesubahs, with fine-art prints of selected works.",
        "kicker": "Selected paintings",
        "h1": "The Collection",
        "lede": "Watercolor portraits, original oil paintings and kesubahs by Avigail Meyerson. Select a piece for a closer look, its story and print sizes.",
        "image": "/assets/hero-kotel-gallery.jpg",
        "first": "collection",
        "tab": "watercolor",
        "body_class": "subpage subpage-collection",
        "drop": ["about"],
        "faq": ['sizes', 'ship', 'delivery', 'gift', 'guarantee', 'orig', 'comm'],
        "next": ['prints', 'kesubahs', 'commission'],
    },
    {
        "slug": "kesubahs",
        "title": "Hand-Painted Kesubahs | Art by Avigail",
        "description": "Hand-painted kesubahs by Avigail Meyerson: the words of your kesubah set within her original watercolor art, painted by hand for your wedding.",
        "image": "/assets/kesubah-mountains.jpg",
        "from": "kesubah",
        "kicker": "Kesubahs",
        "h1": "Hand-Painted Kesubahs",
        "lede": "Each kesubah sets the words of the kesubah within Avigail's original watercolor artwork, painted by hand. See one you love? Tap “Get one like this” and Avigail will paint one for your wedding, or start from your own idea.",
        "first": "collection",
        "tab": "kesubahs",
        "body_class": "subpage subpage-collection",
        "drop": ["about"],
        "faq": ['kes', 'comm'],
        "next": ['custom-kesubah', 'prints', 'about'],
    },
    {
        "slug": "prints",
        "title": "Gedolim Portrait Prints | Art by Avigail",
        "description": "Fine-art prints of Avigail Meyerson's watercolor portraits in three sizes from $79, with free shipping to the US and Canada on orders of $100 or more.",
        "kicker": "Prints",
        "h1": "Fine-Art Prints",
        "lede": "Prints of Avigail's watercolor portraits in three sizes, from $79. Free shipping to the US and Canada on orders of $100 or more.",
        "image": "/assets/chafetz-chaim.jpg",
        "first": "collection",
        "tab": "prints",
        "body_class": "subpage subpage-collection",
        "drop": ["about"],
        "faq": ['sizes', 'ship', 'delivery', 'gift', 'guarantee', 'more'],
        "next": ['collection', 'kesubahs', 'commission'],
    },
    {
        "slug": "commissions",
        "title": "Commission a Painting or Kesubah | Art by Avigail",
        "description": "Commission an original painting or kesubah from Avigail Meyerson: a personal conversation, a sketch for your approval, then a piece painted by hand.",
        "image": "/assets/oil-portrait-blue.jpg",
        "ctas": True,
        "kicker": "Commissions",
        "h1": "Commission a Painting",
        "lede": "Every commission begins with a conversation about your vision, the people or places that matter to you, and the space it will live in. Avigail prepares a sketch for your approval, then paints your piece by hand.",
        "first": "collection",
        "tab": "commission-info",
        "body_class": "subpage subpage-collection",
        "drop": ["about"],
        "faq": ['comm', 'orig', 'kes'],
        "next": ['collection', 'kesubahs', 'about'],
    },
]


# Each section page shows only its own content, then a "Keep exploring" strip (no repeated bio / FAQ)
NEXT_CARDS = {
    "collection": ("/collection", "Collection", "Original oils, watercolors and kesubahs", "See the collection"),
    "prints": ("/prints", "Prints", "Watercolor portraits from $79", "Shop prints"),
    "kesubahs": ("/kesubahs", "Kesubahs", "Hand-painted kesubahs, painted to order", "See kesubahs"),
    "commission": ("/commissions", "Commission a piece", "A painting or kesubah made for you", "Start a commission"),
    "custom-kesubah": ("/commissions", "Custom kesubah", "Your own landscape and colors, painted by hand", "Request a custom kesubah"),
    "about": ("/about", "About Avigail", "The artist and her story", "Meet Avigail"),
}
FAQ_QUESTIONS = {
    "sizes": "What print sizes", "ship": "Where do prints ship", "more": "Can I order more than one",
    "kes": "How do names and dates go", "comm": "Does Avigail accept commissions", "orig": "Can original paintings be shipped",
    "delivery": "How long does delivery take", "guarantee": "What if I’m not happy", "gift": "Can I send a print as a gift",
}
ABOUT_LINK_FIX = """  <script>
    // The About page has no gallery or form: let in-page shortcuts link to their own pages instead
    document.querySelectorAll('[data-book-call],[data-open-commission-form],[data-open-commissions],[data-hero-tab]').forEach(function (a) {
      ['data-book-call','data-open-commission-form','data-open-commissions','data-hero-tab'].forEach(function (k) { a.removeAttribute(k); });
      if (a.getAttribute('href') && a.getAttribute('href').charAt(0) === '#') a.setAttribute('href', '/commissions');
    });
  </script>
"""


def drop_section(doc, sid):
    m = re.search(r'\n\s*<section [^>]*id="%s"[^>]*>.*?</section>\n' % sid, doc, re.S)
    assert m, f"no section #{sid}"
    return doc[:m.start()] + "\n" + doc[m.end():], m.group(0)


def trim(doc, page):
    for sid in page.get("drop", []):
        if sid == "about-gallery":
            # Keep the (hidden) collection section only for the commission form the page script expects; no artwork
            doc, sec = drop_section(doc, "collection")
            sec = re.sub(r'\s*<figure class="art-card".*?</figure>', "", sec, flags=re.S)
            sec = re.sub(r'\s*<div class="collection-intro">.*?\n      </div>\n', "\n", sec, count=1, flags=re.S)
            sec = sec.replace('id="collection" aria-labelledby="collection-title"', 'id="collection" hidden', 1)
            sec = sec.replace("    <section", "    <!-- Kept only for the commission form the page script expects; no artwork here (it lives on /collection) -->\n    <section", 1)
            page["_held"] = sec.lstrip("\n")
        else:
            doc, _ = drop_section(doc, sid)
    if page.get("faq"):
        m = re.search(r'(<div class="faq-list">)(.*?)(\n        </div>\n      </div>\n    </section>)', doc, re.S)
        items = re.findall(r"\s*<details>.*?</details>", m.group(2), re.S)
        comment = re.search(r"\s*<!--.*?-->", m.group(2), re.S)
        keep = []
        for k in page["faq"]:
            hit = [i for i in items if FAQ_QUESTIONS[k] in i]
            assert len(hit) == 1, (page["slug"], k)
            keep.append(hit[0])
        doc = doc[:m.start()] + m.group(1) + (comment.group(0) if comment else "") + "".join(keep) + m.group(3) + doc[m.end():]
    cards = "".join('\n          <a class="next-card" href="%s"><strong>%s</strong><span>%s</span><em>%s &rarr;</em></a>' % NEXT_CARDS[k]
                    for k in page["next"])
    strip = (page.pop("_held", "") + '    <section class="next-step" aria-labelledby="next-title">\n      <div class="section">\n'
             '        <p class="section-label" id="next-title">Keep exploring</p>\n        <div class="next-links">' + cards +
             "\n        </div>\n      </div>\n    </section>\n  </main>")
    assert doc.count("  </main>") == 1
    doc = doc.replace("  </main>", strip, 1)
    if page["slug"] == "about":
        i = doc.index("  </main>") + len("  </main>")
        j = doc.rfind("\n", 0, doc.index("<script", i)) + 1
        doc = doc[:j] + ABOUT_LINK_FIX + doc[j:]
    return doc


def cut_section(doc, start_marker):
    """Return (doc_without_section, section_text) for a top-level <section> starting at start_marker."""
    a = doc.index(start_marker)
    b = doc.index("    </section>\n", a) + len("    </section>\n")
    return doc[:a] + doc[b:], doc[a:b]


def set_meta(doc, page):
    url = f"{SITE}/{page['slug']}"
    t, d = html.escape(page["title"]), html.escape(page["description"])
    subs = [
        (r"<title>.*?</title>", f"<title>{t}</title>"),
        (r'<meta name="description" content="[^"]*" />', f'<meta name="description" content="{d}" />'),
        (r'<link rel="canonical" href="[^"]*" />', f'<link rel="canonical" href="{url}" />'),
        (r'<meta property="og:title" content="[^"]*" />', f'<meta property="og:title" content="{t}" />'),
        (r'<meta property="og:description" content="[^"]*" />', f'<meta property="og:description" content="{d}" />'),
        (r'<meta property="og:url" content="[^"]*" />', f'<meta property="og:url" content="{url}" />'),
        (r'<meta name="twitter:title" content="[^"]*" />', f'<meta name="twitter:title" content="{t}" />'),
        (r'<meta name="twitter:description" content="[^"]*" />', f'<meta name="twitter:description" content="{d}" />'),
    ]
    if page.get("image"):  # each page shares its own picture
        img = SITE + page["image"]
        subs += [(r'<meta property="og:image" content="[^"]*" />', f'<meta property="og:image" content="{img}" />'),
                 (r'<meta name="twitter:image" content="[^"]*" />', f'<meta name="twitter:image" content="{img}" />')]
    for pattern, repl in subs:
        doc, n = re.subn(pattern, repl, doc, count=1, flags=re.S)
        assert n == 1, f"could not set {pattern} on {page['slug']}"
    return doc


def build(page, source):
    doc = set_meta(source, page)
    doc = build_schema.apply(doc, page["slug"], page["title"], page["description"])

    # Replace the homepage opening with this page's heading and introduction
    doc, _hero = cut_section(doc, '    <section class="hero"')
    extra = ""
    if page.get("from"):  # "From $X", filled in by the page script once the price is set
        extra += f'\n        <p class="page-from" data-from-price="{page["from"]}" hidden></p>'
    if page.get("ctas"):
        extra += ('\n        <div class="page-ctas"><a class="cta cta-primary" href="#cm-form" data-scroll="cm-form">Start your request</a>'
                  '<a class="cta" href="/commissions#call" data-book-call>Request a call</a></div>')
    intro = f'''    <section class="page-intro" aria-labelledby="page-title">
      <div class="page-intro-inner">
        <p class="section-label">{html.escape(page["kicker"])}</p>
        <h1 id="page-title">{html.escape(page["h1"])}</h1>
        <p class="page-lede">{html.escape(page["lede"])}</p>{extra}
      </div>
    </section>
'''
    # Put the page's own section directly after the introduction
    doc, first = cut_section(doc, f'    <section class="section" id="{page["first"]}"' if page["first"] == "collection"
                             else f'    <section class="about-wrap" id="{page["first"]}"')
    # The about section is hidden on the home page; the About page shows it
    first = first.replace('aria-labelledby="about-title" hidden>', 'aria-labelledby="about-title">')
    anchor = '  <main id="top">\n'
    assert doc.count(anchor) == 1
    doc = doc.replace(anchor, anchor + intro + "\n" + first + "\n", 1)

    attrs = f' class="{page["body_class"]}" data-page="{page["slug"]}"'
    if page["tab"]:
        attrs += f' data-open-tab="{page["tab"]}"'
    assert doc.count("<body>") == 1
    doc = doc.replace("<body>", f"<body{attrs}>", 1)

    doc = trim(doc, page)
    out = ROOT / f'{page["slug"]}.html'
    out.write_text(doc)
    return out


def write_sitemap(today):
    urls = ([f"{SITE}/"] + [f"{SITE}/{p['slug']}" for p in PAGES] + build_portraits.urls() + build_originals.urls()
            + build_policies.urls())
    rows = "\n".join(
        f"  <url>\n    <loc>{u}</loc>\n    <lastmod>{today}</lastmod>\n    <changefreq>monthly</changefreq>\n"
        f"    <priority>{'1.0' if u.endswith('/') else '0.7' if ('/portraits/' in u or '/originals/' in u) else '0.8'}</priority>\n  </url>"
        for u in urls
    )
    (ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + rows + "\n</urlset>\n"
    )


if __name__ == "__main__":
    import datetime
    # Refresh the homepage's structured data first, then build the section pages from it
    index = ROOT / "index.html"
    source = index.read_text()
    source = build_schema.apply(source, None, *build_schema.page_meta(source))
    index.write_text(source)
    print("updated index.html structured data")
    for page in PAGES:
        print("built", build(page, source).name)
    for path in build_portraits.build():
        print("built", path.relative_to(ROOT))
    for path in build_samples.build():
        print("built", path.relative_to(ROOT))
    for path in build_originals.build():
        print("built", path.relative_to(ROOT))
    for path in build_policies.build():
        print("built", path.relative_to(ROOT))
    write_sitemap(datetime.date.today().isoformat())
    print("updated sitemap.xml")
