/* Community Calendar front end. Reads data/calendar.json (made by scripts/build.js). */
(function () {
  'use strict';

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MON_SHORT = MONTHS.map((m) => m.slice(0, 3));
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MAX_PER_DAY = 3;

  const $ = (id) => document.getElementById(id);
  const state = { view: 'month', month: 0, active: new Set(), query: '' };
  let cfg, items, months, catById;

  // Build elements without innerHTML, so text from content files is never run as HTML.
  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'color') node.style.setProperty('--c', v);
        else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of children.flat()) if (c != null && c !== false) node.append(c);
    return node;
  }

  // ---------- Dates (plain YYYY-MM-DD strings, no time zone surprises) ----------
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
  const parts = (s) => s.split('-').map(Number);
  const weekday = (s) => { const [y, m, d] = parts(s); return new Date(y, m - 1, d).getDay(); };
  const fmt = (s) => { const [, m, d] = parts(s); return `${DOW[weekday(s)]}, ${MON_SHORT[m - 1]} ${d}`; };
  const fmtRange = (it) => (it.end_date && it.end_date !== it.date ? `${fmt(it.date)} to ${fmt(it.end_date)}` : fmt(it.date));
  const todayIso = (() => { const t = new Date(); return iso(t.getFullYear(), t.getMonth(), t.getDate()); })();
  const lastDay = (y, m) => new Date(y, m + 1, 0).getDate();
  const endOf = (it) => it.end_date || it.date;
  const touchesMonth = (it, mo) => it.date <= mo.last && endOf(it) >= mo.first;

  // ---------- Filtering ----------
  function visible() {
    const q = state.query.trim().toLowerCase();
    return items.filter((it) => state.active.has(it.category) && (!q ||
      [it.title, it.owner, it.channel, it.location, it.status, it.description, catById[it.category].label]
        .join(' ').toLowerCase().includes(q)));
  }

  // ---------- Header overview (6 month cards) ----------
  function renderOverview() {
    const nav = $('overview');
    nav.replaceChildren();
    const list = visible();
    months.forEach((mo, i) => {
      const inMonth = list.filter((it) => touchesMonth(it, mo));
      const bar = el('span', { class: 'ov-bar' },
        cfg.categories.map((c) => {
          const n = inMonth.filter((it) => it.category === c.id).length;
          if (!n) return null;
          const seg = el('span', { title: `${c.label}: ${n}` });
          seg.style.width = `${(n / inMonth.length) * 100}%`;
          seg.style.background = c.color;
          return seg;
        }));
      nav.append(el('button', {
        type: 'button', class: 'ov-card', 'aria-current': String(i === state.month && state.view === 'month'),
        onclick: () => { state.month = i; setView('month'); },
      },
      el('span', { class: 'ov-name', text: `${MONTHS[mo.m]} ${mo.y}` }),
      el('span', { class: 'ov-total', text: `${inMonth.length} item${inMonth.length === 1 ? '' : 's'}` }),
      bar));
    });
  }

  // ---------- Category filter chips ----------
  function renderFilters() {
    const box = $('filters');
    box.replaceChildren(...cfg.categories.map((c) => el('button', {
      type: 'button', class: 'chip', color: c.color, 'aria-pressed': String(state.active.has(c.id)),
      onclick: () => {
        if (state.active.has(c.id)) state.active.delete(c.id); else state.active.add(c.id);
        render();
      },
    }, el('span', { class: 'dot' }), c.label,
    el('span', { class: 'count', text: String(items.filter((it) => it.category === c.id).length) }))));
  }

  // ---------- Month view ----------
  function renderMonth() {
    const mo = months[state.month];
    $('month-title').textContent = `${MONTHS[mo.m]} ${mo.y}`;
    $('prev').disabled = state.month === 0;
    $('next').disabled = state.month === months.length - 1;

    const list = visible();
    const grid = $('grid');
    grid.replaceChildren();
    const firstDow = new Date(mo.y, mo.m, 1).getDay();
    const days = lastDay(mo.y, mo.m);
    const cells = Math.ceil((firstDow + days) / 7) * 7;

    for (let i = 0; i < cells; i++) {
      const date = new Date(mo.y, mo.m, 1 - firstDow + i);
      const d = iso(date.getFullYear(), date.getMonth(), date.getDate());
      const outside = date.getMonth() !== mo.m;
      const dow = date.getDay();
      const cell = el('div', {
        class: `day${outside ? ' outside' : ''}${dow === 0 || dow === 6 ? ' weekend' : ''}${d === todayIso ? ' today' : ''}`,
      }, el('span', { class: 'day-num', text: String(date.getDate()) }));

      if (!outside) {
        const todays = list.filter((it) => it.date <= d && endOf(it) >= d)
          .sort((a, b) => Number(!!b.end_date) - Number(!!a.end_date) || a.title.localeCompare(b.title));
        todays.slice(0, MAX_PER_DAY).forEach((it) => cell.append(chipFor(it, d)));
        if (todays.length > MAX_PER_DAY) {
          cell.append(el('button', {
            type: 'button', class: 'more', text: `+${todays.length - MAX_PER_DAY} more`,
            onclick: () => openDay(d, todays),
          }));
        }
      }
      grid.append(cell);
    }
    if (!list.some((it) => touchesMonth(it, mo))) {
      grid.after(Object.assign($('error'), { hidden: false, textContent: 'Nothing matches your filters this month.' }));
    } else {
      $('error').hidden = true;
    }
  }

  function chipFor(it, d) {
    const cat = catById[it.category];
    const continuing = it.end_date && d !== it.date;
    // Multi-day items: full label on the first day and at the start of each week, a slim bar on other days.
    const slim = continuing && weekday(d) !== 0;
    const label = `${continuing ? '\u21B3 ' : ''}${it.time && !continuing ? it.time.split(/\s*[-\u2013]\s*/)[0] + ' ' : ''}${it.title}`;
    return el('button', {
      type: 'button', class: `ev${it.end_date ? ' span' : ''}${slim ? ' cont' : ''}${it.placeholder ? ' placeholder' : ''}`, color: cat.color,
      title: `${cat.label}: ${it.title}${it.placeholder ? ' (PLACEHOLDER)' : ''}`, text: label,
      'aria-label': slim ? `${it.title} (continues)` : null,
      onclick: () => openDetail(it),
    });
  }

  // ---------- List view ----------
  function renderList() {
    const box = $('list-view');
    box.replaceChildren();
    const list = visible();
    let shown = 0;
    months.forEach((mo) => {
      const inMonth = list.filter((it) => it.date >= mo.first && it.date <= mo.last);
      if (!inMonth.length) return;
      shown += inMonth.length;
      box.append(el('div', { class: 'list-month' },
        el('h3', null, `${MONTHS[mo.m]} ${mo.y}`, el('small', { text: `${inMonth.length} item${inMonth.length === 1 ? '' : 's'}` })),
        inMonth.map(rowFor)));
    });
    if (!shown) box.append(el('p', { class: 'empty', text: 'Nothing matches your filters.' }));
    $('error').hidden = true;
  }

  function rowFor(it) {
    const cat = catById[it.category];
    const [, m, d] = parts(it.date);
    const meta = [it.time, it.channel, it.location, it.owner && `Owner: ${it.owner}`].filter(Boolean).join(' \u00B7 ');
    return el('button', { type: 'button', class: 'row', color: cat.color, onclick: () => openDetail(it) },
      el('span', { class: 'row-date' }, `${MON_SHORT[m - 1]} ${d}`,
        el('small', { text: it.end_date ? `to ${fmt(it.end_date).split(', ')[1]}` : DOW[weekday(it.date)] })),
      el('span', null, el('span', { class: 'row-title', text: it.title }), meta ? el('br') : null,
        meta ? el('span', { class: 'row-meta', text: meta }) : null),
      el('span', { class: 'tags' },
        it.placeholder ? el('span', { class: 'tag ph', text: 'PLACEHOLDER' }) : null,
        el('span', { class: 'tag', text: it.status }),
        el('span', { class: 'tag cat', color: cat.color, text: cat.label })));
  }

  // ---------- Detail dialog ----------
  function openDetail(it) {
    const cat = catById[it.category];
    const facts = [
      ['When', fmtRange(it)], ['Time', it.time], ['Channel', it.channel], ['Location', it.location],
      ['Owner', it.owner], ['Status', it.status],
    ].filter(([, v]) => v);
    const body = [
      el('div', { class: 'detail-top', color: cat.color },
        el('span', { class: 'tags', style: null },
          el('span', { class: 'tag cat', color: cat.color, text: cat.label }),
          it.placeholder ? el('span', { class: 'tag ph', text: 'PLACEHOLDER' }) : null),
        el('h2', { id: 'detail-title', text: it.title }),
        el('div', { class: 'when', text: fmtRange(it) })),
      el('div', { class: 'detail-body' },
        el('dl', { class: 'facts' }, facts.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])),
        it.description ? el('p', { class: 'desc', text: it.description }) : null,
        it.link ? el('p', null, el('a', { href: it.link, target: '_blank', rel: 'noopener noreferrer', text: 'Open link \u2197' })) : null,
        el('p', { class: 'source' }, 'Edit this item in GitHub: ', el('code', { text: it.source })))];
    body[0].querySelector('.tags').style.justifyContent = 'flex-start';
    show(body);
  }

  function openDay(d, list) {
    show([
      el('div', { class: 'detail-top' }, el('h2', { id: 'detail-title', text: fmt(d) }),
        el('div', { class: 'when', text: `${list.length} items` })),
      el('div', { class: 'detail-body' }, list.map(rowFor)),
    ]);
  }

  function show(children) {
    const dlg = $('detail');
    $('detail-body').replaceChildren(...children);
    if (!dlg.open) dlg.showModal();
  }

  // ---------- View switching ----------
  function setView(v) {
    state.view = v;
    document.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
    $('month-view').hidden = v !== 'month';
    $('list-view').hidden = v !== 'list';
    const mo = months[state.month];
    history.replaceState(null, '', v === 'month' ? `#${mo.y}-${pad(mo.m + 1)}` : '#list');
    render();
  }

  function render() {
    renderFilters();
    renderOverview();
    if (state.view === 'month') renderMonth(); else renderList();
  }

  // ---------- Start ----------
  function init(data) {
    cfg = data.config;
    items = data.items;
    catById = Object.fromEntries(cfg.categories.map((c) => [c.id, c]));
    cfg.categories.forEach((c) => state.active.add(c.id));

    const [sy, sm] = cfg.start.split('-').map(Number);
    months = Array.from({ length: cfg.months }, (_, i) => {
      const dt = new Date(sy, sm - 1 + i, 1);
      const y = dt.getFullYear(); const m = dt.getMonth();
      return { y, m, first: iso(y, m, 1), last: iso(y, m, lastDay(y, m)) };
    });

    document.title = cfg.title;
    $('site-title').textContent = cfg.title;
    $('site-subtitle').textContent = cfg.subtitle || '';
    $('built-at').textContent = `Last updated ${new Date(data.builtAt).toLocaleString()}`;

    const ph = items.filter((it) => it.placeholder).length;
    if (ph) {
      const b = $('placeholder-banner');
      b.hidden = false;
      b.replaceChildren(el('strong', { text: `${ph} PLACEHOLDER example ${ph === 1 ? 'entry' : 'entries'}. ` }),
        'Replace or delete them in the content folders on GitHub, or set ', el('code', { text: 'placeholder: false' }), ' once an item is real.');
    }

    // Start on the month from the link (#2027-03), else today's month if it is in range, else the first month.
    const hash = location.hash.slice(1);
    const fromHash = months.findIndex((mo) => `${mo.y}-${pad(mo.m + 1)}` === hash);
    const fromToday = months.findIndex((mo) => todayIso >= mo.first && todayIso <= mo.last);
    state.month = fromHash >= 0 ? fromHash : Math.max(fromToday, 0);

    $('prev').addEventListener('click', () => { state.month = Math.max(0, state.month - 1); setView('month'); });
    $('next').addEventListener('click', () => { state.month = Math.min(months.length - 1, state.month + 1); setView('month'); });
    document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
    $('search').addEventListener('input', (e) => { state.query = e.target.value; render(); });
    $('detail-close').addEventListener('click', () => $('detail').close());
    $('detail').addEventListener('click', (e) => { if (e.target === $('detail')) $('detail').close(); });
    document.addEventListener('keydown', (e) => {
      if ($('detail').open || e.target.tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft') $('prev').click();
      if (e.key === 'ArrowRight') $('next').click();
    });

    setView(hash === 'list' ? 'list' : 'month');
  }

  fetch('data/calendar.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(init)
    .catch(() => {
      const e = $('error');
      e.hidden = false;
      e.textContent = 'The calendar data could not be loaded. If you opened index.html directly, run "node scripts/build.js" and open the dist folder through a web server instead.';
    });
})();
