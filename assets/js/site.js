{
  const qsa = (s, r = document) => Array.from(r.querySelectorAll(s));
  // Nothing is stored on the visitor's device (no cookies, no localStorage).

  // Home: category checkboxes + grid/list toggle
  const entries = document.getElementById('entries');
  if (entries) {
    const boxes = qsa('.filterbar input[type=checkbox]');
    const empty = entries.nextElementSibling;
    const apply = () => {
      const on = boxes.filter(b => b.checked).map(b => b.value);
      let shown = 0;
      qsa('.entry', entries).forEach(e => {
        const ok = on.includes(e.dataset.cat);
        e.hidden = !ok;
        if (ok) shown++;
      });
      if (empty && empty.classList.contains('empty')) empty.hidden = shown > 0;
    };
    boxes.forEach(b => b.addEventListener('change', apply));
    const setView = v => {
      entries.classList.toggle('is-grid', v === 'grid');
      entries.classList.toggle('is-list', v === 'list');
      qsa('.views button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
    };
    qsa('.views button').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
    setView('grid');
    apply();
  }

  // Writing and Knowledge Base: category and topic filters
  const rows = document.getElementById('rows');
  if (rows) {
    const empty = rows.nextElementSibling;
    const tabs = qsa('.tabs button');
    const pick = t => {
      let shown = 0;
      qsa('.row', rows).forEach(r => {
        const matchesTopic = r.dataset.topics?.split(' ').includes(t);
        const ok = t === 'All' || r.dataset.cat === t || matchesTopic;
        r.hidden = !ok;
        if (ok) shown++;
      });
      tabs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === t)));
      if (empty && empty.classList.contains('empty')) empty.hidden = shown > 0;
    };
    tabs.forEach(b => b.addEventListener('click', () => pick(b.dataset.tab)));
    const fromHash = decodeURIComponent(location.hash.slice(1));
    pick(tabs.some(b => b.dataset.tab === fromHash) ? fromHash : 'All');
  }

  // About: English / Deutsch
  const langBtns = qsa('.lang-switch button');
  if (langBtns.length) {
    const setLang = l => {
      qsa('[data-lang-block]').forEach(b => { b.hidden = b.dataset.langBlock !== l; });
      langBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === l)));
    };
    langBtns.forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));
    setLang(location.hash === '#de' ? 'de' : 'en');
  }

  // Home: growth of total followers and views, drawn as inline SVG
  const stats = document.getElementById('life-stats');
  if (stats) {
    const history = JSON.parse(stats.dataset.history).map(r => ({ ...r, t: Date.parse(r.date) }));
    const full = new Intl.NumberFormat('en');
    const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 });
    const dateFormat = o => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' });
    const longDate = dateFormat({ day: 'numeric', month: 'short', year: 'numeric' });
    const DAY = 864e5;

    const svgEl = (name, attrs, parent, text) => {
      const e = document.createElementNS('http://www.w3.org/2000/svg', name);
      Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
      if (text !== undefined) e.textContent = text;
      if (parent) parent.append(e);
      return e;
    };

    // Round axis steps; the axis starts at zero unless the values sit far above it.
    const yTicks = values => {
      const max = Math.max(...values);
      const min = Math.min(...values);
      const base = min < max * 0.5 ? 0 : min;
      const raw = Math.max((max - base) / 3, 1);
      const mag = 10 ** Math.floor(Math.log10(raw));
      const step = [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw);
      const ticks = [];
      for (let v = Math.floor(base / step) * step; ; v += step) {
        ticks.push(v);
        if (v >= max && ticks.length > 1) return ticks;
      }
    };

    const draw = box => {
      const rows = history.filter(r => r.t && Number.isFinite(r[box.dataset.metric]));
      const width = box.clientWidth;
      if (rows.length < 2 || !width) return;
      const value = r => r[box.dataset.metric];
      const first = rows[0];
      const last = rows[rows.length - 1];
      const ticks = yTicks(rows.map(value));
      const labels = ticks.map(v => compact.format(v));
      const height = 220;
      const left = Math.max(...labels.map(l => l.length)) * 8 + 12;
      const right = width - 8;
      const top = 10;
      const bottom = height - 28;
      const x = t => left + (t - first.t) / (last.t - first.t) * (right - left);
      const y = v => bottom - (v - ticks[0]) / (ticks[ticks.length - 1] - ticks[0]) * (bottom - top);

      box.replaceChildren();
      const svg = svgEl('svg', {
        viewBox: `0 0 ${width} ${height}`, role: 'img', tabindex: 0,
        'aria-label': `${box.dataset.label}: ${full.format(value(first))} on ${longDate.format(first.t)}, ${full.format(value(last))} on ${longDate.format(last.t)}`
      }, box);
      ticks.forEach((v, i) => {
        svgEl('line', { class: 'grid', x1: left, x2: right, y1: y(v), y2: y(v) }, svg);
        svgEl('text', { x: left - 8, y: y(v) + 4, 'text-anchor': 'end' }, svg, labels[i]);
      });

      const days = Math.round((last.t - first.t) / DAY);
      const axisDate = dateFormat(days > 300 ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
      const parts = Math.min(days, Math.max(1, Math.floor((right - left) / 120)));
      for (let i = 0; i <= parts; i++) {
        const t = first.t + Math.round(days * i / parts) * DAY;
        svgEl('text', { x: x(t), y: height - 6, 'text-anchor': i === 0 ? 'start' : i === parts ? 'end' : 'middle' }, svg, axisDate.format(t));
      }

      svgEl('path', { class: 'line', d: 'M' + rows.map(r => `${x(r.t).toFixed(1)} ${y(value(r)).toFixed(1)}`).join('L') }, svg);
      const cross = svgEl('line', { class: 'cross', y1: top, y2: bottom, visibility: 'hidden' }, svg);
      const dot = svgEl('circle', { class: 'dot', r: 5 }, svg);
      const tip = document.createElement('div');
      tip.className = 'growth-tip';
      tip.setAttribute('aria-live', 'polite');
      box.append(tip);

      let index = rows.length - 1;
      const show = i => {
        index = Math.min(rows.length - 1, Math.max(0, i));
        const r = rows[index];
        const px = x(r.t);
        cross.setAttribute('x1', px);
        cross.setAttribute('x2', px);
        cross.setAttribute('visibility', 'visible');
        dot.setAttribute('cx', px);
        dot.setAttribute('cy', y(value(r)));
        const number = document.createElement('strong');
        number.textContent = full.format(value(r));
        tip.replaceChildren(number, longDate.format(r.t));
        tip.hidden = false;
        const flip = px + 12 + tip.offsetWidth > width;
        tip.style.left = `${flip ? px - 12 - tip.offsetWidth : px + 12}px`;
      };
      const reset = () => {
        index = rows.length - 1;
        cross.setAttribute('visibility', 'hidden');
        dot.setAttribute('cx', x(last.t));
        dot.setAttribute('cy', y(value(last)));
        tip.hidden = true;
      };
      const point = e => {
        const px = e.clientX - svg.getBoundingClientRect().left;
        let best = 0;
        rows.forEach((r, i) => { if (Math.abs(x(r.t) - px) < Math.abs(x(rows[best].t) - px)) best = i; });
        show(best);
      };
      svg.addEventListener('pointermove', point);
      svg.addEventListener('pointerdown', point);
      svg.addEventListener('pointerleave', reset);
      svg.addEventListener('blur', reset);
      svg.addEventListener('keydown', e => {
        const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!move) return;
        e.preventDefault();
        show(index + move);
      });
      reset();
    };

    const charts = qsa('.growth', stats);
    let drawnWidth = 0;
    new ResizeObserver(() => {
      if (charts[0].clientWidth === drawnWidth) return;
      drawnWidth = charts[0].clientWidth;
      charts.forEach(draw);
    }).observe(stats);
  }
}
