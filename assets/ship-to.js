/*
 * Shipping address step, before payment.
 *   ShipTo.ask()    -> opens the address window; resolves to a checked address, or null if closed
 *   ShipTo.check(a) -> null if the address is fine, else { field, message, state? }
 * The same check runs again on the server (api/create-checkout-session.js), and the owner page
 * uses it to flag older orders. It catches a ZIP code that belongs to another state, which
 * Stripe's own form lets through.
 */
(function (root) {
  // First three digits of every US ZIP code and the state(s) it belongs to.
  var ZIPS = '005:NY 006-007:PR 008:VI 009:PR 010-027:MA 028-029:RI 030-038:NH 039-049:ME 050-054:VT 055:MA 056-059:VT 060-062:CT 063:CT/NY 064-069:CT 070-089:NJ 090-098:AE 099:AE/NJ 100-149:NY 150-196:PA 197-199:DE 200:DC 201:VA 202-204:DC 205:DC/MD/VA 206-212:MD 214-219:MD 220-246:VA 247-268:WV 270-289:NC 290-299:SC 300-319:GA 320-339:FL 340:AA 341-342:FL 344:FL 346-347:FL 349:FL 350-352:AL 354-369:AL 370-385:TN 386-397:MS 398-399:GA 400-418:KY 420-427:KY 430-459:OH 460-479:IN 480-499:MI 500-516:IA 520-528:IA 530-532:WI 534-535:WI 537-549:WI 550-551:MN 553-567:MN 569:DC 570-577:SD 580-588:ND 590-599:MT 600-620:IL 622-629:IL 630-631:MO 633-641:MO 644-658:MO 660-662:KS 664-679:KS 680-681:NE 683-693:NE 700-701:LA 703-708:LA 710-714:LA 716-725:AR 726:AR/MO 727-729:AR 730-731:OK 733:TX 734-738:OK 739:OK/TX 740-741:OK 743-749:OK 750-770:TX 772-799:TX 800-816:CO 820-831:WY 832-833:ID 834:ID/WY 835-838:ID 840-847:UT 850-853:AZ 855-857:AZ 859-860:AZ 863-865:AZ 870-871:NM 873-884:NM 885:TX 888:DC 889-891:NV 893-895:NV 897-898:NV 900-908:CA 910-928:CA 930-961:CA 962-966:AP 967:AS/HI 968:HI 969:FM/GU/MH/MP/PW 970-979:OR 980-986:WA 988-994:WA 995-999:AK';
  var STATES = 'AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,DC District of Columbia,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming,PR Puerto Rico,GU Guam,VI U.S. Virgin Islands,AS American Samoa,MP Northern Mariana Islands,AA Armed Forces Americas,AE Armed Forces Europe,AP Armed Forces Pacific';
  var PROVINCES = 'AB Alberta,BC British Columbia,MB Manitoba,NB New Brunswick,NL Newfoundland and Labrador,NT Northwest Territories,NS Nova Scotia,NU Nunavut,ON Ontario,PE Prince Edward Island,QC Quebec,SK Saskatchewan,YT Yukon';
  // First letter of a Canadian postal code
  var POSTAL = { A: 'NL', B: 'NS', C: 'PE', E: 'NB', G: 'QC', H: 'QC', J: 'QC', K: 'ON', L: 'ON', M: 'ON', N: 'ON', P: 'ON', R: 'MB', S: 'SK', T: 'AB', V: 'BC', X: 'NT/NU', Y: 'YT' };

  var list = function (s) { return s.split(',').map(function (x) { return [x.slice(0, 2), x.slice(3)]; }); };
  var REGIONS = { US: list(STATES), CA: list(PROVINCES) };
  var nameOf = function (country, code) {
    var hit = (REGIONS[country] || []).filter(function (r) { return r[0] === code; })[0];
    return hit ? hit[1] : code;
  };
  var zipMap = {};
  ZIPS.split(' ').forEach(function (run) {
    var p = run.split(':'), r = p[0].split('-');
    for (var n = Number(r[0]); n <= Number(r[1] || r[0]); n++) zipMap[('00' + n).slice(-3)] = p[1].split('/');
  });

  function clean(a) {
    a = a || {};
    var t = function (v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); };
    var country = t(a.country, 2).toUpperCase() || 'US';
    var zip = t(a.postal_code, 12).toUpperCase();
    if (country === 'CA') { zip = zip.replace(/[^A-Z0-9]/g, ''); if (zip.length === 6) zip = zip.slice(0, 3) + ' ' + zip.slice(3); }
    return { name: t(a.name, 100), line1: t(a.line1, 100), line2: t(a.line2, 100), city: t(a.city, 50), state: t(a.state, 2).toUpperCase(), postal_code: zip, country: country };
  }

  // Only says something is wrong when it is sure.
  function regionProblem(a) {
    var ok = a.country === 'US' ? zipMap[a.postal_code.slice(0, 3)] : a.country === 'CA' ? (POSTAL[a.postal_code[0]] || '').split('/') : null;
    if (!ok || !ok[0] || !a.state || ok.indexOf(a.state) !== -1) return null;
    var names = ok.map(function (c) { return nameOf(a.country, c); }).join(' or ');
    return { field: 'state', state: ok.length === 1 ? ok[0] : undefined, stateName: names,
      message: (a.country === 'US' ? 'ZIP code ' : 'Postal code ') + a.postal_code + ' is in ' + names + ', not ' + nameOf(a.country, a.state) + '.' };
  }

  function check(raw) {
    var a = clean(raw), us = a.country === 'US';
    if (!REGIONS[a.country]) return { field: 'country', message: 'We ship to the United States and Canada.' };
    if (a.name.length < 2) return { field: 'name', message: 'Enter the full name of the person receiving it.' };
    if (a.line1.length < 3) return { field: 'line1', message: 'Enter the street address.' };
    if (a.city.length < 2) return { field: 'city', message: 'Enter the city.' };
    if (!REGIONS[a.country].some(function (r) { return r[0] === a.state; })) return { field: 'state', message: us ? 'Choose the state.' : 'Choose the province.' };
    if (us ? !/^\d{5}(-\d{4})?$/.test(a.postal_code) : !/^[A-Z]\d[A-Z] \d[A-Z]\d$/.test(a.postal_code)) return { field: 'postal_code', message: us ? 'Enter a 5-digit ZIP code.' : 'Enter a postal code like M5V 2T6.' };
    return regionProblem(a);
  }

  var api = { check: check, clean: clean, regionProblem: function (a) { return regionProblem(clean(a)); }, nameOf: nameOf };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  /* ---------- the window ---------- */
  var KEEP = 'aba-ship-to';  // kept only until this browser tab is closed
  var dlg, form, done;
  var css =
    '#ship-to{width:min(520px,100% - 24px);max-height:calc(100dvh - 24px);padding:0;border:0;border-radius:14px;background:#fbf9f5;color:#271d19;font:400 1rem/1.5 "DM Sans",system-ui,sans-serif;overflow:auto}' +
    '#ship-to::backdrop{background:rgba(39,29,25,.55)}' +
    '#ship-to *{box-sizing:border-box}' +
    '#ship-to form{padding:28px}' +
    '#ship-to header{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin:0 0 18px;padding:0;background:none;position:static;border:0}' +
    '#ship-to h2{margin:0;font:400 1.9rem/1.1 "Newsreader",Georgia,serif;letter-spacing:0;color:#271d19}' +
    '#ship-to .x{flex:none;width:44px;height:44px;margin:-10px -12px 0 0;border:0;background:none;color:#6b5c54;font-size:1.6rem;line-height:1;cursor:pointer;border-radius:999px}' +
    '#ship-to .g{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:14px 12px}' +
    '#ship-to .g>div{grid-column:span 6;min-width:0}#ship-to .g>.h{grid-column:span 3}' +
    '#ship-to label{display:block;margin:0 0 5px;font:500 .9rem/1.3 "DM Sans",system-ui,sans-serif;color:#271d19;letter-spacing:0;text-transform:none}' +
    '#ship-to label i{font-style:normal;font-weight:400;color:#6b5c54}' +
    '#ship-to input,#ship-to select{width:100%;height:48px;margin:0;padding:0 12px;border:1px solid #b9a998;border-radius:8px;background:#fff;color:#271d19;font:400 16px/1.2 "DM Sans",system-ui,sans-serif}' +
    '#ship-to :is(input,select,button):focus-visible{outline:2px solid #315f78;outline-offset:2px}' +
    '#ship-to [aria-invalid=true]{border-color:#a5341f;box-shadow:0 0 0 1px #a5341f}' +
    '#ship-to .p{margin:16px 0 0;padding:14px 16px;border-radius:8px;background:#fbe9e4;color:#7a2413;font-weight:500}#ship-to .p[hidden]{display:none}' +
    '#ship-to .p button{display:block;margin:10px 0 0;min-height:44px;padding:0 18px;border:1px solid #7a2413;border-radius:999px;background:#fff;color:#7a2413;font:600 .95rem/1 "DM Sans",system-ui,sans-serif;cursor:pointer}' +
    '#ship-to .go{width:100%;min-height:52px;margin:20px 0 0;border:0;border-radius:999px;background:#271d19;color:#fff;font:600 1rem/1 "DM Sans",system-ui,sans-serif;cursor:pointer}' +
    '#ship-to .go:hover{background:#3a2c26}' +
    '#ship-to .n{margin:12px 0 0;text-align:center;color:#6b5c54;font-size:.9rem}' +
    '@media (max-width:460px){#ship-to form{padding:22px 18px}}';

  function field(id, label, extra, cls) {
    return '<div' + (cls ? ' class="' + cls + '"' : '') + '><label for="st-' + id + '">' + label + '</label><input id="st-' + id + '" name="' + id + '" ' + extra + '></div>';
  }
  function build() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    dlg = document.createElement('dialog'); dlg.id = 'ship-to'; dlg.setAttribute('aria-labelledby', 'st-title');
    dlg.innerHTML = '<form novalidate><header><h2 id="st-title">Where should we send it?</h2><button class="x" type="button" aria-label="Close">&times;</button></header><div class="g">' +
      '<div><label for="st-country">Country</label><select id="st-country" name="country" autocomplete="shipping country"><option value="US">United States</option><option value="CA">Canada</option></select></div>' +
      field('name', 'Full name', 'autocomplete="shipping name" autocapitalize="words"') +
      field('line1', 'Street address', 'autocomplete="shipping address-line1"') +
      field('line2', 'Apartment, suite <i>(optional)</i>', 'autocomplete="shipping address-line2"') +
      field('city', 'City', 'autocomplete="shipping address-level2"') +
      '<div class="h"><label for="st-state" id="st-sl">State</label><select id="st-state" name="state" autocomplete="shipping address-level1"></select></div>' +
      field('postal_code', '<span id="st-zl">ZIP code</span>', 'autocomplete="shipping postal-code"', 'h') +
      '</div><div class="p" id="st-problem" role="alert" hidden></div><button class="go" type="submit">Continue to payment</button><p class="n">Next, you’ll pay on Stripe’s secure page.</p></form>';
    document.body.appendChild(dlg);
    form = dlg.querySelector('form');
    var el = form.elements;
    el.country.addEventListener('change', function () { regions(''); problem(null); });
    form.addEventListener('input', function () { problem(null); });
    el.postal_code.addEventListener('blur', function () { if (el.state.value && el.postal_code.value.trim().length >= 5) problem(regionProblem(clean(read()))); });
    dlg.querySelector('.x').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', function () { var d = done; done = null; if (d) d(null); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var a = clean(read()), p = check(a);
      if (p) { problem(p); (p.state ? dlg.querySelector('#st-problem button') : el[p.field]).focus(); return; }
      try { sessionStorage.setItem(KEEP, JSON.stringify(a)); } catch (x) {}
      var d = done; done = null; dlg.close(); if (d) d(a);
    });
  }
  function read() { var o = {}; Array.prototype.forEach.call(form.elements, function (f) { if (f.name) o[f.name] = f.value; }); return o; }
  function regions(value) {
    var us = form.elements.country.value === 'US';
    document.getElementById('st-sl').textContent = us ? 'State' : 'Province';
    document.getElementById('st-zl').textContent = us ? 'ZIP code' : 'Postal code';
    form.elements.postal_code.inputMode = us ? 'numeric' : 'text';
    form.elements.state.innerHTML = '<option value="">Choose…</option>' + REGIONS[us ? 'US' : 'CA'].map(function (r) { return '<option value="' + r[0] + '">' + r[1] + '</option>'; }).join('');
    form.elements.state.value = value || '';
  }
  function problem(p) {
    var box = document.getElementById('st-problem');
    Array.prototype.forEach.call(form.elements, function (f) { if (f.name) f.removeAttribute('aria-invalid'); });
    box.hidden = !p; box.textContent = '';
    if (!p) return;
    form.elements[p.field].setAttribute('aria-invalid', 'true');
    if (p.stateName) form.elements.postal_code.setAttribute('aria-invalid', 'true');
    box.textContent = p.message + (p.stateName ? ' Which one is right?' : '');
    if (p.state) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Change to ' + p.stateName;
      b.addEventListener('click', function () { form.elements.state.value = p.state; problem(null); form.querySelector('.go').focus(); });
      box.appendChild(b);
    }
  }
  api.ask = function () {
    if (!dlg) build();
    var old = {}; try { old = JSON.parse(sessionStorage.getItem(KEEP) || '{}') || {}; } catch (x) {}
    form.elements.country.value = old.country === 'CA' ? 'CA' : 'US';
    regions(old.state);
    ['name', 'line1', 'line2', 'city', 'postal_code'].forEach(function (k) { if (old[k]) form.elements[k].value = old[k]; });
    problem(null);
    return new Promise(function (resolve) { done = resolve; dlg.showModal(); });
  };
  root.ShipTo = api;
})(typeof window === 'undefined' ? globalThis : window);
