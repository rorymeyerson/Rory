"""Shared header and footer for the standalone pages (/portraits/*, /originals/*, /cart, policy pages, 404).

Same menu as the main pages, so a buyer can reach About, Kesubahs or Commission from anywhere.
"""

MENU = [
    ("/about", "About"),
    ("/collection", "Collection"),
    ("/kesubahs", "Kesubahs"),
    ("/prints", "Prints"),
    ("/commissions", "Commission"),
    ("/commissions#call", "Request a call"),
]


def header(cart=True):
    links = "".join(f'\n        <a href="{href}">{label}</a>' for href, label in MENU)
    if cart:
        links += '\n        <a href="/cart" data-cart-link data-cart-always>Cart<span class="cart-count" data-cart-count>0</span></a>'
    return f'''    <header class="site-head">
      <a class="logo" href="/" aria-label="Art by Avigail home"><span>Art by</span><img src="/assets/web/avigail-logo.webp" alt="" width="986" height="429"></a>
      <nav class="head-links" aria-label="Main">{links}
      </nav>
    </header>'''


FOOTER = '''  <footer><div class="wrap">
    <p class="foot-links"><a href="/shipping-returns">Shipping &amp; returns</a><a href="/shipping-returns#guarantee">Satisfaction guarantee</a><a href="/privacy">Privacy</a><a href="mailto:meyersonavigail@gmail.com">meyersonavigail@gmail.com</a></p>
    <p>© Avigail Meyerson · Art by Avigail · All artwork is the original work of Avigail Meyerson and protected by copyright.</p>
  </div></footer>'''

GUARANTEE = ('<p class="guarantee"><img src="/assets/guarantee-seal.svg" alt="" width="56" height="56">'
             '<span><strong>100% satisfaction guarantee.</strong> Not happy with your print? You get 100% of your money back. '
             '<a href="/shipping-returns#guarantee">Details</a></span></p>')
