(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const JP = A.JP;
  const UI = (A.UI = {});
  A.V = A.V || {};

  const emptyReason = (opts, items) => {
    if (items.reason) return items.reason;
    const L = A.SRS.lists(A.S.vocab, A.S.days, Date.now());
    const pool = { due: L.due, errors: L.errors, passive: L.passive, cold: L.cold.concat(L.cool), new: L.newW }[opts.focus] || L.all;
    const n = opts.tag ? pool.filter((v) => ((A.D.info(v.id) || {}).tags || []).includes(opts.tag)).length : pool.length;
    return n ? 'no-exercises' : 'no-words';
  };

  UI.startSession = (opts, items) => {
    opts = Object.assign({}, opts || {});
    items = items || A.EX.plan(opts);
    if (!items.length) {
      const typed = opts.mode && opts.mode !== 'auto';
      U.toast(
        opts.ids
          ? 'Для этих слов пока нет подходящих заданий'
          : opts.focus
          ? emptyReason(opts, items) === 'no-words'
            ? 'Сейчас нет слов под этот фильтр — отличная новость'
            : typed
            ? 'Для этих слов нет заданий такого типа — попробуй другой режим'
            : 'У этих слов пока нет примеров для упражнений'
          : 'Нет подходящих заданий: добавь слова или смени фильтры'
      );
      return false;
    }
    const old = A.session;
    if (old && old.pending) {
      const p = old.pending;
      old.pending = null;
      p.results.forEach((r) => A.S.record(r));
    }
    A.session = { opts, items, i: 0, done: [], pending: null, started: Date.now() };
    if (location.hash === '#train') A.app.render();
    else location.hash = '#train';
    return true;
  };

  UI.levelName = (lvl) => A.SRS.LEVELS[lvl].ru;
  UI.meter = (lvl) =>
    `<span class="meter" title="${U.esc(UI.levelName(lvl))}" aria-label="Уровень: ${U.esc(UI.levelName(lvl))}">${[1, 2, 3, 4]
      .map((k) => `<i class="${k <= lvl ? 'on' : ''}"></i>`)
      .join('')}</span>`;
  UI.ring = (frac, size, inner) => {
    const r = 42;
    const c = 2 * Math.PI * r;
    const f = U.clamp(frac || 0, 0, 1);
    return `<span class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="ring-bg" cx="50" cy="50" r="${r}"/><circle class="ring-fg" cx="50" cy="50" r="${r}" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 50 50)"/></svg><span class="ring-in">${inner || ''}</span></span>`;
  };
  UI.bar = (frac, cls) => `<span class="bar ${cls || ''}"><i style="width:${Math.round(U.clamp(frac || 0, 0, 1) * 100)}%"></i></span>`;
  UI.glyph = (g) => (g === 2 ? '◯' : g === 1 ? '△' : '✕');
  UI.empty = (title, text, actions) =>
    `<div class="empty"><div class="empty-mark" aria-hidden="true">空</div><h3>${U.esc(title)}</h3>${text ? `<p>${U.esc(text)}</p>` : ''}${actions ? `<div class="row">${actions}</div>` : ''}</div>`;

  UI.wordChip = (v, extra) => {
    const info = A.D.info(v.id) || v;
    return `<button type="button" class="wchip" data-open-word="${U.esc(v.id)}"><span class="jp">${U.esc(info.w)}</span><small>${U.esc(info.m)}</small>${extra || ''}</button>`;
  };

  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-open-word]');
    if (b) {
      e.preventDefault();
      UI.wordModal(b.dataset.openWord);
    }
  });

  document.addEventListener('click', (e) => {
    const r = document.body.dataset.furi === 'hover' && e.target.closest && e.target.closest('ruby');
    if (r) r.classList.toggle('show');
  });

  let tipEl = null;
  const showTip = (t) => {
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.className = 'tip';
      tipEl.setAttribute('role', 'tooltip');
      document.body.appendChild(tipEl);
    }
    tipEl.textContent = '';
    String(t.dataset.tip)
      .split('\n')
      .forEach((line, i) => {
        const p = document.createElement(i ? 'span' : 'b');
        p.textContent = line;
        tipEl.appendChild(p);
      });
    tipEl.hidden = false;
    const r = t.getBoundingClientRect();
    const w = tipEl.offsetWidth;
    const h = tipEl.offsetHeight;
    let x = r.left + r.width / 2 - w / 2;
    x = U.clamp(x, 8, window.innerWidth - w - 8);
    let y = r.top - h - 8;
    if (y < 8) y = r.bottom + 8;
    tipEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  };
  const hideTip = () => {
    if (tipEl) tipEl.hidden = true;
  };
  document.addEventListener('pointerover', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (t) showTip(t);
    else hideTip();
  });
  document.addEventListener('focusin', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (t) showTip(t);
    else hideTip();
  });
  document.addEventListener('scroll', hideTip, true);
  UI.hideTip = hideTip;

  const TYRU = () => Object.fromEntries(Object.entries(A.EX.TYPES).map(([k, t]) => [k, t.ru]).concat([['dialog', 'Диалог'], ['chat', 'Разговор'], ['photo', 'Фото'], ['write', 'Письмо']]));
  UI.typeName = (ty) => TYRU()[ty] || ty;

  UI.addSentences = (id, got) => {
    const v = A.S.vocab.get(id);
    if (!v || !got || !got.length) return 0;
    const key = (s) => JP.plain(s.j).replace(/[\s　]/g, '');
    const seen = new Set(A.D.sentences(id).map(key));
    const add = got.filter((s) => {
      const k = key(s);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    if (add.length) A.S.updateWord(id, { x: (Array.isArray(v.x) ? v.x : []).concat(add).slice(-12) });
    return add.length;
  };

  UI.wordModal = (id) => {
    if (!A.D.info(id)) return;
    const body = document.createElement('div');
    body.className = 'wcard';
    let left = !A.S.pid;
    const offProfile = A.bus.on('profile', () => (left = true));
    const mine = () => !left;
    let busy = null;
    const saveMm = () => {
      const i = U.$('.wc-mm input', body);
      const cur = A.S.vocab.get(id);
      if (!i || !cur || !mine()) return;
      const mm = i.value.trim();
      if (mm === (cur.mm || '')) return;
      A.S.updateWord(id, { mm });
      U.toast('Перевод сохранён');
    };
    const m = U.modal({
      title: 'Карточка слова',
      body,
      wide: true,
      profile: true,
      onClose: () => {
        if (busy) busy.abort();
        saveMm();
        offProfile();
      },
    });
    const draw = () => {
      const S = A.S;
      const SRS = A.SRS;
      const inf = A.D.info(id);
      if (!inf) return m.close();
      const prevMm = U.$('.wc-mm input', body);
      const typed = prevMm ? prevMm.value : null;
      const caret = prevMm && document.activeElement === prevMm ? [prevMm.selectionStart, prevMm.selectionEnd] : null;
      const v = S.vocab.get(id);
      const now = Date.now();
      const st = v && v.st;
      const started = !!(st && st.n);
      const lvl = v ? SRS.level(v, now) : 0;
      const str = v ? SRS.strength(v, now) : 0;
      const fresh = v ? SRS.fresh(v, now) : 'new';
      const sents = A.D.sentences(id);
      const tags = (inf.tags || []).filter((t) => A.D.TAGS[t]).map((t) => `<span class="tag">${U.esc(A.D.TAGS[t])}</span>`).join('');
      const pair = (p) => (p && p[1] ? `${U.pct(p[0] / p[1])} <small>(${p[1]})</small>` : '—');
      const regs = started
        ? JP.REGS.filter((g) => st.rg[g] && st.rg[g][1])
            .map((g) => `<div class="kv-bar">${JP.regBadge(g)}${UI.bar(st.rg[g][0] / st.rg[g][1], 'reg-' + g)}<span>${U.pct(st.rg[g][0] / st.rg[g][1])}</span></div>`)
            .join('')
        : '';
      const hist = started && st.h.length ? `<div class="hist" aria-label="Последние ответы">${st.h.map((h) => `<i class="g${h[1] === 2 ? 2 : h[1] === 1 ? 1 : 0}" title="${U.esc(UI.typeName(h[2]))}, ${U.esc(U.ago(h[0]))}">${UI.glyph(h[1])}</i>`).join('')}</div>` : '';
      const passive = v && SRS.passive(v);
      const pos = inf.inDb || (v && v.p) ? JP.POS[inf.p] || '' : '';
      const lv = (inf.inDb || (v && v.l != null)) && inf.l != null ? (inf.l ? 'JLPT ' + A.D.LEVELS[inf.l] : 'вне JLPT') : '';
      const meta = [pos, lv, inf.inDb ? '' : 'своё слово'].filter(Boolean).join(' · ');
      const canTrain = !!v && A.EX.plan({ mode: 'auto', ids: [id], size: 5 }).length > 0;
      const noSents =
        (inf.inDb ? 'В базе нет примеров с этим словом.' : 'У этого слова пока нет примеров.') +
        (v && !canTrain ? ' Без них оно не попадёт в упражнения.' : '') +
        (v && A.AI.ok ? ' Claude может сочинить их — кнопка ниже.' : v && !canTrain ? ' Сочинить их может Claude, когда страница открыта в Claude.' : '');
      body.innerHTML = `
        <div class="wc-top">
          <div class="wc-word">
            <p class="jp wc-w">${U.esc(inf.w)}</p>
            ${inf.r && inf.r !== inf.w ? `<p class="jp wc-r">${U.esc(inf.r)}</p>` : ''}
          </div>
          <div class="wc-meta">
            <p class="wc-m">${U.esc(inf.m)} ${A.TTS.button(inf.r || inf.w, null, 'Произношение')}</p>
            ${meta ? `<p class="wc-pos">${U.esc(meta)}</p>` : ''}
            ${tags ? `<p class="tags">${tags}</p>` : ''}
            ${inf.n ? `<p class="wc-note">${U.esc(inf.n)}</p>` : ''}
          </div>
        </div>
        ${
          v
            ? `<div class="wc-stats">
            <div class="wc-lvl">${UI.meter(lvl)}<div><b>${U.esc(UI.levelName(lvl))}</b><span>${started ? `сила ${str}% · ${U.esc(SRS.FRESH[fresh])}` : 'ещё не тренировалось'}</span></div>
              ${passive ? '<span class="stone" title="Узнаёшь, но сам почти не используешь">石 окаменевает</span>' : ''}</div>
            ${
              started
                ? `<dl class="kv">
              <div><dt>Ответов</dt><dd>${st.n} <small>◯${st.ok} △${st.cl} ✕${st.bad}</small></dd></div>
              <div><dt>Узнавание</dt><dd>${pair(st.p)}</dd></div>
              <div><dt>Употребление</dt><dd>${pair(st.a)}</dd></div>
              <div><dt>Последний раз</dt><dd>${U.esc(U.ago(st.last))}</dd></div>
              <div><dt>Повторить</dt><dd>${st.srs && st.srs.due ? U.esc(U.inDays(st.srs.due)) : '—'}</dd></div>
            </dl>${regs ? `<div class="wc-regs">${regs}</div>` : ''}${hist}`
                : ''
            }
          </div>
          <label class="field wc-mm"><span>Свой перевод</span><input class="inp" value="${U.esc(v.mm || '')}" placeholder="${U.esc((A.D.byId.get(id) || {}).m || v.m || 'перевод')}" maxlength="80"></label>`
            : ''
        }
        <div class="wc-sents">
          <h3>Примеры <small>${sents.length}</small></h3>
          ${
            sents.length
              ? `<ul class="sents">${sents
                  .map(
                    (s) => `<li>${JP.regBadge(s.g, s.c)}<p class="jp">${JP.html(s.j, { t: s.t, mode: 'mark' })}</p><p class="tr">${U.esc(s.ru)}</p><div class="s-acts">${A.TTS.button(JP.plain(s.j))}${s.own ? `<button type="button" class="btn ghost sm del-s" data-k="${U.esc(s.k)}" aria-label="Удалить пример">${U.icon('trash')}</button>` : ''}</div></li>`
                  )
                  .join('')}</ul>`
              : `<p class="muted">${U.esc(noSents)}</p>`
          }
        </div>
        <div class="wc-acts row">
          ${
            v
              ? `<button type="button" class="btn pri go-train"${canTrain ? '' : ' disabled'}>${U.icon('target')}Тренировать слово</button>
                 ${A.AI.ok ? `<button type="button" class="btn ghost gen"${busy ? ' disabled' : ''}>${U.icon('spark')}${busy ? 'Claude сочиняет…' : 'Сочинить примеры'}</button>` : ''}
                 <button type="button" class="btn ghost danger-t rm">${U.icon('trash')}Убрать из моих слов</button>`
              : `<button type="button" class="btn pri add">${U.icon('plus')}Добавить в мои слова</button>`
          }
        </div>`;
      const mm = U.$('.wc-mm input', body);
      if (mm) {
        if (typed != null) mm.value = typed;
        if (caret) {
          mm.focus();
          mm.setSelectionRange(caret[0], caret[1]);
        }
        mm.addEventListener('change', saveMm);
      }
      U.$$('.del-s', body).forEach((b) =>
        b.addEventListener('click', () => {
          const k = b.dataset.k;
          const i = Number(k.split(':u')[1]);
          const cur = S.vocab.get(id);
          if (!cur || !Array.isArray(cur.x) || !mine()) return;
          const x = cur.x.slice();
          x.splice(i, 1);
          S.updateWord(id, { x });
          draw();
        })
      );
      const go = U.$('.go-train', body);
      if (go)
        go.addEventListener('click', () => {
          if (!mine()) return;
          const opts = { mode: 'auto', ids: [id], size: 5 };
          const items = A.EX.plan(opts);
          if (!items.length) return U.toast('Для этого слова пока нет подходящих заданий');
          m.close();
          UI.startSession(opts, items);
        });
      const add = U.$('.add', body);
      if (add)
        add.addEventListener('click', () => {
          if (!mine()) return;
          S.addWord(A.D.info(id));
          U.toast(`«${inf.w}» в твоих словах`);
          draw();
        });
      const rm = U.$('.rm', body);
      if (rm)
        rm.addEventListener('click', async () => {
          if (!(await U.confirm(`Убрать «${inf.w}» из твоих слов? Статистика по нему тоже удалится.`, 'Убрать', true)) || !mine()) return;
          S.removeWord(id);
          m.close();
          U.toast(`«${inf.w}» убрано`);
        });
      const gen = U.$('.gen', body);
      if (gen)
        gen.addEventListener('click', async () => {
          if (busy || !mine()) return;
          const ctl = (busy = new AbortController());
          draw();
          try {
            const got = A.AI.cleanSentences(await A.AI.sentences(inf, ctl.signal));
            if (!mine()) return;
            const n = UI.addSentences(id, got);
            U.toast(n ? `Добавлено примеров: ${n}` : got.length ? 'Новых примеров нет — попробуй ещё раз' : 'Claude не прислал подходящих примеров — попробуй ещё раз');
          } catch (e) {
            const msg = A.AI.err(e);
            if (msg) U.toast(msg, 'bad');
          }
          if (busy !== ctl) return;
          busy = null;
          if (!body.isConnected) return;
          draw();
          if (!body.contains(document.activeElement)) {
            const g = U.$('.gen', body);
            if (g) g.focus();
          }
        });
    };
    draw();
  };
})();
