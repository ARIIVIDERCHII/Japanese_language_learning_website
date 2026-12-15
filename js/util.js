(function () {
  'use strict';
  const A = (window.A = window.A || {});
  const U = (A.U = {});

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  U.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  U.$ = (sel, root) => (root || document).querySelector(sel);
  U.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  U.el = (html) => {
    const t = document.createElement('template');
    t.innerHTML = String(html).trim();
    return t.content.firstElementChild;
  };
  U.icon = (name, cls) => `<svg class="ic ${cls || ''}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

  U.fnv = (s) => {
    let h = 0x811c9dc5;
    for (const ch of String(s)) {
      h ^= ch.codePointAt(0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  };
  U.wid = (w) => 'w' + U.fnv(String(w).trim()).toString(36);

  U.emoji = (s) => {
    s = String(s || '').trim();
    let parts;
    try {
      parts = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((x) => x.segment);
    } catch (e) {
      parts = Array.from(s);
    }
    parts = parts.filter((x) => x.trim() && !/^[\uFE0F\u200D]$/.test(x)).slice(0, 4);
    return `<span class="emo n${parts.length}">${parts.map((p) => `<i>${U.esc(p)}</i>`).join('')}</span>`;
  };

  U.rand = (n) => Math.floor(Math.random() * n);
  U.pick = (a) => a[U.rand(a.length)];
  U.shuffle = (a) => {
    const b = a.slice();
    for (let i = b.length - 1; i > 0; i--) {
      const j = U.rand(i + 1);
      const t = b[i];
      b[i] = b[j];
      b[j] = t;
    }
    return b;
  };
  U.sample = (a, n) => U.shuffle(a).slice(0, n);
  U.uniq = (a) => Array.from(new Set(a));
  U.clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  U.sum = (a, f) => a.reduce((s, x) => s + (f ? f(x) : x), 0);

  const pad = (n) => String(n).padStart(2, '0');
  U.DAY = 86400000;
  U.dayKey = (t) => {
    const d = t == null ? new Date() : new Date(t);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  U.today = () => U.dayKey();
  U.parseDay = (k) => {
    const [y, m, d] = String(k).split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  U.addDays = (k, n) => {
    const d = U.parseDay(k);
    d.setDate(d.getDate() + n);
    return U.dayKey(d);
  };
  const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const WD = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
  U.dateLong = (d) => {
    d = d || new Date();
    return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${WD[d.getDay()]}`;
  };
  U.dateShort = (k) => {
    const d = U.parseDay(k);
    return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
  };
  U.ago = (ts) => {
    if (!ts) return 'ещё не было';
    const days = Math.round((U.parseDay(U.today()) - U.parseDay(U.dayKey(ts))) / U.DAY);
    if (days <= 0) return 'сегодня';
    if (days === 1) return 'вчера';
    if (days < 7) return `${days} ${U.plural(days, ['день', 'дня', 'дней'])} назад`;
    if (days < 60) {
      const w = Math.round(days / 7);
      return `${w} ${U.plural(w, ['неделю', 'недели', 'недель'])} назад`;
    }
    const m = Math.round(days / 30);
    return `${m} ${U.plural(m, ['месяц', 'месяца', 'месяцев'])} назад`;
  };
  U.inDays = (ts) => {
    const days = Math.round((U.parseDay(U.dayKey(ts)) - U.parseDay(U.today())) / U.DAY);
    if (days <= 0) return 'сегодня';
    if (days === 1) return 'завтра';
    return `через ${days} ${U.plural(days, ['день', 'дня', 'дней'])}`;
  };

  U.plural = (n, f) => {
    const a = Math.abs(n) % 100;
    const b = a % 10;
    if (a > 10 && a < 20) return f[2];
    if (b > 1 && b < 5) return f[1];
    if (b === 1) return f[0];
    return f[2];
  };
  U.nf = (n, f) => `${n} ${U.plural(n, f)}`;
  U.pct = (x) => `${Math.round((x || 0) * 100)}%`;
  U.WORDS = ['слово', 'слова', 'слов'];

  U.lev = (a, b) => {
    a = Array.from(a);
    b = Array.from(b);
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  };

  U.debounce = (fn, ms) => {
    let t = null;
    let last = [];
    const run = () => {
      t = null;
      const args = last;
      last = [];
      fn(...args);
    };
    const f = (...args) => {
      last = args;
      clearTimeout(t);
      t = setTimeout(run, ms);
    };
    f.flush = () => {
      if (t === null) return;
      clearTimeout(t);
      run();
    };
    f.cancel = () => {
      clearTimeout(t);
      t = null;
      last = [];
    };
    f.pending = () => t !== null;
    return f;
  };

  U.toast = (msg, kind) => {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const t = document.createElement('div');
    t.className = 'toast' + (kind ? ' ' + kind : '');
    t.textContent = msg;
    root.appendChild(t);
    setTimeout(() => t.classList.add('out'), 2600);
    setTimeout(() => t.remove(), 3000);
  };

  const stack = [];
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
  const focusables = (box) => U.$$(FOCUSABLE, box).filter((x) => x.getClientRects().length > 0);
  const topModal = () => stack[stack.length - 1] || null;
  const syncInert = () => {
    const top = topModal();
    U.$$('.app, .tabbar').forEach((x) => {
      x.inert = !!top;
    });
    stack.forEach((m) => {
      m.bg.inert = m !== top;
    });
  };
  const cssq = (s) => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'));
  const restoreFocus = (rec) => {
    let r = rec;
    let t = r.prev;
    while (t && !t.isConnected && r.parent && r.parent.closed) {
      r = r.parent;
      t = r.prev;
    }
    const top = topModal();
    if (t && (!t.isConnected || (top && !top.bg.contains(t)))) {
      let found = null;
      if (t.nodeType === 1) {
        for (const a of ['data-open-word', 'data-id', 'data-key', 'id']) {
          const v = t.getAttribute(a);
          if (v && (found = (top ? top.bg : document).querySelector(`[${a}="${cssq(v)}"]`))) break;
        }
      }
      t = found;
    }
    if (!t || t === document.body || !t.focus) t = top ? focusables(top.box)[0] || top.box : document.getElementById('main');
    if (t) t.focus(t.id === 'main' ? { preventScroll: true } : undefined);
  };
  document.addEventListener(
    'keydown',
    (e) => {
      const top = topModal();
      if (!top) return;
      if (e.key === 'Escape') {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!top.canClose || top.canClose()) top.close();
      } else if (e.key === 'Tab') {
        const list = focusables(top.box);
        const a = document.activeElement;
        if (!list.length) {
          e.preventDefault();
          top.box.focus();
        } else if (!top.box.contains(a)) {
          e.preventDefault();
          (e.shiftKey ? list[list.length - 1] : list[0]).focus();
        } else if (e.shiftKey && (a === list[0] || a === top.box)) {
          e.preventDefault();
          list[list.length - 1].focus();
        } else if (!e.shiftKey && a === list[list.length - 1]) {
          e.preventDefault();
          list[0].focus();
        }
      }
    },
    true
  );
  document.addEventListener('focusin', (e) => {
    const top = topModal();
    if (top && e.target instanceof Node && !top.bg.contains(e.target)) (focusables(top.box)[0] || top.box).focus();
  });

  U.modal = (o) => {
    const root = document.getElementById('modal-root');
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal${o.wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${U.esc(o.title || '')}">
      <div class="modal-h"><h2>${U.esc(o.title || '')}</h2><button class="btn ghost sm x" aria-label="Закрыть">${U.icon('x')}</button></div>
      <div class="modal-b"></div>
      ${o.actions && o.actions.length ? '<div class="modal-f"></div>' : ''}
    </div>`;
    const box = bg.querySelector('.modal');
    box.tabIndex = -1;
    const body = bg.querySelector('.modal-b');
    if (typeof o.body === 'string') body.innerHTML = o.body;
    else if (o.body) body.appendChild(o.body);
    const rec = { bg, box, prev: document.activeElement, parent: topModal(), closed: false, close: null, canClose: o.canClose };
    let off = null;
    const close = () => {
      if (rec.closed) return;
      rec.closed = true;
      if (off) off();
      const i = stack.indexOf(rec);
      if (i >= 0) stack.splice(i, 1);
      bg.remove();
      syncInert();
      try {
        if (o.onClose) o.onClose();
      } finally {
        restoreFocus(rec);
      }
    };
    rec.close = close;
    bg.addEventListener('mousedown', (e) => {
      if (e.target === bg && topModal() === rec && (!o.canClose || o.canClose())) close();
    });
    bg.querySelector('.x').addEventListener('click', () => {
      if (!o.canClose || o.canClose()) close();
    });
    const foot = bg.querySelector('.modal-f');
    (o.actions || []).forEach((a) => {
      const b = document.createElement('button');
      b.className = 'btn ' + (a.kind || '');
      b.textContent = a.label;
      b.addEventListener('click', async () => {
        if (a.onClick) {
          const r = await a.onClick(b);
          if (r === false) return;
        }
        if (a.close !== false) close();
      });
      foot.appendChild(b);
    });
    root.appendChild(bg);
    stack.push(rec);
    syncInert();
    if (o.profile && A.bus)
      off = A.bus.on('profile', () => {
        rec.prev = null;
        close();
      });
    const first = bg.querySelector('[autofocus]') || bg.querySelector('.modal-b input, .modal-b textarea, .modal-b button') || bg.querySelector('.x');
    if (first) setTimeout(() => topModal() === rec && first.focus(), 30);
    return { el: bg, body, close };
  };

  U.confirm = (text, ok, danger) =>
    new Promise((resolve) => {
      let done = false;
      U.modal({
        title: 'Подтверди',
        body: `<p class="lead">${U.esc(text)}</p>`,
        profile: true,
        actions: [
          { label: 'Отмена', kind: 'ghost', onClick: () => { done = true; resolve(false); } },
          { label: ok || 'Да', kind: danger ? 'danger' : 'pri', onClick: () => { done = true; resolve(true); } },
        ],
        onClose: () => { if (!done) resolve(false); },
      });
    });

  U.hanamaru = (size) => {
    const c = 50;
    let petals = '';
    const n = 11;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = c + 42 * Math.cos(a);
      const y = c + 42 * Math.sin(a);
      petals += (i === 0 ? 'M' : 'A9 9 0 0 1 ') + x.toFixed(1) + ' ' + y.toFixed(1) + ' ';
    }
    let spiral = '';
    for (let t = 0; t <= 4.2 * Math.PI; t += 0.25) {
      const r = 6 + t * 2.15;
      spiral += (t === 0 ? 'M' : 'L') + (c + r * Math.cos(t)).toFixed(1) + ' ' + (c + r * Math.sin(t)).toFixed(1) + ' ';
    }
    return `<svg viewBox="0 0 100 100" width="${size || 96}" height="${size || 96}" aria-hidden="true" class="hanamaru"><path d="${petals}" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/><path d="${spiral}" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/></svg>`;
  };
})();
