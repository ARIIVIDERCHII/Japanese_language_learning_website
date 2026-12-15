(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const JP = A.JP;
  const UI = A.UI;

  const ORDER = ['choice', 'type', 'scramble', 'listen', 'picture', 'translate', 'text', 'style', 'scene'];
  const FOCUS = [
    { k: '', ru: 'Все слова' },
    { k: 'due', ru: 'Пора повторить' },
    { k: 'errors', ru: 'Где ошибаюсь' },
    { k: 'passive', ru: 'Окаменевшие' },
    { k: 'cold', ru: 'Забываются' },
    { k: 'new', ru: 'Новые' },
  ];
  const KINDS = [
    ['line', 'переписка с другом'],
    ['story', 'история'],
    ['diary', 'дневник'],
    ['sns', 'пост в соцсетях'],
    ['email', 'рабочее письмо'],
  ];
  const st = { focus: '', tag: '', kind: 'line' };
  let aiBusy = null;
  let viewEl = null;

  const regsOn = () => {
    const r = (A.S.prefs.regs || []).filter((g) => JP.REGS.includes(g));
    return r.length ? r : JP.REGS.slice();
  };

  function counts() {
    const S = A.S;
    const L = A.SRS.lists(S.vocab, S.days, Date.now());
    return { due: L.due.length, errors: L.errors.length, passive: L.passive.length, cold: L.cold.length + L.cool.length, new: L.newW.length, '': L.all.length };
  }

  function availability(ty) {
    const S = A.S;
    const ids = Array.from(S.vocab.keys());
    const withS = ids.filter((id) => A.D.sentences(id).length).length;
    switch (ty) {
      case 'listen':
        return A.TTS.available() ? { n: withS } : { off: 'нужна озвучка: работает на странице в Claude или с японским голосом в системе' };
      case 'picture':
        return { n: ids.filter((id) => (A.D.info(id) || {}).e).length };
      case 'style':
        return { n: A.D.styles.length, all: true };
      case 'scene':
        return { n: A.D.scenes.length, all: true };
      case 'text':
        return { n: A.D.texts.length, all: true };
      case 'translate':
        return { n: withS, note: A.AI.ok ? 'проверяет Claude' : 'самопроверка по образцу' };
      default:
        return { n: withS };
    }
  }

  function render(el) {
    const S = A.S;
    const c = counts();
    const regs = regsOn();
    const size = S.prefs.size || 15;
    const tags = new Map();
    S.vocab.forEach((v) => ((A.D.info(v.id) || {}).tags || []).forEach((t) => A.D.TAGS[t] && tags.set(t, (tags.get(t) || 0) + 1)));
    const tagList = Array.from(tags.entries()).sort((a, b) => b[1] - a[1]);
    if (st.tag && !tags.has(st.tag)) st.tag = '';
    el.innerHTML = `
      <header class="page-h"><p class="kicker">練習 · renshū</p><h1>Тренировка</h1>
        <p class="lead">Упражнения строятся из твоих слов и живых фраз: тамэгути, обычная вежливая речь, рабочий кэйго и сленг.</p></header>
      <section class="hero-mix sheet">
        <div class="hm-text"><h2>${U.icon('spark')}Авто-микс</h2>
          <p>Сам подберу упражнение под каждое слово: что пора повторить, где были ошибки, что ты узнаёшь, но не используешь. Сложность растёт вместе со словом — от выбора к переводу.</p>
          <p class="muted">${c.due ? `Пора повторить: <b>${c.due}</b> · ` : ''}${c.errors ? `с ошибками: <b>${c.errors}</b> · ` : ''}новых: <b>${c.new}</b></p></div>
        <button type="button" class="btn pri big start-auto">${U.icon('play')}Начать: ${U.nf(size, ['задание', 'задания', 'заданий'])}</button>
      </section>
      <section class="sheet pad opts-panel" aria-label="Настройки раунда">
        <div class="opt-row"><span class="opt-l">Заданий</span><div class="seg" role="group" aria-label="Размер раунда">${[10, 15, 25, 40].map((n) => `<button type="button" data-size="${n}" aria-pressed="${n === size}">${n}</button>`).join('')}</div></div>
        <div class="opt-row"><span class="opt-l">Стиль речи</span><div class="chips">${JP.REGS.map((g) => `<button type="button" class="chip reg-t reg-${g}" data-reg="${g}" aria-pressed="${regs.includes(g)}">${U.esc(JP.REG[g].ru)} <small class="jp">${U.esc(JP.REG[g].jp)}</small></button>`).join('')}</div></div>
        <div class="opt-row"><span class="opt-l">Какие слова</span><div class="chips">${FOCUS.map((f) => `<button type="button" class="chip" data-focus="${f.k}" aria-pressed="${st.focus === f.k}"${f.k && !c[f.k] ? ' disabled' : ''}>${U.esc(f.ru)} <small>${c[f.k] || 0}</small></button>`).join('')}</div></div>
        ${tagList.length > 1 ? `<div class="opt-row"><label class="opt-l" for="tagsel">Тема</label><select id="tagsel" class="inp sel"><option value="">все темы</option>${tagList.map(([t, n]) => `<option value="${U.esc(t)}"${st.tag === t ? ' selected' : ''}>${U.esc(A.D.TAGS[t])} (${n})</option>`).join('')}</select></div>` : ''}
      </section>
      <section class="modes">
        <h2 class="sec-h">Режимы <small>нажми, чтобы начать раунд с настройками выше</small></h2>
        <div class="mode-grid">${ORDER.map((ty) => {
          const T = A.EX.TYPES[ty];
          const av = availability(ty);
          const off = av.off || (!av.all && !av.n);
          return `<button type="button" class="mode" data-mode="${ty}"${off ? ' disabled' : ''}>
            <span class="mode-ic">${U.icon(T.icon)}</span><span class="mode-t">${U.esc(T.ru)}</span><span class="mode-d">${U.esc(T.desc)}</span>
            <span class="mode-n">${av.off ? U.esc(av.off) : av.all ? `${av.n} в базе` : `${U.nf(av.n, U.WORDS)}`}${av.note ? ` · ${U.esc(av.note)}` : ''}</span></button>`;
        }).join('')}</div>
      </section>
      <section class="sheet pad ai-text">
        <div><h2>${U.icon('text')}Текст из моих слов</h2><p>Claude напишет короткую переписку или историю именно с твоими словами, а ты вставишь их в пропуски.</p></div>
        ${A.AI.ok ? `<div class="row"><select class="inp sel ai-kind" aria-label="Жанр">${KINDS.map(([k, ru]) => `<option value="${k}"${st.kind === k ? ' selected' : ''}>${ru}</option>`).join('')}</select><button type="button" class="btn ind gen-text"${aiBusy ? ' disabled' : ''}>${U.icon('spark')}${aiBusy ? 'Claude пишет…' : 'Сочинить'}</button>${aiBusy ? `<button type="button" class="btn ghost sm stop-gen">${U.icon('stop')}Стоп</button>` : ''}</div>` : '<p class="muted">Работает, когда страница открыта в Claude. А готовые тексты из базы — в режиме «Текст с пропусками» выше.</p>'}
      </section>
      <section class="links-row">
        <a class="sheet link-card" href="#dialogs">${U.icon('dialog')}<span><b>Диалоги</b><small>Сценки с выбором реплики и озвучкой</small></span>${U.icon('chevron')}</a>
        <a class="sheet link-card" href="#talk">${U.icon('chat')}<span><b>Разговор с Claude</b><small>Свободная переписка, фото, письмо</small></span>${U.icon('chevron')}</a>
      </section>`;

    U.$('.start-auto', el).addEventListener('click', () => start('auto'));
    U.$$('[data-size]', el).forEach((b) => b.addEventListener('click', () => {
      S.setPref('size', Number(b.dataset.size));
      render(el);
    }));
    U.$$('[data-reg]', el).forEach((b) => b.addEventListener('click', () => {
      const g = b.dataset.reg;
      let r = regsOn();
      r = r.includes(g) ? r.filter((x) => x !== g) : r.concat(g);
      if (!r.length) return U.toast('Нужен хотя бы один стиль речи');
      S.setPref('regs', r);
      render(el);
    }));
    U.$$('[data-focus]', el).forEach((b) => b.addEventListener('click', () => {
      st.focus = b.dataset.focus;
      render(el);
    }));
    const ts = U.$('#tagsel', el);
    if (ts) ts.addEventListener('change', () => (st.tag = ts.value));
    U.$$('[data-mode]', el).forEach((b) => b.addEventListener('click', () => start(b.dataset.mode)));
    const kind = U.$('.ai-kind', el);
    if (kind) kind.addEventListener('change', () => (st.kind = kind.value));
    const gen = U.$('.gen-text', el);
    if (gen) gen.addEventListener('click', genText);
    const stop = U.$('.stop-gen', el);
    if (stop)
      stop.addEventListener('click', () => {
        if (!aiBusy) return;
        aiBusy.abort();
        aiBusy = null;
        render(el);
      });
  }

  const redraw = () => {
    if (viewEl && viewEl.isConnected) render(viewEl);
  };

  function start(mode) {
    const o = { mode, size: A.S.prefs.size || 15, regs: regsOn() };
    if (st.focus) o.focus = st.focus;
    if (st.tag) o.tag = st.tag;
    if (mode === 'text') o.size = 3;
    UI.startSession(o);
  }

  async function genText() {
    if (aiBusy) return;
    const S = A.S;
    const L = A.SRS.lists(S.vocab, S.days, Date.now());
    const pool = U.uniq(L.errors.concat(L.passive, L.due, L.cold, U.shuffle(L.all)).map((v) => v.id));
    const words = pool.slice(0, 6).map((id) => A.D.info(id)).filter(Boolean);
    if (words.length < 2) return U.toast('Добавь хотя бы два слова');
    const kind = st.kind;
    const regs = regsOn();
    const reg = kind === 'email' ? (regs.includes('keigo') ? 'keigo' : 'teinei') : U.pick(regs.filter((g) => g !== 'keigo').concat(regs.length === 1 ? regs : []));
    const ctl = (aiBusy = new AbortController());
    redraw();
    try {
      const r = await A.AI.text({ words, reg: reg || 'tame', kind }, ctl.signal);
      const lines = (Array.isArray(r && r.lines) ? r.lines : []).filter((l) => l && typeof l.j === 'string').map((l) => ({ s: String(l.s || ''), j: l.j, ru: String(l.ru || '') }));
      const plains = lines.map((l) => JP.plain(l.j));
      const placeable = (t) =>
        lines.some((l, i) => {
          for (let at = plains[i].indexOf(t); at >= 0; at = plains[i].indexOf(t, at + 1)) if (JP.alignedAt(l.j, at, at + t.length)) return true;
          return false;
        });
      const keys = (Array.isArray(r && r.keys) ? r.keys : []).filter((k) => k && typeof k.t === 'string' && k.t && typeof k.w === 'string' && k.w && placeable(k.t));
      if (lines.length < 2 || keys.length < 2) throw { code: 'invalid_json' };
      const tx = { id: 'txt-ai', title: String(r.title || 'Текст из твоих слов'), kind, g: reg || 'tame', e: '', lines, keys };
      if (aiBusy !== ctl || ctl.signal.aborted) return;
      aiBusy = null;
      if (viewEl && viewEl.isConnected && location.hash === '#practice') UI.startSession({ mode: 'text', size: 3 }, [{ ty: 'text', tx }]);
    } catch (e) {
      if (aiBusy !== ctl) return;
      aiBusy = null;
      const msg = A.AI.err(e);
      if (msg) U.toast(msg, 'bad');
      redraw();
    }
  }

  A.bus.on('profile', () => {
    if (aiBusy) aiBusy.abort();
    aiBusy = null;
  });

  A.V.practice = {
    nav: 'practice',
    render(el, ctx) {
      viewEl = el;
      render(el);
      ctx.on('caps', () => render(el));
    },
    leave() {
      if (location.hash === '#practice') return;
      if (aiBusy) aiBusy.abort();
      aiBusy = null;
      viewEl = null;
    },
  };
})();
