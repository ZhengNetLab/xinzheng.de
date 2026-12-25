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
}
