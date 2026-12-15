(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const JP = A.JP;
  const UI = A.UI;

  let ex = null;
  let root = null;

  const commit = () => {
    const ses = A.session;
    if (!ses || !ses.pending) return;
    const p = ses.pending;
    ses.pending = null;
    if (ses.i >= ses.items.length) return;
    p.results.forEach((r) => A.S.record(r));
    ses.done.push({ item: ses.items[ses.i], results: p.results, g: p.g });
    ses.i++;
  };

  const flush = () => {
    const ses = A.session;
    if (!ses || !ses.pending) return;
    commit();
    if (root) U.$$('.override', root).forEach((b) => b.remove());
    if (A.S.flush) Promise.resolve(A.S.flush()).catch((e) => console.warn('flush', e));
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
  window.addEventListener('pagehide', flush);

  const drop = () => {
    if (ex && ex.abort) ex.abort();
    A.MIC.stop();
  };

  const tally = (ses) => {
    const t = [0, 0, 0];
    ses.done.forEach((d) => t[d.g]++);
    if (ses.pending) t[ses.pending.g]++;
    return t;
  };

  function drawTop() {
    const ses = A.session;
    const n = ses.items.length;
    const i = Math.min(ses.i, n);
    const t = tally(ses);
    const top = U.$('.train-top', root);
    if (!top) return;
    U.$('.prog i', top).style.width = `${Math.round(((i + (ses.pending ? 1 : 0)) / n) * 100)}%`;
    U.$('.prog', top).setAttribute('aria-valuenow', String(i));
    U.$('.prog-n', top).textContent = `${Math.min(i + 1, n)} / ${n}`;
    U.$('.tally', top).innerHTML = `<span class="g2">◯ ${t[2]}</span><span class="g1">△ ${t[1]}</span><span class="g0">✕ ${t[0]}</span>`;
  }

  function show() {
    const ses = A.session;
    if (ses.i >= ses.items.length) return summary();
    const host = U.$('.ex-host', root);
    const item = ses.items[ses.i];
    ex = {
      last: ses.i === ses.items.length - 1,
      result(results, g) {
        ses.pending = { results, g };
        drawTop();
      },
      next() {
        drop();
        commit();
        A.TTS.stop();
        show();
        window.scrollTo({ top: 0 });
      },
      keys: null,
      abort: null,
    };
    try {
      A.EX.render(item, host, ex);
    } catch (e) {
      console.error('exercise failed', item, e);
      ses.items.splice(ses.i, 1);
      return show();
    }
    drawTop();
  }

  function summary() {
    const ses = A.session;
    ex = null;
    const t = tally(ses);
    const n = ses.done.length;
    const score = n ? (t[2] + t[1] * 0.5) / n : 0;
    const mins = Math.max(1, Math.round((Date.now() - ses.started) / 60000));
    const words = U.uniq(ses.done.flatMap((d) => d.results.map((r) => r.id)).filter(Boolean));
    const mistakes = ses.done.filter((d) => d.g < 2);
    const missIds = U.uniq(mistakes.flatMap((d) => d.results.filter((r) => r.g < 2).map((r) => r.id)).filter((id) => id && A.S.vocab.has(id)));
    const verdict = score >= 0.9 ? 'Великолепно! はなまる' : score >= 0.75 ? 'Хороший раунд' : score >= 0.5 ? 'Неплохо — ошибки ниже стоит повторить' : 'Трудный раунд — так и закрепляется память';
    const row = (d) => {
      const r = d.results.find((x) => x.g < 2) || d.results[0] || {};
      const info = r.id ? A.D.info(r.id) : null;
      return `<li class="g${d.g}"><span class="gl">${UI.glyph(d.g)}</span><div><p class="mi-h"><b class="jp">${U.esc((info && info.w) || r.w || '')}</b> <span class="muted">${U.esc(UI.typeName(d.item.ty))}</span></p>
        ${r.q ? `<p class="jp mi-q">${U.esc(r.q)}</p>` : ''}
        ${r.c ? `<p class="mi-a">${r.a ? `<s class="jp">${U.esc(r.a)}</s> → ` : ''}<b class="jp">${U.esc(r.c)}</b></p>` : ''}</div>
        ${r.id && A.S.vocab.has(r.id) ? `<button type="button" class="btn ghost sm" data-open-word="${U.esc(r.id)}" aria-label="Карточка слова">${U.icon('chevron')}</button>` : ''}</li>`;
    };
    root.innerHTML = `<section class="summary sheet">
      <div class="sum-top">
        <div class="sum-score">${score >= 0.9 ? `<span class="hm">${U.hanamaru(120)}</span>` : ''}<b>${Math.round(score * 100)}<small>%</small></b></div>
        <div><h1>${U.esc(verdict)}</h1>
          <p class="sum-t"><span class="g2">◯ ${t[2]}</span><span class="g1">△ ${t[1]}</span><span class="g0">✕ ${t[0]}</span></p>
          <p class="muted">${U.nf(n, ['задание', 'задания', 'заданий'])} · ${U.nf(words.length, U.WORDS)} · ${U.nf(mins, ['минута', 'минуты', 'минут'])}${A.S.demo ? ' · в примере результаты не сохраняются' : ''}</p></div>
      </div>
      <div class="row">
        <button type="button" class="btn pri again">${U.icon('refresh')}Ещё раунд</button>
        ${missIds.length ? `<button type="button" class="btn ind redo">${U.icon('target')}Повторить ошибки (${missIds.length})</button>` : ''}
        <a class="btn ghost" href="#today">${U.icon('home')}На главную</a>
        <a class="btn ghost" href="#stats">${U.icon('stats')}Статистика</a>
      </div>
      ${mistakes.length ? `<h2>Над чем поработать</h2><ul class="mistakes">${mistakes.map(row).join('')}</ul>` : '<p class="clean">Ни одной ошибки в этом раунде.</p>'}
    </section>`;
    U.$('.again', root).addEventListener('click', () => UI.startSession(ses.opts));
    const redo = U.$('.redo', root);
    if (redo) redo.addEventListener('click', () => UI.startSession({ mode: 'auto', ids: missIds, size: Math.min(20, missIds.length * 2) }));
    U.$('.again', root).focus({ preventScroll: true });
  }

  A.bus.on('profile', () => {
    drop();
    ex = null;
  });

  A.V.train = {
    nav: 'practice',
    render(el) {
      root = el;
      const ses = A.session;
      if (!ses || !ses.items || !ses.items.length) {
        el.innerHTML = `<section class="sheet pad">${UI.empty('Раунд не начат', 'Выбери режим на странице тренировки или начни авто-микс.', `<a class="btn ghost" href="#practice">К режимам</a><button type="button" class="btn pri quick">${U.icon('play')}Авто-микс</button>`)}</section>`;
        U.$('.quick', el).addEventListener('click', () => UI.startSession({ mode: 'auto' }));
        return;
      }
      el.innerHTML = `<div class="train">
        <div class="train-top">
          <a class="btn ghost sm quit" href="#practice" aria-label="Выйти из раунда">${U.icon('x')}<span>Выйти</span></a>
          <div class="prog" role="progressbar" aria-label="Прогресс раунда" aria-valuemin="0" aria-valuemax="${ses.items.length}" aria-valuenow="0"><i></i></div>
          <span class="prog-n"></span><span class="tally"></span>
        </div>
        <div class="ex-host"></div>
      </div>`;
      if (ses.pending) commit();
      show();
    },
    leave() {
      drop();
      if (A.session && A.session.pending) commit();
      A.TTS.stop();
      ex = null;
      root = null;
    },
    onKey(e) {
      if (!ex || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.keyCode === 229) return;
      const t = e.target;
      const inField = t && t.closest && t.closest('input, textarea, select, button, a, summary, [contenteditable], [tabindex]:not([tabindex="-1"])');
      if (e.key === 'Enter' && !inField) {
        const nx = U.$('.sheet-fb:not([hidden]) .next', root);
        if (nx) {
          e.preventDefault();
          nx.click();
          return;
        }
      }
      if (!inField || (t.tagName === 'BUTTON' && /^[1-9]$/.test(e.key))) {
        if (ex.keys && ex.keys(e)) e.preventDefault();
      }
    },
  };
})();
