// Website UI for The Brickyard Lofts. Owner: sub-agent 4. Interface: PLAN.md section 5.4.
// All markup is built here inside `root` (#ui). No libraries, no network, no storage.

const NUM_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const SVG_NS = 'http://www.w3.org/2000/svg';
const DESKTOP_QUERY = '(min-width: 1024px)';
const DOCK_MARGIN = 16;      // free space kept between the dock and the 3D view (desktop)
const SHEET_FULL = 0.7;      // expanded sheet, fraction of the viewport height (phones)
const SHEET_DETAIL = 0.46;   // sheet height while a home is open

const ICONS = {
  mark: '<rect width="32" height="32" rx="6" fill="#A4553F"/><path d="M7 24V10h18v14M7 15h18M7 20h18M13 10v5M19 15v5M13 20v4" stroke="#F3EDE2" stroke-width="2" fill="none"/>',
  sun: '<circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" fill="currentColor"/>',
  left: '<path d="M14.5 5l-7 7 7 7" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  right: '<path d="M9.5 5l7 7-7 7" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  up: '<path d="M5 14.5l7-7 7 7" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
};

function icon(name, size = 20, vb = 24) {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', `0 0 ${vb} ${vb}`);
  s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
  s.setAttribute('class', 'ico ico-' + name);
  s.innerHTML = ICONS[name];
  return s;
}

// Tiny element helper. Children are nodes or strings (strings always become text nodes).
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) { if (kid == null || kid === false) continue; el.append(kid.nodeType ? kid : document.createTextNode(String(kid))); }
  return el;
}

const nf = new Intl.NumberFormat('en-US');
const money = (n) => '$' + nf.format(Math.round(n));
const fmtBaths = (n) => String(Math.round(n * 10) / 10);
const word = (n) => NUM_WORDS[n] || String(n);
const plural = (n, one, many) => (n === 1 ? one : many);

