(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const JP = A.JP;
  const UI = A.UI;

  const st = { reg: '', open: null, showRu: false, voice: true };
  let el = null;
  let play = null;
  let queue = Promise.resolve();
  let gen = 0;

  const mine = () => new Set(Array.from(A.S.vocab.values()).map((v) => v.w));
  const stem = (w) => {
    const a = Array.from(String(w).replace(/^〜/, ''));
    return a.length >= 3 ? a.slice(0, -1).join('') : a.join('');
  };
  const wordIn = (d, plain) => {
    for (const w of d.words || []) {
      const id = U.wid(w);
      if (!A.S.vocab.has(id)) continue;
      if (plain.includes(w.replace(/^〜/, '')) || plain.includes(stem(w))) return { id, w };
    }
    return null;
  };

  const say = (plain, voice) => {
    if (!st.voice || !A.TTS.available()) return;
    const g = gen;
    queue = queue.then(() => (g === gen && st.voice ? A.TTS.speak(plain, { voice }) : null)).catch(() => {});
  };
  const hush = (stop) => {
    gen++;
    queue = Promise.resolve();
    if (stop !== false) A.TTS.stop();
  };

  const inReg = (d, g) => d.g === g || (g === 'tame' && d.g === 'slang');
  const bestOf = (best, id) => {
    const b = best[id];
    return typeof b === 'number' && Number.isFinite(b) ? U.clamp(Math.round(b), 0, 100) : null;
  };

  function list(root) {
    const S = A.S;
    const my = mine();
    const best = S.prefs.dlg && typeof S.prefs.dlg === 'object' ? S.prefs.dlg : {};
    let ds = A.D.dialogs.slice();
    if (st.reg) ds = ds.filter((d) => inReg(d, st.reg));
    const score = (d) => (d.words || []).filter((w) => my.has(w)).length;
    ds.sort((a, b) => score(b) - score(a) || (bestOf(best, a.id) || 0) - (bestOf(best, b.id) || 0));
    const regs = JP.REGS.map((g) => ({ g, n: A.D.dialogs.filter((d) => inReg(d, g)).length })).filter((x) => x.n || st.reg === x.g);
    root.innerHTML = `
      <header class="page-h"><p class="kicker">会話 · kaiwa</p><h1>Диалоги</h1>
        <p class="lead">Живые сценки: друзья, коллеги, начальник, клиенты. В свой ход выбирай реплику, которую сказал бы японец, — с объяснением, почему другие звучат странно.</p></header>
      <div class="chips dl-f" role="group" aria-label="Стиль речи">
        <button type="button" class="chip" data-reg="" aria-pressed="${!st.reg}">Все <small>${A.D.dialogs.length}</small></button>
        ${regs.map(({ g, n }) => `<button type="button" class="chip reg-t reg-${g}" data-reg="${g}" aria-pressed="${st.reg === g}">${U.esc(JP.REG[g].ru)} <small>${n}</small></button>`).join('')}
      </div>
      ${
        ds.length
          ? `<div class="dl-grid">${ds
              .map((d) => {
                const n = score(d);
                const b = bestOf(best, d.id);
                const turns = (d.lines || []).filter((l) => l.s === 'you').length;
                const cast = Object.values(d.cast || {});
                return `<button type="button" class="sheet dl-card" data-id="${U.esc(d.id)}">
                <span class="dl-e" aria-hidden="true">${U.emoji(d.e)}</span>
                <span class="dl-t">${U.esc(d.title)}</span>
                <span class="dl-s">${U.esc(d.setting || '')}</span>
                <span class="dl-m">${JP.regBadge(d.g)}<span>${cast.map((c) => U.esc(c.name)).join(', ')} · ${U.nf(turns, ['ход', 'хода', 'ходов'])}</span></span>
                <span class="dl-ft">${n ? `<span class="tag hot">твоих слов: ${n}</span>` : ''}${b != null ? `<span class="tag">лучший: ${b}%</span>` : ''}</span>
              </button>`;
              })
              .join('')}</div>`
          : `<div class="sheet pad">${UI.empty('Диалогов нет', A.D.errors && A.D.errors.includes('dialogs') ? 'Не удалось загрузить диалоги — обнови страницу.' : 'Под этот фильтр ничего не нашлось.')}</div>`
      }`;
    U.$$('[data-reg]', root).forEach((b) => b.addEventListener('click', () => {
      st.reg = b.dataset.reg;
      list(root);
      const on = U.$(`[data-reg="${st.reg}"]`, root);
      if (on) on.focus();
    }));
    U.$$('.dl-card', root).forEach((b) => b.addEventListener('click', () => {
      st.open = b.dataset.id;
      window.scrollTo({ top: 0 });
      player(root);
    }));
  }

  let relisting = false;
  function relist() {
    if (relisting) return;
    relisting = true;
    Promise.resolve().then(() => {
      relisting = false;
      if (st.open || !el || !el.isConnected) return;
      const a = document.activeElement;
      const inside = !!a && a !== el && el.contains(a);
      const id = inside ? a.getAttribute('data-id') : null;
      const reg = inside ? a.getAttribute('data-reg') : null;
      list(el);
      const t = U.$$('[data-id], [data-reg]', el).find((b) => (id != null && b.getAttribute('data-id') === id) || (reg != null && b.getAttribute('data-reg') === reg));
      if (t) t.focus({ preventScroll: true });
    });
  }

  function player(root) {
    const d = A.D.dialogs.find((x) => x.id === st.open);
    if (!d) {
      st.open = null;
      return list(root);
    }
    hush();
    play = { d, i: 0, got: 0, max: 0, turns: [] };
    const cast = d.cast || {};
    const castHtml = Object.entries(cast)
      .map(([k, c]) => `<span class="cast"><span class="av" aria-hidden="true">${U.esc(Array.from(c.kana || c.name || k)[0] || k)}</span><span><b>${U.esc(c.name)}</b><small>${U.esc(c.role || '')}</small></span></span>`)
      .join('');
    root.innerHTML = `<div class="dlg">
      <div class="dlg-top">
        <button type="button" class="btn ghost sm back">${U.icon('chevron-l')}Все диалоги</button>
        <div class="dlg-tg">
          <label class="switch"><input type="checkbox" class="sw-ru"${st.showRu ? ' checked' : ''}><span>Перевод</span></label>
          ${A.TTS.available() ? `<label class="switch"><input type="checkbox" class="sw-voice"${st.voice ? ' checked' : ''}><span>Озвучка</span></label>` : ''}
        </div>
      </div>
      <header class="sheet dlg-h"><span class="dl-e" aria-hidden="true">${U.emoji(d.e)}</span><div><h1>${U.esc(d.title)}</h1><p>${U.esc(d.setting || '')}</p><p>${JP.regBadge(d.g)}</p></div><div class="casts">${castHtml}</div></header>
      <div class="dlg-lines${st.showRu ? ' show-ru' : ''}" aria-live="polite"></div>
      <div class="dlg-turn"></div>
    </div>`;
    U.$('.back', root).addEventListener('click', () => {
      hush();
      st.open = null;
      play = null;
      list(root);
      window.scrollTo({ top: 0 });
    });
    U.$('.sw-ru', root).addEventListener('change', (e) => {
      st.showRu = e.target.checked;
      U.$('.dlg-lines', root).classList.toggle('show-ru', st.showRu);
    });
    const sv = U.$('.sw-voice', root);
    if (sv) sv.addEventListener('change', (e) => {
      st.voice = e.target.checked;
      if (!st.voice) hush();
    });
    step(root);
  }

  function bubble(root, html, cls) {
    const box = U.$('.dlg-lines', root);
    const b = U.el(`<div class="bub ${cls}">${html}</div>`);
    box.appendChild(b);
    b.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return b;
  }

  function npcLine(root, l) {
    const d = play.d;
    const c = (d.cast || {})[l.s] || { name: l.s };
    const plain = JP.plain(l.j);
    bubble(
      root,
      `<span class="who">${U.esc(c.name)}</span><p class="jp">${JP.html(l.j)}</p><p class="tr">${U.esc(l.ru || '')}</p>
       <div class="bub-a">${A.TTS.button(plain, c.voice, 'Прослушать')}<button type="button" class="btn ghost sm show-tr">перевод</button></div>`,
      'npc'
    );
    say(plain, c.voice);
  }

  function step(root) {
    const d = play.d;
    const lines = d.lines || [];
    const turn = U.$('.dlg-turn', root);
    turn.innerHTML = '';
    while (play.i < lines.length && lines[play.i].s !== 'you') {
      npcLine(root, lines[play.i]);
      play.i++;
    }
    if (play.i >= lines.length) return finish(root);
    const l = lines[play.i];
    const opts = U.shuffle((l.opts || []).map((o, k) => Object.assign({ k }, o)));
    turn.innerHTML = `<div class="sheet your-turn"><p class="q-label" tabindex="-1">Твоя реплика: <b>${U.esc(l.ask || 'что ответишь?')}</b></p>
      <div class="opts one">${opts.map((o, n) => `<button type="button" class="opt" data-k="${o.k}"><kbd>${n + 1}</kbd><span class="jp oj">${JP.html(o.j)}</span></button>`).join('')}</div><div class="turn-fb"></div></div>`;
    turn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const buttons = U.$$('.opt', turn);
    let answered = false;
    const choose = (b) => {
      if (answered) return;
      answered = true;
      const o = l.opts[Number(b.dataset.k)];
      const best = l.opts.find((x) => x.ok === 2) || l.opts[0];
      buttons.forEach((x) => {
        x.disabled = true;
        if (l.opts[Number(x.dataset.k)].ok === 2) x.classList.add('right');
      });
      if (o.ok !== 2) b.classList.add(o.ok === 1 ? 'meh' : 'wrong');
      play.got += o.ok;
      play.max += 2;
      const bestPlain = JP.plain(best.j);
      const link = wordIn(d, bestPlain);
      play.turns.push({ ask: l.ask, g: o.ok });
      A.S.record({ id: link ? link.id : '', w: link ? link.w : '', ty: 'dialog', rg: d.g, g: o.ok, q: l.ask, a: JP.plain(o.j), c: bestPlain });
      const others = l.opts.filter((x) => x !== best).map((x) => `<li><span class="jp">${JP.html(x.j)}</span><span class="why">${x.ok === 1 ? '△' : '✕'} ${U.esc(x.why || '')}</span></li>`).join('');
      U.$('.turn-fb', turn).innerHTML = `<div class="fb g${o.ok}">${A.EX.stamp(o.ok)}<div class="fb-main"><p class="fb-t">${o.ok === 2 ? 'Именно так и скажут' : o.ok === 1 ? 'Сойдёт, но есть лучше' : 'Так не скажут'}</p>
        ${o.ok < 2 && o.why ? `<p class="why">${U.esc(o.why)}</p>` : best.why ? `<p class="why">${U.esc(best.why)}</p>` : ''}
        <details><summary>Почему не другие варианты</summary><ul class="whys">${others}</ul></details></div></div>
        <div class="next-row"><button type="button" class="btn pri next">Дальше ${U.icon('arrow')}</button><span class="kbd-hint">Enter</span></div>`;
      U.$('.next', turn).addEventListener('click', () => {
        bubble(root, `<span class="who">Ты</span><p class="jp">${JP.html(best.j)}</p><p class="tr">${U.esc(l.ru || '')}</p><div class="bub-a">${A.TTS.button(bestPlain, null, 'Прослушать')}<button type="button" class="btn ghost sm show-tr">перевод</button><span class="gl g${o.ok}">${UI.glyph(o.ok)}</span></div>`, 'me');
        say(bestPlain, A.S.prefs.voice);
        play.i++;
        step(root);
      });
      U.$('.next', turn).focus({ preventScroll: true });
    };
    buttons.forEach((b) => b.addEventListener('click', () => choose(b)));
    play.keys = (e) => {
      const n = Number(e.key);
      if (!answered && n >= 1 && n <= buttons.length) {
        choose(buttons[n - 1]);
        return true;
      }
      return false;
    };
    U.$('.q-label', turn).focus({ preventScroll: true });
  }

  function finish(root) {
    const d = play.d;
    const pct = play.max ? Math.round((play.got / play.max) * 100) : 100;
    A.S.setDialogBest(d.id, pct);
    play.keys = null;
    const my = mine();
    const words = (d.words || []).map((w) => {
      const id = U.wid(w);
      const info = A.D.info(id);
      const cls = `wchip${my.has(w) ? ' mine' : ''}`;
      const inner = `<span class="jp">${U.esc(w)}</span>${info && info.m ? `<small>${U.esc(info.m)}</small>` : ''}`;
      return info ? `<button type="button" class="${cls}" data-open-word="${U.esc(id)}">${inner}</button>` : `<span class="${cls}">${inner}</span>`;
    });
    const others = A.D.dialogs.filter((x) => x.id !== d.id && (x.g === d.g || !st.reg));
    const next = U.pick(others.length ? others : A.D.dialogs.filter((x) => x.id !== d.id));
    U.$('.dlg-turn', root).innerHTML = `<section class="sheet dlg-end">
      <div class="sum-top"><div class="sum-score">${pct >= 90 ? `<span class="hm">${U.hanamaru(96)}</span>` : ''}<b>${pct}<small>%</small></b></div>
      <div><h2 tabindex="-1">${pct >= 90 ? 'Звучишь как местный' : pct >= 60 ? 'Хороший разговор' : 'Стоит пройти ещё раз'}</h2><p class="sum-t">${play.turns.map((t) => `<span class="g${t.g}">${UI.glyph(t.g)}</span>`).join(' ')}</p></div></div>
      ${words.length ? `<h3 class="mini-h">Слова из диалога</h3><div class="sug-w">${words.join('')}</div>` : ''}
      <div class="row"><button type="button" class="btn ghost again">${U.icon('refresh')}Пройти ещё раз</button>${next ? `<button type="button" class="btn pri nextd">Следующий диалог ${U.icon('arrow')}</button>` : ''}
      ${A.AI.ok ? `<a class="btn ghost" href="#talk">${U.icon('chat')}Поговорить свободно</a>` : ''}</div>
    </section>`;
    U.$('.again', root).addEventListener('click', () => player(root));
    const nx = U.$('.nextd', root);
    if (nx) nx.addEventListener('click', () => {
      st.open = next.id;
      player(root);
      window.scrollTo({ top: 0 });
    });
    const end = U.$('.dlg-end', root);
    end.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    U.$('h2', end).focus({ preventScroll: true });
  }

  A.bus.on('profile', () => {
    hush();
    play = null;
    st.open = null;
  });

  A.V.dialogs = {
    nav: 'dialogs',
    render(root, ctx) {
      el = root;
      root.addEventListener('click', (e) => {
        if (e.target.closest('[data-say]')) hush(false);
        const b = e.target.closest('.show-tr');
        if (b) b.closest('.bub').classList.toggle('ru-on');
      });
      if (st.open) player(root);
      else list(root);
      ctx.on('demo', relist);
      ctx.on('vocab', (e) => {
        if (e && e.reload) relist();
      });
    },
    leave() {
      hush();
      play = null;
      st.open = null;
      el = null;
    },
    onKey(e) {
      if (!play || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.keyCode === 229) return;
      const t = e.target;
      const inField = t && t.closest && t.closest('input, textarea, select, a, [contenteditable]');
      if (inField) return;
      if (e.key === 'Enter' && !(t.closest && t.closest('button'))) {
        const nx = U.$('.dlg-turn .next', el);
        if (nx) {
          e.preventDefault();
          nx.click();
        }
        return;
      }
      if (play.keys && play.keys(e)) e.preventDefault();
    },
  };
})();
