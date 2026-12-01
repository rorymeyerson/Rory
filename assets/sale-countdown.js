/*
 * Chanukah sale countdown bar — shown at the top of every page until the sale ends.
 * To change the end time, edit SALE_END below. After it passes, the bar removes
 * itself (and any [data-chanukah] elements) and the site looks exactly as before.
 */
(function () {
  var SALE_END = new Date('2026-12-12T00:00:00+02:00'); // end of Friday, December 11 (Israel time)
  var onSalePage = /\/chanukah-sale(\.html)?\/?$/.test(location.pathname);

  if (new Date() >= SALE_END) return;

  var css =
    '.cd-bar{position:sticky;top:0;z-index:60;background:#271d19;color:#f5f0e8;font:500 .95rem/1.2 "DM Sans",system-ui,sans-serif}' +
    '.cd-bar .cd-in{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px 18px;width:min(1120px,100% - 40px);margin-inline:auto;padding:10px 0;text-align:center}' +
    '.cd-bar .cd-label{letter-spacing:.04em}' +
    '.cd-bar .cd-label b{color:#e3b56a;font-weight:600}' +
    '.cd-bar .cd-clock{display:flex;gap:8px;font-variant-numeric:tabular-nums}' +
    '.cd-bar .cd-unit{display:flex;align-items:baseline;gap:3px;padding:4px 9px;border:1px solid rgba(245,240,232,.25);border-radius:6px}' +
    '.cd-bar .cd-unit span{font:600 1.15rem/1 "DM Sans",system-ui,sans-serif;color:#e3b56a}' +
    '.cd-bar .cd-unit small{font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;opacity:.75}' +
    '.cd-bar a{color:#f5f0e8;font-weight:600;text-decoration:underline;text-underline-offset:3px}' +
    '.cd-bar a:hover{color:#e3b56a}' +
    '@media (max-width:560px){.cd-bar .cd-cta{display:none}.cd-bar .cd-in{gap:6px 12px}}' +
    /* keep the site's own sticky nav and anchor jumps below the bar */
    'html.has-cd{scroll-padding-top:var(--cd-h,0px)}' +
    'html.has-cd .site-nav{top:var(--cd-h,0px)}';

  var style = document.createElement('style');
  style.id = 'cd-style';
  style.textContent = css;
  document.head.appendChild(style);

  var bar = document.createElement('div');
  bar.className = 'cd-bar';
  bar.id = 'sale-countdown';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Chanukah sale countdown');
  bar.innerHTML =
    '<div class="cd-in">' +
      '<span class="cd-label"><b>Chanukah Sale</b> ends in</span>' +
      '<span class="cd-clock">' +
        '<span class="cd-unit"><span data-u="d">0</span><small>days</small></span>' +
        '<span class="cd-unit"><span data-u="h">00</span><small>hrs</small></span>' +
        '<span class="cd-unit"><span data-u="m">00</span><small>min</small></span>' +
        '<span class="cd-unit"><span data-u="s">00</span><small>sec</small></span>' +
      '</span>' +
      '<a class="cd-cta" href="' + (onSalePage ? '#offers' : '/chanukah-sale') + '">Shop the sale &rarr;</a>' +
    '</div>';
  document.body.insertBefore(bar, document.body.firstChild);
  document.documentElement.classList.add('has-cd');

  function setHeight() {
    document.documentElement.style.setProperty('--cd-h', bar.offsetHeight + 'px');
  }
  setHeight();
  window.addEventListener('resize', setHeight);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(setHeight);

  var el = {};
  ['d', 'h', 'm', 's'].forEach(function (u) { el[u] = bar.querySelector('[data-u="' + u + '"]'); });
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function endSale() {
    clearInterval(timer);
    window.removeEventListener('resize', setHeight);
    bar.remove();
    style.remove();
    document.documentElement.classList.remove('has-cd');
    document.documentElement.style.removeProperty('--cd-h');
    document.querySelectorAll('[data-chanukah]').forEach(function (n) { n.remove(); });
    if (onSalePage) location.reload(); // sale page swaps to its "sale has ended" message on load
  }

  function tick() {
    var left = Math.max(0, Math.floor((SALE_END - new Date()) / 1000));
    el.d.textContent = Math.floor(left / 86400);
    el.h.textContent = pad(Math.floor(left % 86400 / 3600));
    el.m.textContent = pad(Math.floor(left % 3600 / 60));
    el.s.textContent = pad(left % 60);
    if (left === 0) endSale();
  }
  var timer = setInterval(tick, 1000);
  tick();
})();