// Pick charcoal or white text for a solid colour swatch, whichever contrasts more.
function inkOn(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#1E2227';
  const lin = [0, 2, 4].map((i) => { const c = parseInt(m[1].substr(i, 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
  const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  const cWhite = 1.05 / (L + 0.05), cDark = (L + 0.05) / (0.0143 + 0.05);
  return cWhite > cDark ? '#FFFFFF' : '#1E2227';
}

export function createUI({ root, brand, units, status, handlers }) {
  const on = Object.assign({ onSelect() {}, onOverview() {}, onHover() {}, onMode() {}, onFilter() {} }, handlers || {});
  const byId = new Map(units.map((u) => [u.id, u]));
  const st = (u) => status[u.status] || { label: u.status, color: '#5F6B76' };
  const name = (u) => 'Loft ' + u.id;
  const floors = [...new Set(units.map((u) => u.floor))].sort((a, b) => b - a);          // top floor first
  const maxFloor = floors[0], minFloor = floors[floors.length - 1];
  const bedOptions = [...new Set(units.map((u) => u.beds))].sort((a, b) => a - b);
  const available = units.filter((u) => u.status === 'available');
  const maxSqft = Math.max(...units.map((u) => u.sqft));
  const cityName = String(brand.city || '').split(',')[0].trim();
  const mq = window.matchMedia(DESKTOP_QUERY);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  const state = {
    selected: null, hovered: null, mode: 'day', ready: false,
    beds: 'any', avail: 'all', sort: 'floor-asc',
    sheet: 'peek', keyOpen: false, visible: 0,
    form: { name: '', mobile: '', day: '' }, sent: null, wantForm: false,
  };

  root.textContent = '';
  root.dataset.mode = 'day';
  root.dataset.view = 'list';
  root.dataset.sheet = 'peek';
  root.dataset.layout = mq.matches ? 'dock' : 'sheet';

  // ------------------------------------------------------------------ loading
  const loader = h('div', { class: 'loader', role: 'status', 'aria-live': 'polite' },
    h('div', { class: 'loader-in' },
      icon('mark', 44, 32),
      h('p', { class: 'loader-name', text: brand.name }),
      h('p', { class: 'loader-city', text: brand.city }),
      h('div', { class: 'loader-bar' }, h('span')),
      h('p', { class: 'loader-note', text: 'Opening the building…' })));

  // ------------------------------------------------------------------ top bar
  const modeBtn = h('button', { class: 'mode', type: 'button', 'aria-pressed': 'false', 'aria-label': 'Dusk lighting', title: 'Switch to dusk',
    onclick: () => on.onMode(state.mode === 'dusk' ? 'day' : 'dusk') },
    h('span', { class: 'mode-track' }, icon('sun', 16), icon('moon', 16), h('span', { class: 'mode-thumb' })));
  const tourBtn = h('button', { class: 'btn btn-primary bar-tour', type: 'button', onclick: bookTour },
    h('span', { class: 'long', text: 'Book a tour' }), h('span', { class: 'short', text: 'Tour', 'aria-hidden': 'true' }));
  const bar = h('header', { class: 'bar' },
    h('div', { class: 'brand' },
      icon('mark', 30, 32),
      h('h1', { class: 'brand-name', text: brand.name }),
      h('span', { class: 'brand-city', text: brand.city })),
    h('div', { class: 'bar-actions' }, modeBtn, tourBtn));

  // ------------------------------------------------------------------ intro copy
  const headline = `${word(units.length)} ${plural(units.length, 'loft', 'lofts')}. One brick block.`;
  const availLine = available.length
    ? `${available.length} of ${units.length} homes available, from ${money(Math.min(...available.map((u) => u.price)))}`
    : `All ${units.length} homes are spoken for. Join the waitlist.`;
  const introCopy = 'Turn the building, pick a home and look inside before you visit.';
  const makeIntro = (cls, withTitle) => h('div', { class: 'intro ' + cls },
    h('p', { class: 'eyebrow', text: brand.city }),
    h(withTitle ? 'h2' : 'p', { class: 'intro-title', text: headline }),
    h('p', { class: 'intro-copy', text: introCopy }),
    h('p', { class: 'intro-count' }, h('span', { class: 'dot', style: `--st:${(status.available || {}).color || '#3E9B6E'}` }), availLine));
  const floatIntro = makeIntro('intro-float', false);   // phones: floats over the sky
  const dockIntro = makeIntro('intro-dock', true);      // desktop: top of the list

  // ------------------------------------------------------------------ filters
  function segmented(label, key, options) {
    const group = h('div', { class: 'seg', role: 'group', 'aria-label': label });
    options.forEach(([value, text]) => group.append(h('button', { type: 'button', class: 'seg-btn', 'data-value': value, 'aria-pressed': String(state[key] === value), text,
      onclick: () => { if (state[key] === value) return; state[key] = value; syncFilterControls(); applyFilters(true); } })));
    return h('div', { class: 'field field-' + key }, h('span', { class: 'field-label', text: label }), group);
  }
  const bedsField = segmented('Bedrooms', 'beds', [['any', 'Any'], ...bedOptions.map((b) => [String(b), String(b)])]);
  const availField = segmented('Status', 'avail', [['all', 'All'], ['available', (status.available || {}).label || 'Available']]);
  const sortSel = h('select', { id: 'filter-sort', class: 'select', onchange: () => { state.sort = sortSel.value; applyFilters(true); } },
    h('option', { value: 'floor-asc', text: 'Floor, low to high' }),
    h('option', { value: 'floor-desc', text: 'Floor, high to low' }),
    h('option', { value: 'price-asc', text: 'Price, low to high' }),
    h('option', { value: 'price-desc', text: 'Price, high to low' }));
  const sortField = h('div', { class: 'field field-sort' }, h('label', { class: 'field-label', for: 'filter-sort', text: 'Sort by' }), sortSel);
  const filters = h('div', { class: 'filters' }, bedsField, availField, sortField);
  const countDock = h('p', { class: 'count', 'aria-live': 'polite' });
  const countSheet = h('span', { class: 'head-count' });
  const filterBadge = h('span', { class: 'head-more' });

  function syncFilterControls() {
    for (const key of ['beds', 'avail']) filters.querySelectorAll(`.field-${key} .seg-btn`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === state[key])));
    sortSel.value = state.sort;
  }

  // ------------------------------------------------------------------ cards
  const chip = (u, small) => h('span', { class: 'chip' + (small ? ' chip-sm' : ''), style: `--st:${st(u).color}` }, h('span', { class: 'dot' }), st(u).label);
  const cards = new Map();
  const list = h('ul', { class: 'cards' });
  units.forEach((u) => {
    const btn = h('button', { type: 'button', class: 'card' + (u.status === 'sold' ? ' is-sold' : ''), 'data-unit': u.id,
      'aria-label': `${name(u)}, floor ${u.floor}, ${u.beds} ${plural(u.beds, 'bedroom', 'bedrooms')}, ${fmtBaths(u.baths)} ${plural(u.baths, 'bath', 'baths')}, ${nf.format(u.sqft)} square feet, ${money(u.price)}, ${st(u).label}`,
      onclick: () => on.onSelect(u.id),
      onmouseenter: () => on.onHover(u.id), onmouseleave: () => on.onHover(null),
      onfocus: () => on.onHover(u.id), onblur: () => on.onHover(null) },
      h('span', { class: 'card-top' }, h('span', { class: 'card-num', text: name(u) }), chip(u, true)),
      h('span', { class: 'card-meta' },
        h('span', { class: 'm-floor', text: 'Floor ' + u.floor }),
        h('span', { text: u.beds + ' bd' }), h('span', { text: fmtBaths(u.baths) + ' ba' }), h('span', { text: nf.format(u.sqft) + ' sq ft' })),
      h('span', { class: 'card-bottom' }, h('span', { class: 'card-price', text: money(u.price) }), h('span', { class: 'card-go' }, 'View', icon('right', 14))));
    const li = h('li', { class: 'card-item' }, btn);
    cards.set(u.id, { li, btn });
  });
  const empty = h('div', { class: 'empty', hidden: true },
    h('p', { class: 'empty-title', text: 'No homes match those filters.' }),
    h('p', { class: 'empty-copy', text: 'Try a different bedroom count, or include reserved and sold homes.' }),
    h('button', { type: 'button', class: 'btn btn-line', text: 'Clear filters', onclick: () => { state.beds = 'any'; state.avail = 'all'; syncFilterControls(); applyFilters(true); } }));

  const sorters = {
    'floor-asc': (a, b) => a.floor - b.floor || String(a.id).localeCompare(String(b.id)),
    'floor-desc': (a, b) => b.floor - a.floor || String(a.id).localeCompare(String(b.id)),
    'price-asc': (a, b) => a.price - b.price,
    'price-desc': (a, b) => b.price - a.price,
  };
  const sorted = () => units.slice().sort(sorters[state.sort] || sorters['floor-asc']);
  const matches = (u) => (state.beds === 'any' || String(u.beds) === state.beds) && (state.avail === 'all' || u.status === 'available');
  let shown = units.slice();

  function applyFilters(notify) {
    const order = sorted();
    shown = order.filter(matches);
    order.forEach((u, i) => { const c = cards.get(u.id); c.li.hidden = !matches(u); c.li.style.setProperty('--i', Math.min(i, 8)); list.append(c.li); });
    empty.hidden = shown.length > 0;
    list.hidden = shown.length === 0;
    const text = shown.length === units.length ? `${units.length} ${plural(units.length, 'home', 'homes')}` : `${shown.length} of ${units.length} homes`;
    countDock.textContent = text; countSheet.textContent = text;
    const active = (state.beds !== 'any') + (state.avail !== 'all');
    filterBadge.textContent = state.sheet === 'full' ? 'Show building' : active ? `Filters (${active})` : 'Filters & list';
    keyCells.forEach((cell, id) => cell.classList.toggle('is-dim', !matches(byId.get(id))));
    if (notify) { on.onFilter(shown.map((u) => u.id)); layout(); }
  }

  // ------------------------------------------------------------------ panel (dock on desktop, sheet on phones)
  const footer = () => h('p', { class: 'foot' },
    h('a', { href: 'tel:' + String(brand.phone).replace(/[^\d+]/g, ''), text: brand.phone }),
    h('a', { href: 'mailto:' + brand.email, text: brand.email }),
    h('span', { text: 'Sample listing data' }));

  const headBtn = h('button', { type: 'button', class: 'sheet-head', 'aria-expanded': 'false', 'aria-controls': 'listing-body' },
    h('span', { class: 'grip' }), h('span', { class: 'head-row' }, countSheet, h('span', { class: 'head-toggle' }, filterBadge, icon('up', 16))));
  const listScroll = h('div', { class: 'scroll', id: 'listing-body' }, dockIntro, filters, h('div', { class: 'toolbar' }, countDock), list, empty, footer());
  const viewList = h('section', { class: 'view view-list', 'aria-label': 'Homes' }, headBtn, listScroll);
  const viewDetail = h('section', { class: 'view view-detail', 'aria-label': 'Selected home', hidden: true });
  const panelBody = h('div', { class: 'panel-body' }, viewList, viewDetail);
  const panel = h('div', { class: 'panel' }, panelBody);

  function setSheet(next) {
    if (state.sheet === next) return;
    state.sheet = next;
    root.dataset.sheet = next;
    headBtn.setAttribute('aria-expanded', String(next === 'full'));
    if (next === 'full') setKeyOpen(false);
    applyFilters(false);
    listScroll.scrollTop = 0;
    layout();
    if (next === 'peek') revealCard(state.lastId, true);
  }
  // Tap toggles, a short swipe up or down sets the state directly.
  let swipe = null, swiped = false;
  headBtn.addEventListener('pointerdown', (e) => { swipe = { y: e.clientY }; swiped = false; });
  headBtn.addEventListener('pointerup', (e) => {
    if (!swipe) return;
    const dy = e.clientY - swipe.y; swipe = null;
    if (Math.abs(dy) > 24) { swiped = true; setSheet(dy < 0 ? 'full' : 'peek'); }
  });
  headBtn.addEventListener('pointercancel', () => { swipe = null; });
  headBtn.addEventListener('click', () => { if (swiped) { swiped = false; return; } setSheet(state.sheet === 'full' ? 'peek' : 'full'); });

  function revealCard(id, instant) {
    const c = id && cards.get(id);
    if (!c || c.li.hidden) return;
    c.li.scrollIntoView({ block: 'nearest', inline: 'center', behavior: instant || reduce.matches ? 'auto' : 'smooth' });
  }

  // ------------------------------------------------------------------ detail view
  function describe(u) {
    const lines = [];
    if (u.floor === maxFloor && maxFloor !== minFloor) lines.push(`Top floor of ${word(floors.length).toLowerCase()}: the highest home in the building, up at ${cityName ? cityName + ' ' : ''}skyline level.`);
    else if (u.floor === minFloor) lines.push('Ground-floor home, a few steps from the street entrance on the front of the building.');
    else lines.push(`Floor ${u.floor} of ${floors.length}, above the street and below the roofline.`);
    const beds = `${word(u.beds)} ${plural(u.beds, 'bedroom', 'bedrooms')}`;
    const baths = `${fmtBaths(u.baths)} ${plural(u.baths, 'bath', 'baths')}`;
    lines.push(`${beds} and ${baths} across ${nf.format(u.sqft)} sq ft of open warehouse loft${u.sqft === maxSqft ? ', the largest plan in the building' : ''}.`);
    if (u.status === 'available') lines.push(`Available now at ${money(u.price)}, which works out to ${money(u.price / u.sqft)} per sq ft.`);
    else if (u.status === 'reserved') lines.push('Currently reserved. You can still request a tour and ask where it stands.');
    else if (u.status === 'sold') lines.push('This home has sold. Join the waitlist to hear if it comes back to the market.');
    return lines;
  }

  function dayOptions() {
    const out = [['', 'Choose a day'], ['Any day', 'Any day works']];
    const d = new Date();
    for (let i = 1; i <= 7; i++) {
      const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
      const label = x.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
      out.push([label, label]);
    }
    return out;
  }

  function buildForm(u) {
    const sold = u.status === 'sold';
    const wrap = h('div', { class: 'tour', id: 'tour' });
    const title = h('h3', { class: 'tour-title', tabindex: '-1', text: sold ? `Join the waitlist for ${name(u)}` : `Request a tour of ${name(u)}` });

    if (state.sent && state.sent.id === u.id) {
      const s = state.sent;
      wrap.append(title, h('div', { class: 'tour-done', role: 'status', tabindex: '-1' },
        h('span', { class: 'done-mark' }, icon('check', 20)),
        h('p', { class: 'done-title', text: `Thanks, ${s.first}. This is a demo.` }),
        h('p', { class: 'done-copy', text: `Nothing was sent and nothing was saved. On the live site this would ${sold ? `add you to the waitlist for ${name(u)}` : `ask for a tour of ${name(u)}${s.day && s.day !== 'Any day' ? ' on ' + s.day : ''}`}.` }),
        h('button', { type: 'button', class: 'btn btn-line', text: 'Edit request', onclick: () => { state.sent = null; refreshForm(u, true); } })));
      return wrap;
    }

    const field = (id, label, control, hint) => {
      const err = h('p', { class: 'err', id: id + '-err', hidden: true });
      control.setAttribute('aria-describedby', id + '-err');
      return { row: h('div', { class: 'row' }, h('label', { for: id, text: label }), control, hint ? h('p', { class: 'hint-text', text: hint }) : null, err), control, err };
    };
    const fName = field('tour-name', 'Name', h('input', { id: 'tour-name', name: 'name', type: 'text', autocomplete: 'name', autocapitalize: 'words', required: true, value: state.form.name }));
    const fMobile = field('tour-mobile', 'Mobile', h('input', { id: 'tour-mobile', name: 'mobile', type: 'tel', inputmode: 'tel', autocomplete: 'tel', required: true, placeholder: '(209) 555-0100', value: state.form.mobile }));
    const daySel = h('select', { id: 'tour-day', name: 'day', class: 'select', required: true }, dayOptions().map(([v, t]) => h('option', { value: v, text: t })));
    daySel.value = [...daySel.options].some((o) => o.value === state.form.day) ? state.form.day : '';
    const fDay = sold ? null : field('tour-day', 'Preferred day', daySel);
    const summary = h('p', { class: 'form-msg', role: 'alert', hidden: true });

    const rules = [
      [fName, (v) => (v.trim().length >= 2 ? '' : 'Please enter your name.')],
      [fMobile, (v) => { const n = v.replace(/\D/g, '').length; return n >= 10 && n <= 15 ? '' : 'Enter a mobile number with at least 10 digits.'; }],
    ];
    if (fDay) rules.push([fDay, (v) => (v ? '' : 'Pick a day that suits you.')]);
    const check = (f, rule) => {
      const msg = rule(f.control.value);
      f.err.textContent = msg; f.err.hidden = !msg;
      if (msg) f.control.setAttribute('aria-invalid', 'true'); else f.control.removeAttribute('aria-invalid');
      return !msg;
    };
    const keep = () => { state.form.name = fName.control.value; state.form.mobile = fMobile.control.value; if (fDay) state.form.day = daySel.value; };
    rules.forEach(([f, rule]) => {
      f.control.addEventListener('input', () => { keep(); if (f.control.hasAttribute('aria-invalid')) check(f, rule); });
      f.control.addEventListener('change', keep);
    });

    const form = h('form', { class: 'tour-form', novalidate: true, 'aria-label': title.textContent,
      onsubmit: (e) => {
        e.preventDefault();                                   // demo: never submits anywhere
        keep();
        const bad = rules.filter(([f, rule]) => !check(f, rule));
        if (bad.length) {
          summary.textContent = bad.length === 1 ? 'One detail needs attention.' : `${bad.length} details need attention.`;
          summary.hidden = false;
          bad[0][0].control.focus();
          return;
        }
        state.sent = { id: u.id, first: state.form.name.trim().split(/\s+/)[0], day: fDay ? state.form.day : '' };
        refreshForm(u, true);
      } },
      fName.row, fMobile.row, fDay && fDay.row, summary,
      h('button', { type: 'submit', class: 'btn btn-primary btn-block', text: sold ? 'Join the waitlist' : 'Request a tour' }),
      h('p', { class: 'fine', text: 'Demo form: nothing is sent or stored.' }));
    wrap.append(title, form);
    return wrap;
  }

  let formHost = null;
  function refreshForm(u, focus) {
    if (!formHost) return;
    const next = buildForm(u);
    formHost.replaceWith(next); formHost = next;
    if (focus) { const t = next.querySelector('.tour-done') || next.querySelector('input'); if (t) t.focus({ preventScroll: false }); }
  }

  function neighbours(u) {
    const pool = shown.some((x) => x.id === u.id) && shown.length > 1 ? shown : sorted();
    const i = pool.findIndex((x) => x.id === u.id);
    return { prev: pool[(i - 1 + pool.length) % pool.length], next: pool[(i + 1) % pool.length], many: pool.length > 1 };
  }

  let detailScroll = null, detailTitle = null;
  function renderDetail(u) {
    const nb = neighbours(u);
    const fact = (label, value, cls) => h('div', { class: 'fact ' + (cls || '') }, h('dt', { text: label }), h('dd', { text: value }));
    formHost = buildForm(u);
    detailTitle = h('h2', { class: 'd-num', tabindex: '-1', text: name(u) });
    detailScroll = h('div', { class: 'scroll' },
      h('div', { class: 'd-head' + (u.status === 'sold' ? ' is-sold' : '') },
        h('div', { class: 'd-line' }, detailTitle, chip(u)),
        h('p', { class: 'd-price' }, h('span', { class: 'd-price-n', text: money(u.price) }), h('span', { class: 'd-price-l', text: u.status === 'sold' ? 'Last asking price' : 'Asking price' }))),
      h('dl', { class: 'facts' },
        fact('Floor', `${u.floor} of ${floors.length}`), fact('Beds', String(u.beds)), fact('Baths', fmtBaths(u.baths)),
        fact('Sq ft', nf.format(u.sqft), 'wide'), fact('Price per sq ft', money(u.price / u.sqft), 'wide')),
      h('div', { class: 'd-copy' }, describe(u).map((t) => h('p', { text: t }))),
      formHost,
      footer());
    const nav = h('div', { class: 'd-nav' },
      h('button', { type: 'button', class: 'btn btn-line d-back', onclick: () => on.onOverview() }, icon('left', 16), h('span', { text: 'Back to building' })),
      h('div', { class: 'd-step' },
        h('button', { type: 'button', class: 'btn btn-icon d-prev', disabled: !nb.many, 'aria-label': `Previous home: ${name(nb.prev)}`, title: name(nb.prev), onclick: () => on.onSelect(nb.prev.id) }, icon('left', 18)),
        h('button', { type: 'button', class: 'btn btn-icon d-next', disabled: !nb.many, 'aria-label': `Next home: ${name(nb.next)}`, title: name(nb.next), onclick: () => on.onSelect(nb.next.id) }, icon('right', 18))));
    viewDetail.replaceChildren(nav, detailScroll);
    viewDetail.setAttribute('aria-label', name(u));
  }

  // ------------------------------------------------------------------ building key
  const keyCells = new Map();
  const keyGrid = h('div', { class: 'key-grid', role: 'group', 'aria-label': 'Homes by floor' });
  const miniGrid = h('span', { class: 'mini' });
  const miniCells = new Map();
  const perFloor = Math.max(...floors.map((f) => units.filter((u) => u.floor === f).length));
  keyGrid.style.setProperty('--cols', perFloor); miniGrid.style.setProperty('--cols', perFloor);
  floors.forEach((f) => {
    keyGrid.append(h('span', { class: 'key-floor', text: String(f), title: 'Floor ' + f }));
    const row = units.filter((u) => u.floor === f).sort((a, b) => String(a.id).localeCompare(String(b.id)));
    for (let i = 0; i < perFloor; i++) {
      const u = row[i];
      if (!u) { keyGrid.append(h('span', { class: 'key-gap' })); miniGrid.append(h('span', { class: 'mini-gap' })); continue; }
      const cell = h('button', { type: 'button', class: 'key-cell' + (u.status === 'sold' ? ' is-sold' : ''), 'data-unit': u.id, style: `--st:${st(u).color};--ink:${inkOn(st(u).color)}`,
        'aria-label': `${name(u)}, floor ${u.floor}, ${st(u).label}`, text: u.id,
        onclick: () => { setKeyOpen(false); on.onSelect(u.id); },
        onmouseenter: () => on.onHover(u.id), onmouseleave: () => on.onHover(null),
        onfocus: () => on.onHover(u.id), onblur: () => on.onHover(null) });
      keyCells.set(u.id, cell); keyGrid.append(cell);
      const m = h('span', { class: 'mini-cell', style: `--st:${st(u).color}` });
      miniCells.set(u.id, m); miniGrid.append(m);
    }
  });
  const legend = h('ul', { class: 'legend', 'aria-label': 'Status colours' }, Object.keys(status).map((k) => h('li', null, h('span', { class: 'dot', style: `--st:${status[k].color}` }), status[k].label)));
  const keyBody = h('div', { class: 'key-body', id: 'key-body' }, h('p', { class: 'key-title', text: 'Building key' }), keyGrid, legend);
  const keyBtn = h('button', { type: 'button', class: 'key-btn', 'aria-expanded': 'false', 'aria-controls': 'key-body', 'aria-label': 'Building key: choose a home by floor', onclick: () => setKeyOpen(!state.keyOpen) }, miniGrid);
  const key = h('aside', { class: 'key', 'aria-label': 'Building key' }, keyBody, keyBtn);
  function setKeyOpen(open) {
    state.keyOpen = !!open;
    key.classList.toggle('is-open', state.keyOpen);
    keyBtn.setAttribute('aria-expanded', String(state.keyOpen));
  }

  // ------------------------------------------------------------------ tooltip + hint
  const tip = h('div', { class: 'tip', role: 'presentation', hidden: true });
  const hint = h('p', { class: 'hint' }, h('span', { text: 'Drag to look around · tap a home' }));
  let hintDone = false;
  function dropHint() {
    if (hintDone) return;
    hintDone = true;
    hint.classList.add('is-gone');
    ['pointerdown', 'keydown', 'wheel'].forEach((ev) => window.removeEventListener(ev, dropHint, true));
    setTimeout(() => hint.remove(), 700);
  }
  ['pointerdown', 'keydown', 'wheel'].forEach((ev) => window.addEventListener(ev, dropHint, { capture: true, passive: true }));

  root.append(floatIntro, hint, key, panel, bar, tip, loader);

  // ------------------------------------------------------------------ layout
  function layout() {
    const desk = mq.matches;
    root.dataset.layout = desk ? 'dock' : 'sheet';
    if (desk) {
      panel.style.height = ''; panel.style.transform = ''; panelBody.style.height = '';
      root.style.setProperty('--sheet-h', '0px');
      state.visible = 0;
      return;
    }
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const full = Math.round(vh * SHEET_FULL);
    let visible;
    panel.style.height = full + 'px';
    if (state.selected) { visible = Math.min(full, Math.round(vh * SHEET_DETAIL)); panelBody.style.height = visible + 'px'; }
    else if (state.sheet === 'full') { visible = full; panelBody.style.height = full + 'px'; }
    else { panelBody.style.height = 'auto'; visible = Math.min(full, panelBody.offsetHeight); }
    panel.style.transform = `translateY(${full - visible}px)`;
    root.style.setProperty('--sheet-h', visible + 'px');
    state.visible = visible;
  }
  const onMq = () => { setKeyOpen(false); layout(); };
  if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);
  window.addEventListener('resize', layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout).catch(() => {});

  function replay(el) {
    el.classList.remove('enter');
    void el.offsetWidth;
    el.classList.add('enter');
  }

  // ------------------------------------------------------------------ actions
  function bookTour() {
    state.wantForm = true;
    if (state.selected) { goToForm(); return; }
    const pick = shown.find((u) => u.status === 'available') || available[0] || shown[0] || units[0];
    if (pick) on.onSelect(pick.id);
  }
  function goToForm() {
    state.wantForm = false;
    if (!formHost) return;
    const target = (mq.matches && formHost.querySelector('input')) || formHost.querySelector('.tour-title');
    formHost.scrollIntoView({ block: 'start', behavior: reduce.matches ? 'auto' : 'smooth' });
    if (target) target.focus({ preventScroll: true });
  }

  // Escape: close the key popover first, then the expanded sheet, then the open home.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (state.keyOpen && !mq.matches) { setKeyOpen(false); keyBtn.focus(); e.stopPropagation(); return; }
    if (!state.selected && state.sheet === 'full' && !mq.matches) { setSheet('peek'); headBtn.focus(); return; }
    if (state.selected) { e.stopPropagation(); on.onOverview(); }   // stop here so main.js does not close it a second time
  });
  document.addEventListener('pointerdown', (e) => { if (state.keyOpen && !key.contains(e.target)) setKeyOpen(false); }, true);

  // ------------------------------------------------------------------ public API
  function setSelected(id) {
    const u = id != null && byId.get(id) ? byId.get(id) : null;
    const prev = state.selected;
    const hadFocus = root.contains(document.activeElement) && panel.contains(document.activeElement);
    state.selected = u ? u.id : null;
    if (u) state.lastId = u.id;
    if (state.sent && (!u || state.sent.id !== u.id)) state.sent = null;
    root.dataset.view = u ? 'detail' : 'list';
    cards.forEach((c, cid) => { c.btn.classList.toggle('is-selected', !!u && cid === u.id); if (u && cid === u.id) c.btn.setAttribute('aria-current', 'true'); else c.btn.removeAttribute('aria-current'); });
    keyCells.forEach((c, cid) => { const onIt = !!u && cid === u.id; c.classList.toggle('is-selected', onIt); if (onIt) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current'); });
    miniCells.forEach((c, cid) => c.classList.toggle('is-selected', !!u && cid === u.id));
    tip.hidden = true;
    if (u) {
      dropHint();
      if (state.sheet !== 'peek') { state.sheet = 'peek'; root.dataset.sheet = 'peek'; headBtn.setAttribute('aria-expanded', 'false'); applyFilters(false); }
      renderDetail(u);
      viewList.hidden = true; viewDetail.hidden = false;
      if (prev !== u.id) replay(viewDetail);
      layout();
      if (state.wantForm) requestAnimationFrame(goToForm);
      else if (hadFocus && detailTitle) detailTitle.focus({ preventScroll: true });
    } else {
      state.wantForm = false;
      viewDetail.hidden = true; viewList.hidden = false;
      viewDetail.replaceChildren(); formHost = null; detailScroll = null; detailTitle = null;
      if (prev) replay(viewList);
      layout();
      revealCard(prev, true);
      const c = prev && cards.get(prev);
      if (hadFocus && c && !c.li.hidden) c.btn.focus({ preventScroll: true });
    }
  }

  function setHovered(id, pt) {
    const u = id != null ? byId.get(id) : null;
    state.hovered = u ? u.id : null;
    cards.forEach((c, cid) => c.btn.classList.toggle('is-hover', !!u && cid === u.id));
    keyCells.forEach((c, cid) => c.classList.toggle('is-hover', !!u && cid === u.id));
    if (!u || !pt) { tip.hidden = true; return; }
    tip.replaceChildren(h('strong', { text: name(u) }), ` · ${u.beds} bd · ${money(u.price)} · `, h('span', { class: 'tip-st', style: `--st:${st(u).color}` }, h('span', { class: 'dot' }), st(u).label));
    tip.hidden = false;
    const w = tip.offsetWidth, ht = tip.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    let x = pt.x + 16, y = pt.y + 18;
    if (x + w > vw - 8) x = pt.x - w - 12;
    if (y + ht > vh - 8) y = pt.y - ht - 12;
    tip.style.transform = `translate(${Math.round(Math.max(8, x))}px, ${Math.round(Math.max(8, y))}px)`;
  }

  function setMode(mode) {
    state.mode = mode === 'dusk' ? 'dusk' : 'day';
    root.dataset.mode = state.mode;
    modeBtn.setAttribute('aria-pressed', String(state.mode === 'dusk'));
    modeBtn.title = state.mode === 'dusk' ? 'Switch to day' : 'Switch to dusk';
  }

  function setReady() {
    if (state.ready) return;
    state.ready = true;
    root.classList.add('is-ready');
    loader.classList.add('is-done');
    setTimeout(() => loader.remove(), reduce.matches ? 0 : 750);
    layout();
  }

  function getInsets() {
    const top = Math.max(0, Math.round(bar.getBoundingClientRect().bottom));
    if (mq.matches) {
      const left = Math.round(panel.offsetLeft + panel.offsetWidth) + DOCK_MARGIN;   // offset* ignores the entry animation
      return { left, top, right: 0, bottom: 0 };
    }
    layout();                                                                         // re-measure: returns the height the sheet is heading to
    return { left: 0, top, right: 0, bottom: state.visible };
  }

  applyFilters(false);
  layout();

  return { setSelected, setHovered, setMode, setReady, getInsets };
}
