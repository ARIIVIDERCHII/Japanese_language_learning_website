(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const app = (A.app = {});
  const VIEWS = ['today', 'practice', 'train', 'words', 'dialogs', 'talk', 'stats', 'prefs', 'profile'];
  const TITLES = { profile: 'Профиль', gate: 'Профиль' };

  let cur = null;
  let curName = '';
  let offs = [];
  let rendered = false;
  let drawnFor = null;
  let gateDrawn = '';

  const $main = () => document.getElementById('main');
  const gated = () => !!A.S.gate;

  function setNav(name) {
    U.$$('[data-nav]').forEach((a) => {
      const on = a.dataset.nav === name || (a.dataset.nav === 'dialogs' && name === 'talk' && a.closest('.tabbar'));
      if (on) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    const sub = document.getElementById('subnav');
    if (sub) {
      sub.hidden = !(name === 'dialogs' || name === 'talk');
      U.$$('a', sub).forEach((a) => a.setAttribute('aria-current', a.getAttribute('href') === '#' + name ? 'page' : 'false'));
    }
    const t = document.getElementById('top-title');
    const link = U.$(`.rail [data-nav="${name}"] span`);
    if (t) t.textContent = TITLES[name] || (link ? link.textContent : '');
  }

  const gateKey = () => {
    const S = A.S;
    return JSON.stringify([S.gate, S.pid, S.legacy || null, (Array.isArray(S.profiles) ? S.profiles : []).map((c) => [c.id, c.name, c.av, c.lvl])]);
  };
  const regate = () => {
    if (curName === 'gate' && gated() && gateKey() !== gateDrawn) app.render();
  };
  function drawGate(root) {
    let g = null;
    try {
      g = A.P.gate(root);
    } catch (e) {
      console.error(e);
      root.innerHTML = `<section class="sheet pad">${A.UI.empty('Профили не открылись', 'Обнови страницу, чтобы создать свой профиль или выбрать его.')}</section>`;
    }
    gateDrawn = gateKey();
    const fn = (k) => (g && typeof g[k] === 'function' ? g[k].bind(g) : null);
    return { nav: 'gate', onKey: fn('onKey'), leave: fn('leave') };
  }

  app.render = () => {
    const gate = gated();
    const name = (location.hash || '').replace(/^#/, '');
    const v = gate ? 'gate' : VIEWS.includes(name) && A.V[name] ? name : 'today';
    const same = v === curName;
    if (cur && cur.leave) {
      try {
        cur.leave();
      } catch (e) {
        console.error(e);
      }
    }
    offs.forEach((f) => f());
    offs = [];
    if (A.UI.hideTip) A.UI.hideTip();
    document.body.classList.toggle('gated', gate);
    const main = $main();
    main.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'view v-' + v;
    main.appendChild(root);
    curName = v;
    drawnFor = location.hash;
    if (gate) cur = drawGate(root);
    else {
      cur = A.V[v];
      const ctx = { on: (ev, fn) => offs.push(A.bus.on(ev, fn)) };
      try {
        cur.render(root, ctx);
      } catch (e) {
        console.error(e);
        root.innerHTML = `<section class="sheet pad">${A.UI.empty('Что-то сломалось', 'Этот экран не открылся. Попробуй другой раздел или обнови страницу.', '<a class="btn ghost" href="#today">На главную</a>')}</section>`;
      }
    }
    setNav(cur.nav || v);
    if (!same) window.scrollTo(0, 0);
    const a = document.activeElement;
    if (rendered && (!a || a === document.body)) main.focus({ preventScroll: true });
    rendered = true;
  };

  function show() {
    app.render();
    const m = $main();
    if (m && !m.contains(document.activeElement)) m.focus({ preventScroll: true });
  }
  function onRoute() {
    if (curName === 'gate' ? gated() : location.hash === drawnFor) return;
    show();
  }

  function meChips() {
    const S = A.S;
    const P = A.P;
    const card = typeof S.profile === 'function' ? S.profile() : null;
    const on = !!(card && !S.gate && P && P.avatar && P.name && P.levelText);
    const name = on ? P.name(card) : '';
    const rail = document.getElementById('rail-me');
    if (rail) {
      rail.innerHTML = on ? `${P.avatar(card, 'sm')}<span class="me-t"><b>${U.esc(name)}</b><small>${U.esc(P.levelText(card.lvl))} · сменить</small></span>` : '';
      rail.hidden = !on;
    }
    const top = document.getElementById('top-me');
    if (top) {
      top.innerHTML = on ? P.avatar(card, 'xs') : '';
      if (on) top.setAttribute('aria-label', `Профиль: ${name}`);
      else top.removeAttribute('aria-label');
      top.hidden = !on;
    }
  }

  function onProfile() {
    A.session = null;
    if (A.TTS && typeof A.TTS.stop === 'function') A.TTS.stop();
    if (A.MIC && typeof A.MIC.stop === 'function') A.MIC.stop();
    if (!gated() && A.S.pid && !A.S.vocab.size && !A.S.demo) {
      try {
        A.S.enterDemo();
      } catch (e) {
        console.error('demo', e);
      }
    }
    meChips();
    syncBadge();
    if (gated()) {
      if (curName !== 'gate') app.render();
      else regate();
      return;
    }
    if (location.hash !== '#today') location.hash = '#today';
    show();
  }
  function onProfiles() {
    meChips();
    regate();
  }

  const BUSY_AFTER = 1500;
  let badgeKey = '';
  let busySince = 0;
  let busyTimer = null;
  function syncBadge() {
    const b = document.getElementById('sync');
    if (!b) return;
    const S = A.S;
    const cloud = S.mode === 'cloud';
    const pend = cloud && S.pending() > 0;
    if (!pend) busySince = 0;
    else if (!busySince) busySince = Date.now();
    clearTimeout(busyTimer);
    const wait = busySince ? busySince + BUSY_AFTER - Date.now() : 0;
    if (pend && wait > 0) busyTimer = setTimeout(syncBadge, wait + 20);
    let ic = cloud ? 'cloud' : 'device';
    let t = 'Сохранено';
    let cls = '';
    let title = 'Прогресс хранится в твоём аккаунте Claude';
    if (S.demo && !S.gate) {
      ic = 'eye';
      t = 'Пример';
      cls = 'demo';
      title = 'Пример: ничего не сохраняется';
    } else if (S.syncError) {
      t = 'Не сохранилось';
      cls = 'err';
      title =
        S.syncError === 'local-full'
          ? 'Браузер не сохраняет прогресс — сделай резервную копию в настройках'
          : S.syncError === 'quota_exceeded'
          ? 'Облачное хранилище заполнено — часть изменений не сохранилась'
          : 'Сохранить не получилось — повторяю попытку';
    } else if (pend && wait <= 0) {
      t = 'Сохраняю…';
      cls = 'busy';
    } else if (!cloud) {
      t = 'В этом браузере';
      cls = 'local';
      title = S.note === 'no-write' ? 'Облако Claude не принимает изменения — прогресс хранится только в этом браузере' : 'Прогресс хранится только в этом браузере';
    }
    const key = [ic, cls, t, title].join('|');
    if (key === badgeKey) return;
    badgeKey = key;
    b.className = 'sync ' + cls;
    b.innerHTML = `${U.icon(ic)}<span>${U.esc(t)}</span>`;
    b.title = title;
  }

  async function boot() {
    let bytes = 0;
    let storeMsg = '';
    const msg = document.getElementById('boot-msg');
    let parts = null;
    if (msg) {
      msg.innerHTML = '<span>Загружаю базу фраз</span><span aria-hidden="true">…</span><span></span>';
      parts = msg.children;
    }
    const setText = (el, text) => {
      if (el && el.textContent !== text) el.textContent = text;
    };
    const paint = () => {
      if (!parts) return;
      setText(parts[1], bytes ? `: ${(bytes / 1048576).toFixed(1)} МБ` : '…');
      setText(parts[2], storeMsg ? ` · ${storeMsg}` : '');
    };
    const slow = setTimeout(() => {
      storeMsg = storeMsg || 'подключаю сохранение…';
      paint();
    }, 5000);
    A.AI.init().catch((e) => console.warn('ai init', e));
    try {
      await Promise.all([
        A.D.load((n) => {
          bytes = n;
          paint();
        }),
        A.S.init((text) => {
          storeMsg = text.replace(/…$/, '').toLowerCase() + '…';
          paint();
        }),
      ]);
    } catch (e) {
      console.error(e);
    }
    clearTimeout(slow);
    if (!A.D.words.length) {
      if (msg) msg.textContent = '';
      const box = document.getElementById('boot');
      box.querySelector('.boot-err').hidden = false;
      document.getElementById('boot-retry').addEventListener('click', () => location.reload());
      return;
    }
    if (!A.S.gate && A.S.pid && !A.S.vocab.size && !A.S.demo) {
      try {
        A.S.enterDemo();
      } catch (e) {
        console.error('demo', e);
      }
    }
    document.body.classList.add('ready');
    document.getElementById('boot').hidden = true;
    syncBadge();
    A.bus.on('sync', syncBadge);
    A.bus.on('demo', syncBadge);
    A.bus.on('vocab', syncBadge);
    A.bus.on('demo', (on) => {
      if (!on && !['words', 'train', 'dialogs', 'talk', 'gate'].includes(curName)) app.render();
    });
    A.bus.on('vocab', (e) => {
      if (e && e.reload && (curName === 'practice' || curName === 'prefs')) app.render();
      else if (e && e.reload) regate();
    });
    meChips();
    A.bus.on('profile', onProfile);
    A.bus.on('profiles', onProfiles);
    window.addEventListener('hashchange', onRoute);
    document.addEventListener('keydown', (e) => {
      if (document.getElementById('modal-root').children.length) return;
      if (gated() && curName !== 'gate') return;
      if (cur && cur.onKey) cur.onKey(e);
    });
    app.render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
