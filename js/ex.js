(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const JP = A.JP;
  const EX = (A.EX = {});

  EX.TYPES = {
    choice: { ru: 'Вставь слово', icon: 'choice', desc: 'Фраза с пропуском: выбери, какое из твоих слов там стоит.' },
    type: { ru: 'Впиши слово', icon: 'keyboard', desc: 'Сам напиши пропущенное слово в нужной форме.' },
    scramble: { ru: 'Собери фразу', icon: 'shuffle', desc: 'Расставь куски живой фразы в естественном порядке.' },
    listen: { ru: 'На слух', icon: 'speaker', desc: 'Послушай фразу и впиши слово, которое услышал.' },
    picture: { ru: 'Картинки', icon: 'photo', desc: 'Узнай или напиши слово по картинке.' },
    style: { ru: 'Стиль речи', icon: 'layers', desc: 'Одна мысль другу, коллеге и клиенту: выбери уместный вариант.' },
    scene: { ru: 'Что сказать?', icon: 'scene', desc: 'Ситуация в картинке: выбери реплику, которую сказал бы японец.' },
    text: { ru: 'Текст с пропусками', icon: 'text', desc: 'Переписка, письмо или история: вставь свои слова.' },
    translate: { ru: 'Перевод', icon: 'pen', desc: 'Переведи фразу с русского, используя слово. Проверяет Claude.' },
  };
  const TITLES = { 2: 'Верно!', 1: 'Почти', 0: 'Не совсем' };
  const TARGET = { tame: 'другу (тамэгути)', teinei: 'вежливо (です・ます)', keigo: 'начальнику или клиенту (кэйго)' };

  const TBL = {
    0: ['choice', 'choice', 'picture', 'scramble', 'listen'],
    1: ['choice', 'type', 'picture', 'scramble', 'listen', 'style'],
    2: ['type', 'scramble', 'listen', 'choice', 'style', 'translate', 'scene'],
    3: ['type', 'translate', 'scramble', 'listen', 'style'],
    4: ['translate', 'type', 'listen', 'scramble'],
  };
  const regsOf = (o) => {
    const r = (o && o.regs && o.regs.length ? o.regs : A.S.prefs.regs) || [];
    return r.length ? r : JP.REGS;
  };
  const styleTarget = (regs) => {
    const opts = regs.map((g) => (g === 'slang' ? 'tame' : g)).filter((g) => TARGET[g]);
    const list = opts.length ? U.uniq(opts) : ['keigo', 'teinei', 'tame'];
    const weak = weakestReg();
    if (weak && list.includes(weak) && Math.random() < 0.5) return weak;
    return U.pick(list);
  };
  const weakestReg = () => {
    const tot = Object.create(null);
    A.S.days.forEach((d) => Object.keys(d.rg || {}).forEach((g) => {
      tot[g] = tot[g] || [0, 0];
      tot[g][0] += d.rg[g][0];
      tot[g][1] += d.rg[g][1];
    }));
    let worst = null;
    Object.keys(tot).forEach((g) => {
      if (tot[g][1] < 5) return;
      const a = tot[g][0] / tot[g][1];
      if (!worst || a < worst.a) worst = { g, a };
    });
    return worst && (worst.g === 'slang' ? 'tame' : worst.g);
  };

  const NEAR = { slang: 'tame', tame: 'slang', keigo: 'teinei', teinei: 'keigo' };
  const once = (x) => {
    const p = JP.plain(x.j);
    return p.indexOf(x.t) === p.lastIndexOf(x.t);
  };

  EX.pickSentence = (id, regs, filter, opt) => {
    opt = opt || {};
    const all = A.D.sentences(id).filter((s) => JP.targetReading(s.j, s.t) != null);
    if (!all.length) return null;
    const v = A.S.vocab.get(id);
    const seen = new Set((v && v.st && v.st.ls) || []);
    const used = new Set(opt.used || []);
    let list = regs ? all.filter((s) => regs.includes(s.g)) : all;
    if (regs && !list.length && !opt.strict) {
      const near = regs.map((g) => NEAR[g]);
      list = all.filter((s) => near.includes(s.g));
      if (!list.length) list = all;
    }
    if (filter) list = list.filter(filter);
    if (!list.length) return null;
    const weak = v && A.SRS.weakReg(v);
    return list
      .map((s) => ({ s, sc: (used.has(s.k) ? 4 : 0) + (seen.has(s.k) ? 2 : 0) - (weak && s.g === weak.k ? 0.8 : 0) + Math.random() }))
      .sort((a, b) => a.sc - b.sc)[0].s;
  };

  const feasible = (ty, id, regs, opt) => {
    const info = A.D.info(id);
    if (!info) return null;
    let s;
    switch (ty) {
      case 'choice':
      case 'type':
        s = EX.pickSentence(id, regs, once, opt);
        return s && { ty, id, s };
      case 'translate':
        s = EX.pickSentence(id, regs, null, opt);
        return s && { ty, id, s };
      case 'listen':
        if (!A.TTS.available()) return null;
        s = EX.pickSentence(id, regs, (x) => once(x) && JP.plain(x.j).length <= 40, opt);
        return s && { ty, id, s };
      case 'scramble':
        s = EX.pickSentence(
          id,
          regs,
          (x) => {
            const n = JP.parse(x.j).chunks.length;
            return n >= 3 && n <= 8;
          },
          opt
        );
        return s && { ty, id, s };
      case 'picture':
        return info.e ? { ty, id, ex: EX.pickSentence(id, opt && opt.strict ? regs : null, null, opt) } : null;
      case 'style': {
        const l = A.D.link.styles.get(info.w) || [];
        return l.length ? { ty, id, st: U.pick(l), target: styleTarget(regs) } : null;
      }
      case 'scene': {
        const l = (A.D.link.scenes.get(info.w) || []).filter((x) => regs.includes(x.g));
        return l.length ? { ty, id, sc: U.pick(l) } : null;
      }
      default:
        return null;
    }
  };

  const newStartedToday = () => {
    const t = U.today();
    let n = 0;
    A.S.vocab.forEach((v) => {
      if (v.st && v.st.h && v.st.h.length && U.dayKey(v.st.h[0][0]) === t && v.st.n <= v.st.h.length) n++;
    });
    return n;
  };

  const order = (items) => {
    const pool = U.shuffle(items);
    const out = [];
    while (pool.length) {
      const prev = out[out.length - 1];
      const prev2 = out[out.length - 2];
      let k = pool.findIndex((it) => (!prev || it.id == null || it.id !== prev.id) && !(prev && prev2 && prev.ty === it.ty && prev2.ty === it.ty));
      if (k < 0) k = 0;
      out.push(pool.splice(k, 1)[0]);
    }
    return out;
  };

  EX.plan = (o) => {
    o = o || {};
    const S = A.S;
    const SRS = A.SRS;
    const now = Date.now();
    const size = o.size || S.prefs.size || 15;
    const regs = regsOf(o);
    const strict = !!(o.regs && o.regs.length) && JP.REGS.some((g) => !regs.includes(g));
    const mode = o.mode || 'auto';
    if (mode === 'style') return planStyles(size, regs);
    if (mode === 'scene') return planScenes(size, regs);
    if (mode === 'text') return planTexts(o.size || 3, regs);
    const inject = mode === 'auto' && !o.ids && !o.focus;
    const reserve = inject ? Math.floor(size / 7) : 0;
    const cap = size - reserve;
    let ids = o.ids ? o.ids.filter((id) => S.vocab.has(id)) : Array.from(S.vocab.keys());
    const L = SRS.lists(S.vocab, S.days, now);
    if (o.focus === 'errors') ids = ids.filter((id) => L.recentErr.has(id) || SRS.errRate(S.vocab.get(id)) >= 0.34);
    else if (o.focus === 'passive') ids = ids.filter((id) => SRS.passive(S.vocab.get(id)));
    else if (o.focus === 'cold') ids = ids.filter((id) => ['cold', 'cool'].includes(L.fresh.get(id)));
    else if (o.focus === 'new') ids = ids.filter((id) => SRS.isNew(S.vocab.get(id)));
    else if (o.focus === 'due') ids = ids.filter((id) => SRS.isDue(S.vocab.get(id), now));
    if (o.tag) ids = ids.filter((id) => ((A.D.info(id) || {}).tags || []).includes(o.tag));
    if (!ids.length) return Object.assign([], { reason: 'no-words' });
    let newLeft = o.ids || o.focus === 'new' ? 999 : Math.max(2, (S.prefs.newPerDay || 8) - newStartedToday());
    const ranked = ids
      .map((id) => {
        const v = S.vocab.get(id);
        const isNew = SRS.isNew(v);
        const R = SRS.R(v, now);
        let pr = Math.random() * 0.8;
        if (SRS.isDue(v, now)) pr += 3 + Math.min(3, (now - v.st.srs.due) / U.DAY);
        if (isNew) pr += 1.6;
        pr += SRS.errRate(v) * 2 + (L.recentErr.get(id) || 0) * 0.5;
        if (R != null) pr += (1 - R) * 2.5;
        if (mode === 'auto' && SRS.passive(v)) pr += 0.8;
        return { id, isNew, pr, lvl: SRS.level(v, now) };
      })
      .sort((a, b) => b.pr - a.pr);
    const chosen = [];
    for (const r of ranked) {
      if (chosen.length >= cap) break;
      if (r.isNew && newLeft <= 0 && ranked.length > cap) continue;
      if (r.isNew) newLeft--;
      chosen.push(r);
    }
    const items = [];
    const usedS = new Map();
    for (let round = 0; round < 3 && items.length < cap; round++) {
      for (const r of chosen) {
        if (items.length >= cap) break;
        const used = items.filter((it) => it.id === r.id).map((it) => it.ty);
        if (round > 0 && used.length > round) continue;
        let types = mode === 'auto' ? U.shuffle(TBL[r.lvl] || TBL[0]) : [mode];
        types = types.filter((t) => !used.includes(t)).concat(types.filter((t) => used.includes(t)));
        if (mode === 'auto') types = types.concat(['choice', 'type']);
        if (round > 0 && mode !== 'auto' && used.length) continue;
        let item = null;
        for (const t of U.uniq(types)) {
          item = feasible(t, r.id, regs, { strict, used: usedS.get(r.id) });
          if (item) break;
        }
        if (item) {
          items.push(item);
          const k = (item.s || item.ex || {}).k;
          if (k) usedS.set(r.id, (usedS.get(r.id) || []).concat(k));
        }
      }
      if (mode !== 'auto') break;
    }
    if (inject && items.length >= 6) {
      const extra = Math.min(reserve, Math.max(1, Math.floor(items.length / 6)));
      items.push(...U.shuffle(planScenes(extra, regs).concat(planStyles(extra, regs))).slice(0, extra));
    }
    const out = order(items);
    if (!out.length) out.reason = 'no-exercises';
    return out;
  };

  const mineWords = () => new Set(Array.from(A.S.vocab.values()).map((v) => v.w));
  function planStyles(n, regs) {
    const linked = A.D.linked('styles', mineWords()).map((x) => x.item);
    const pool = U.uniq(linked.concat(U.sample(A.D.styles, n * 3)));
    return U.sample(pool.slice(0, Math.max(n * 3, 12)), n).map((st) => ({ ty: 'style', st, target: styleTarget(regs) }));
  }
  function planScenes(n, regs) {
    const ok = (s) => regs.includes(s.g);
    const linked = A.D.linked('scenes', mineWords()).map((x) => x.item).filter(ok);
    const pool = U.uniq(linked.concat(U.sample(A.D.scenes.filter(ok), n * 3)));
    return U.sample(pool.slice(0, Math.max(n * 3, 12)), n).map((sc) => ({ ty: 'scene', sc }));
  }
  function planTexts(n, regs) {
    const ok = (t) => regs.includes(t.g) || (t.g === 'slang' && regs.includes('tame'));
    const linked = A.D.linked('texts', mineWords()).filter((x) => ok(x.item));
    let picks = linked.slice(0, Math.max(n * 3, 8)).map((x) => x.item);
    if (picks.length < n) picks = picks.concat(U.sample(A.D.texts.filter((t) => ok(t) && !picks.includes(t)), n - picks.length));
    return U.sample(picks, n).map((tx) => ({ ty: 'text', tx }));
  }

  EX.stamp = (g) => {
    if (g === 2) return '<div class="stamp ok" aria-hidden="true"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="41"/></svg><b>正解</b></div>';
    if (g === 1) return '<div class="stamp close" aria-hidden="true"><svg viewBox="0 0 100 100"><path d="M50 10 L92 86 H8 Z"/></svg><b>おしい</b></div>';
    return '<div class="stamp bad" aria-hidden="true"><svg viewBox="0 0 100 100"><path d="M16 16 L84 84 M84 16 L16 84"/></svg><b>ざんねん</b></div>';
  };
  const head = (it, extra) => {
    const T = EX.TYPES[it.ty];
    return `<header class="sheet-h"><span class="ex-kind">${U.icon(T.icon)}${U.esc(T.ru)}</span>${extra || ''}</header>`;
  };
  const wordLine = (info) =>
    info
      ? `<p class="wordline"><b class="jp">${U.esc(info.w)}</b>${info.r && info.r !== info.w ? ` <span class="jp rd">${U.esc(info.r)}</span>` : ''} — ${U.esc(info.m)}${info.n ? `<span class="wn">${U.esc(info.n)}</span>` : ''}</p>`
      : '';
  const linkedId = (words) => {
    for (const w of words || []) {
      const id = U.wid(w);
      if (A.S.vocab.has(id)) return { id, w };
    }
    return { id: '', w: '' };
  };

  EX.explain = (s) => {
    const ctl = new AbortController();
    const m = U.modal({
      title: 'Разбор фразы',
      body: `<p class="sent sm jp">${JP.html(s.j, { t: s.t, mode: 'mark' })}</p><p class="tr">${U.esc(s.ru || '')}</p><div class="explain" aria-live="polite"><span class="thinking">Claude думает…</span></div>`,
      onClose: () => ctl.abort(),
    });
    const out = U.$('.explain', m.body);
    A.AI.explain(JP.plain(s.j), s.ru, ({ text }) => (out.textContent = text), ctl.signal)
      .then((r) => {
        out.textContent = r.text;
      })
      .catch((e) => {
        const msg = A.AI.err(e);
        if (msg) out.textContent = (e && e.text ? e.text + '\n\n' : '') + msg;
      });
  };

  let fbSeq = 0;
  const done = (host, ctx, results, fb) => {
    const box = U.$('.sheet-fb', host);
    const s = fb.sentence;
    const tid = `fb-t${++fbSeq}`;
    let main = '';
    if (s) main += `${fb.sentenceLabel ? `<p class="q-label">${U.esc(fb.sentenceLabel)}</p>` : ''}<p class="sent sm jp">${JP.html(s.j, { t: s.t, mode: 'mark' })}</p><p class="tr">${U.esc(s.ru)}</p>`;
    if (fb.html) main += fb.html;
    if (fb.info) main += wordLine(fb.info);
    const acts = [];
    if (s) acts.push(A.TTS.button(JP.plain(s.j), null, 'Прослушать фразу'));
    if (s && A.AI.ok) acts.push(`<button type="button" class="btn ghost sm explain-btn">${U.icon('spark')}Разобрать фразу</button>`);
    if (fb.override && fb.g < 2) acts.push(`<button type="button" class="btn ghost sm override">${U.icon('check')}${U.esc(fb.overrideLabel || 'Мой ответ тоже верный')}</button>`);
    const render = (g) => {
      box.innerHTML = `<div class="fb g${g}">${EX.stamp(g)}<div class="fb-main"><p class="fb-t" id="${tid}">${TITLES[g]}${fb.why && g < 2 ? ` <span>${U.esc(fb.why)}</span>` : ''}</p>${main}<div class="fb-acts">${acts.join('')}</div></div></div>
        <div class="next-row"><button type="button" class="btn pri next" aria-describedby="${tid}">${ctx.last ? 'Завершить' : 'Дальше'} ${U.icon('arrow')}</button><span class="kbd-hint">Enter</span></div>`;
      const ov = U.$('.override', box);
      if (ov)
        ov.addEventListener('click', () => {
          results.forEach((r) => (r.g = 2));
          acts.splice(acts.findIndex((a) => a.includes('override')), 1);
          ctx.result(results, 2);
          render(2);
        });
      const ex = U.$('.explain-btn', box);
      if (ex) ex.addEventListener('click', () => EX.explain(s));
      U.$('.next', box).addEventListener('click', () => ctx.next());
      U.$('.next', box).focus({ preventScroll: true });
    };
    box.hidden = false;
    render(fb.g);
    ctx.result(results, fb.g);
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (s && A.S.prefs.autoplay && A.TTS.available() && fb.g === 2) A.TTS.speak(JP.plain(s.j));
  };

  const R = {};

  R.choice = (it, host, ctx) => {
    const info = A.D.info(it.id);
    const s = it.s;
    const opts = U.shuffle([info].concat(A.D.distractors(it.id, 3, Array.from(A.S.vocab.keys()))));
    host.innerHTML = `<article class="sheet">${head(it, JP.regBadge(s.g, s.c))}
      <div class="sheet-b genko"><p class="q-label">Какое слово пропущено? <small>Во фразе оно стоит в нужной форме.</small></p>
        <p class="sent jp">${JP.html(s.j, { t: s.t, mode: 'blank' })}</p><p class="tr">${U.esc(s.ru)}</p></div>
      <div class="sheet-c"><div class="opts">${opts
        .map((o, i) => `<button type="button" class="opt" data-w="${U.esc(o.w)}"><kbd>${i + 1}</kbd><span class="ow jp">${U.esc(o.w)}</span>${o.r && o.r !== o.w ? `<span class="or jp">${U.esc(o.r)}</span>` : ''}</button>`)
        .join('')}</div></div>
      <div class="sheet-fb" hidden></div></article>`;
    const buttons = U.$$('.opt', host);
    let answered = false;
    const choose = (b) => {
      if (answered) return;
      answered = true;
      const ok = b.dataset.w === info.w;
      buttons.forEach((x) => {
        x.disabled = true;
        if (x.dataset.w === info.w) x.classList.add('right');
      });
      if (!ok) b.classList.add('wrong');
      const g = ok ? 2 : 0;
      done(host, ctx, [{ id: it.id, w: info.w, ty: 'choice', rg: s.g, g, q: JP.plain(s.j), a: b.dataset.w, c: s.t, sk: s.k }], { g, sentence: s, info });
    };
    buttons.forEach((b) => b.addEventListener('click', () => choose(b)));
    ctx.keys = (e) => {
      const n = Number(e.key);
      if (!answered && n >= 1 && n <= buttons.length) {
        choose(buttons[n - 1]);
        return true;
      }
      return false;
    };
  };

  const typeLike = (it, host, ctx, listen) => {
    const info = A.D.info(it.id);
    const s = it.s;
    const tr = JP.targetReading(s.j, s.t) || '';
    const plain = JP.plain(s.j);
    host.innerHTML = `<article class="sheet">${head(it, JP.regBadge(s.g, s.c))}
      <div class="sheet-b genko">
        ${listen ? `<div class="listen-row"><button type="button" class="btn ind play">${U.icon('play')}Слушать</button><button type="button" class="btn ghost sm slow">Медленнее</button><span class="q-label">Впиши слово, которое прозвучало на месте пропуска</span></div>` : '<p class="q-label">Впиши пропущенное слово в нужной форме</p>'}
        <p class="sent jp">${JP.html(s.j, { t: s.t, mode: 'blank', blank: '<span class="blank wide"><span class="sr">пропуск</span></span>' })}</p>
        ${listen ? `<p class="tr"><button type="button" class="linkish show-tr">Показать перевод</button><span class="tr-t" hidden>${U.esc(s.ru)}</span></p>` : `<p class="tr">${U.esc(s.ru)}</p>`}
        ${listen ? '' : `<div class="hint-row"><button type="button" class="btn ghost sm hint">${U.icon('bulb')}Подсказка</button><span class="hint-out"></span></div>`}
      </div>
      <form class="sheet-c answer-row" autocomplete="off"><input class="inp jp ans" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Ответ" placeholder="${A.S.prefs.kana ? 'можно ромадзи: tabeta → たべた' : 'ответ по-японски'}"><button class="btn pri">Проверить</button></form>
      <div class="sheet-fb" hidden></div></article>`;
    const input = U.$('.ans', host);
    JP.bindKana(input, () => A.S.prefs.kana);
    let hints = 0;
    let answered = false;
    const hintBtn = U.$('.hint', host);
    if (hintBtn)
      hintBtn.addEventListener('click', () => {
        hints++;
        const out = U.$('.hint-out', host);
        if (hints === 1) out.textContent = `${info.w}${info.r && info.r !== info.w ? ` (${info.r})` : ''} — ${info.m}`;
        else {
          out.textContent += ` · начинается на «${(tr || s.t)[0]}»`;
          hintBtn.disabled = true;
        }
        input.focus();
      });
    if (listen) {
      const play = (rate) => A.TTS.speak(plain, { rate });
      U.$('.play', host).addEventListener('click', () => play());
      U.$('.slow', host).addEventListener('click', () => play(0.7));
      U.$('.show-tr', host).addEventListener('click', (e) => {
        e.target.hidden = true;
        U.$('.tr-t', host).hidden = false;
      });
      setTimeout(() => {
        if (input.isConnected) play();
      }, 250);
    }
    U.$('form', host).addEventListener('submit', (e) => {
      e.preventDefault();
      if (answered) return;
      if (!input.value.trim()) {
        input.focus();
        return;
      }
      answered = true;
      input.value = JP.submitKana(input.value);
      input.disabled = true;
      const res = JP.check(input.value, { t: s.t, tr, w: info.w, r: info.r, alt: info.alt, p: info.p });
      let g = res.g;
      let why = '';
      if (res.why === 'lemma') why = `Это словарная форма, а во фразе нужна «${s.t}».`;
      else if (res.why === 'alt') why = `Это другой вариант слова, а во фразе нужна «${s.t}».`;
      else if (res.why === 'typo') why = 'Небольшая опечатка.';
      else if (res.why === 'form') why = `Слово то, но форма другая: носитель сказал бы «${s.t}».`;
      if (hints && g === 2) {
        g = 1;
        why = 'Верно, но с подсказкой.';
      }
      if (listen) U.$('.tr', host).innerHTML = U.esc(s.ru);
      const cmp = g < 2 || hints ? `<p class="cmp"><span>Твой ответ:</span> <b class="jp">${U.esc(input.value)}</b> <span>→</span> <b class="jp">${U.esc(s.t)}</b>${tr && tr !== s.t ? ` <span class="jp rd">${U.esc(tr)}</span>` : ''}</p>` : '';
      done(host, ctx, [{ id: it.id, w: info.w, ty: it.ty, rg: s.g, g, q: plain, a: input.value, c: s.t, sk: s.k }], { g, sentence: s, info, why, html: cmp, override: !hints });
    });
    setTimeout(() => input.focus({ preventScroll: true }), 60);
  };
  R.type = (it, host, ctx) => typeLike(it, host, ctx, false);
  R.listen = (it, host, ctx) => typeLike(it, host, ctx, true);

  R.scramble = (it, host, ctx) => {
    const s = it.s;
    const info = A.D.info(it.id);
    const p = JP.parse(s.j);
    const chunks = p.chunks.map((c, i) => ({ i, html: JP.chunkHtml(c), plain: c.plain }));
    let start = U.shuffle(chunks);
    for (let k = 0; k < 8 && start.map((c) => c.plain).join('') === p.plain; k++) start = U.shuffle(chunks);
    host.innerHTML = `<article class="sheet">${head(it, JP.regBadge(s.g, s.c))}
      <div class="sheet-b"><p class="q-label">Собери фразу: <b>${U.esc(s.ru)}</b></p>
        <div class="build genko jp" role="group" aria-label="Твоя фраза"><span class="build-ph">Нажимай на куски по порядку</span></div><p class="scr-msg" aria-live="polite"></p></div>
      <div class="sheet-c"><div class="bank jp">${start.map((c) => `<button type="button" class="chip-j" data-i="${c.i}">${c.html}</button>`).join('')}</div>
        <div class="row-end"><button type="button" class="btn ghost sm reset">${U.icon('refresh')}Сначала</button></div></div>
      <div class="sheet-fb" hidden></div></article>`;
    const build = U.$('.build', host);
    const bank = U.$('.bank', host);
    const msg = U.$('.scr-msg', host);
    let tries = 0;
    let answered = false;
    const ph = () => {
      const has = U.$$('.chip-j', build).length > 0;
      const el = U.$('.build-ph', build);
      if (el) el.hidden = has;
    };
    const finish = (g, gotPlain) => {
      answered = true;
      U.$$('.chip-j', host).forEach((b) => (b.disabled = true));
      U.$('.reset', host).disabled = true;
      done(host, ctx, [{ id: it.id, w: info.w, ty: 'scramble', rg: s.g, g, q: p.plain, a: gotPlain || '', c: p.plain, sk: s.k }], {
        g,
        sentence: s,
        info,
        why: g === 1 ? 'Собрано со второй попытки.' : '',
        html: g === 0 ? `<p class="cmp"><span>Твой порядок:</span> <b class="jp">${U.esc(gotPlain)}</b></p>` : '',
        override: g === 0,
        overrideLabel: 'Мой порядок тоже естественный',
      });
    };
    const check = () => {
      const got = U.$$('.chip-j', build).map((b) => chunks[Number(b.dataset.i)].plain);
      const gotPlain = got.join('');
      if (gotPlain === p.plain) return finish(tries ? 1 : 2);
      tries++;
      if (tries === 1) {
        U.$$('.chip-j', build).forEach((b, k) => {
          if (!p.chunks[k] || chunks[Number(b.dataset.i)].plain !== p.chunks[k].plain) b.classList.add('bad');
        });
        msg.textContent = 'Почти: красные куски стоят не на месте. Верни их вниз и попробуй ещё раз.';
        return;
      }
      finish(0, gotPlain);
    };
    U.$('.sheet', host).addEventListener('click', (e) => {
      const b = e.target.closest('.chip-j');
      if (!b || answered) return;
      const toBuild = b.parentElement === bank;
      const had = document.activeElement === b;
      (toBuild ? build : bank).appendChild(b);
      b.classList.remove('bad');
      ph();
      if (had) ((toBuild && U.$('.chip-j', bank)) || b).focus({ preventScroll: true });
      if (!bank.children.length) check();
    });
    U.$('.reset', host).addEventListener('click', () => {
      start.forEach((c) => bank.appendChild(U.$(`.chip-j[data-i="${c.i}"]`, host)));
      U.$$('.chip-j', host).forEach((b) => b.classList.remove('bad'));
      msg.textContent = '';
      ph();
    });
  };

  R.picture = (it, host, ctx) => {
    const info = A.D.info(it.id);
    const v = A.S.vocab.get(it.id);
    const typeMode = v && A.SRS.level(v, Date.now()) >= 2;
    const ex = it.ex !== undefined ? it.ex : EX.pickSentence(it.id, null);
    const opts = typeMode ? [] : U.shuffle([info].concat(A.D.distractors(it.id, 3, Array.from(A.S.vocab.keys()))));
    host.innerHTML = `<article class="sheet">${head(it)}
      <div class="sheet-b pic"><div class="pic-frame" role="img" aria-label="Картинка: ${U.esc(info.e)}">${U.emoji(info.e)}</div>
        <p class="q-label">${typeMode ? 'Напиши это слово по-японски' : 'Что это по-японски?'}</p></div>
      <div class="sheet-c">${
        typeMode
          ? `<form class="answer-row"><input class="inp jp ans" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Ответ" placeholder="кандзи, кана или ромадзи"><button class="btn pri">Проверить</button></form>`
          : `<div class="opts">${opts.map((o, i) => `<button type="button" class="opt" data-w="${U.esc(o.w)}"><kbd>${i + 1}</kbd><span class="ow jp">${U.esc(o.w)}</span>${o.r && o.r !== o.w ? `<span class="or jp">${U.esc(o.r)}</span>` : ''}</button>`).join('')}</div>`
      }</div>
      <div class="sheet-fb" hidden></div></article>`;
    let answered = false;
    const exHtml = ex ? `<p class="sent sm jp">${JP.html(ex.j, { t: ex.t, mode: 'mark' })}</p><p class="tr">${U.esc(ex.ru)}</p>` : '';
    const finish = (g, a, why) =>
      done(host, ctx, [{ id: it.id, w: info.w, ty: 'picture', rg: '', g, act: typeMode, q: info.e, a, c: info.w }], {
        g,
        info,
        why,
        html: `<p class="big-w jp">${U.esc(info.w)}${info.r && info.r !== info.w ? ` <span class="rd">${U.esc(info.r)}</span>` : ''}</p>${exHtml}`,
        override: typeMode,
      });
    if (typeMode) {
      const input = U.$('.ans', host);
      JP.bindKana(input, () => A.S.prefs.kana);
      U.$('form', host).addEventListener('submit', (e) => {
        e.preventDefault();
        if (answered || !input.value.trim()) return;
        answered = true;
        input.value = JP.submitKana(input.value);
        input.disabled = true;
        const res = JP.check(input.value, { t: info.w, tr: info.r, w: info.w, r: info.r, alt: info.alt, p: info.p });
        finish(res.g, input.value, res.why === 'typo' ? 'Небольшая опечатка.' : res.why === 'form' ? `Слово то, но нужна словарная форма «${info.w}».` : '');
      });
      setTimeout(() => input.focus({ preventScroll: true }), 60);
    } else {
      const buttons = U.$$('.opt', host);
      const choose = (b) => {
        if (answered) return;
        answered = true;
        buttons.forEach((x) => {
          x.disabled = true;
          if (x.dataset.w === info.w) x.classList.add('right');
        });
        const ok = b.dataset.w === info.w;
        if (!ok) b.classList.add('wrong');
        finish(ok ? 2 : 0, b.dataset.w);
      };
      buttons.forEach((b) => b.addEventListener('click', () => choose(b)));
      ctx.keys = (e) => {
        const n = Number(e.key);
        if (!answered && n >= 1 && n <= buttons.length) {
          choose(buttons[n - 1]);
          return true;
        }
        return false;
      };
    }
  };

  R.style = (it, host, ctx) => {
    const st = it.st;
    const target = it.target || 'keigo';
    const opts = [
      { k: 'tame', j: st.tame },
      { k: 'teinei', j: st.teinei },
      { k: 'keigo', j: st.keigo },
    ];
    if (st.trap && st.trap.j && target !== 'tame') opts.push({ k: 'trap', j: st.trap.j });
    const shuffled = U.shuffle(opts);
    host.innerHTML = `<article class="sheet">${head(it, JP.regBadge(target, 'нужен'))}
      <div class="sheet-b genko"><p class="q-label">Как сказать это <b>${TARGET[target]}</b>?</p>
        <p class="sent-ru">${U.esc(st.ru)}</p><p class="tr">Ситуация: ${U.esc(st.c)}</p></div>
      <div class="sheet-c"><div class="opts one">${shuffled.map((o, i) => `<button type="button" class="opt" data-k="${o.k}"><kbd>${i + 1}</kbd><span class="jp oj">${JP.html(o.j)}</span></button>`).join('')}</div></div>
      <div class="sheet-fb" hidden></div></article>`;
    const buttons = U.$$('.opt', host);
    let answered = false;
    const grade = (k) => {
      if (k === target) return [2, ''];
      if (k === 'trap') return [0, st.trap.why];
      if (target === 'keigo' && k === 'teinei') return [1, 'Вежливо, но начальнику или клиенту нужен настоящий кэйго.'];
      if (target === 'teinei' && k === 'keigo') return [1, 'Это не ошибка, но для такой ситуации звучит слишком официально.'];
      if (target === 'tame' && k === 'teinei') return [1, 'Для друга это слишком вежливо — звучит отстранённо.'];
      if (k === 'tame') return [0, 'Это тамэгути: так говорят только с близкими и младшими.'];
      return [0, 'Это деловой кэйго — с другом так не разговаривают.'];
    };
    const choose = (b) => {
      if (answered) return;
      answered = true;
      const k = b.dataset.k;
      const [g, why] = grade(k);
      buttons.forEach((x) => {
        x.disabled = true;
        if (x.dataset.k === target) x.classList.add('right');
      });
      if (k !== target) b.classList.add('wrong');
      const link = it.id ? { id: it.id, w: (A.D.info(it.id) || {}).w } : linkedId(st.w);
      const variants = ['tame', 'teinei', 'keigo']
        .map((g2) => `<div class="var${g2 === target ? ' is-target' : ''}">${JP.regBadge(g2)}<p class="jp">${JP.html(st[g2])}</p>${A.TTS.button(JP.plain(st[g2]))}</div>`)
        .join('');
      const trap = st.trap && st.trap.j ? `<div class="var trap"><span class="reg reg-trap">ловушка</span><p class="jp">${JP.html(st.trap.j)}</p><p class="why">${U.esc(st.trap.why)}</p></div>` : '';
      done(host, ctx, [{ id: link.id, w: link.w, ty: 'style', rg: target, g, q: st.ru, a: JP.plain((opts.find((o) => o.k === k) || {}).j || ''), c: JP.plain(st[target]) }], {
        g,
        why,
        html: `<div class="variants">${variants}${trap}</div>`,
      });
    };
    buttons.forEach((b) => b.addEventListener('click', () => choose(b)));
    ctx.keys = (e) => {
      const n = Number(e.key);
      if (!answered && n >= 1 && n <= buttons.length) {
        choose(buttons[n - 1]);
        return true;
      }
      return false;
    };
  };

  R.scene = (it, host, ctx) => {
    const sc = it.sc;
    const opts = U.shuffle(sc.opts.map((o, i) => Object.assign({ i }, o)));
    host.innerHTML = `<article class="sheet">${head(it, JP.regBadge(sc.g))}
      <div class="sheet-b scene"><div class="scene-art" role="img" aria-label="Иллюстрация ситуации">${U.emoji(sc.e)}</div>
        <div><p class="q-label">Что ты скажешь?</p><p class="sent-ru">${U.esc(sc.ru)}</p></div></div>
      <div class="sheet-c"><div class="opts one">${opts.map((o, k) => `<button type="button" class="opt" data-i="${o.i}"><kbd>${k + 1}</kbd><span class="jp oj">${JP.html(o.j)}</span></button>`).join('')}</div></div>
      <div class="sheet-fb" hidden></div></article>`;
    const buttons = U.$$('.opt', host);
    let answered = false;
    const choose = (b) => {
      if (answered) return;
      answered = true;
      const o = sc.opts[Number(b.dataset.i)];
      const best = sc.opts.find((x) => x.ok === 2) || sc.opts[0];
      buttons.forEach((x) => {
        x.disabled = true;
        const ox = sc.opts[Number(x.dataset.i)];
        if (ox.ok === 2) x.classList.add('right');
      });
      if (o.ok !== 2) b.classList.add(o.ok === 1 ? 'meh' : 'wrong');
      const link = it.id ? { id: it.id, w: (A.D.info(it.id) || {}).w } : linkedId(sc.w);
      const why = sc.opts
        .map((x) => `<li class="${x.ok === 2 ? 'best' : x === o ? 'mine' : ''}"><span class="jp">${JP.html(x.j)}</span><span class="why">${x.ok === 2 ? '◯ ' : x.ok === 1 ? '△ ' : '✕ '}${U.esc(x.why)}</span></li>`)
        .join('');
      done(host, ctx, [{ id: link.id, w: link.w, ty: 'scene', rg: sc.g, g: o.ok, q: sc.ru, a: JP.plain(o.j), c: JP.plain(best.j) }], {
        g: o.ok,
        html: `<p class="tr">Лучший вариант: ${U.esc(sc.ru_best || '')} ${A.TTS.button(JP.plain(best.j))}</p><ul class="whys">${why}</ul>`,
      });
    };
    buttons.forEach((b) => b.addEventListener('click', () => choose(b)));
    ctx.keys = (e) => {
      const n = Number(e.key);
      if (!answered && n >= 1 && n <= buttons.length) {
        choose(buttons[n - 1]);
        return true;
      }
      return false;
    };
  };

  R.text = (it, host, ctx) => {
    const tx = it.tx;
    const mine = new Set(Array.from(A.S.vocab.values()).map((v) => v.w));
    const keys = (tx.keys || []).filter((k) => k && k.t && k.w);
    const blanks = [];
    const usedPos = new Map();
    const place = (k) => {
      for (let li = 0; li < tx.lines.length; li++) {
        const plain = JP.plain(tx.lines[li].j);
        let from = 0;
        for (;;) {
          const pos = plain.indexOf(k.t, from);
          if (pos < 0) break;
          const end = pos + k.t.length;
          const ranges = usedPos.get(li) || [];
          if (!ranges.some((r) => pos < r.e && end > r.s) && JP.alignedAt(tx.lines[li].j, pos, end)) {
            ranges.push({ s: pos, e: end });
            usedPos.set(li, ranges);
            blanks.push({ k, li, s: pos, e: end });
            return true;
          }
          from = pos + 1;
        }
      }
      return false;
    };
    const known = keys.filter((k) => mine.has(k.w));
    const other = U.shuffle(keys.filter((k) => !mine.has(k.w)));
    known.slice(0, 7).forEach(place);
    for (const k of other) {
      if (blanks.length >= 3) break;
      place(k);
    }
    if (!blanks.length) throw new Error('text without placeable blanks');
    blanks.sort((a, b) => a.li - b.li || a.s - b.s);
    blanks.forEach((b, i) => (b.n = i));
    const bankWords = U.uniq(blanks.map((b) => b.k.w));
    const extra = A.D.distractors(U.wid(bankWords[0] || ''), 2, Array.from(A.S.vocab.keys())).map((x) => x.w).filter((w) => !bankWords.includes(w));
    const bank = U.shuffle(bankWords.concat(extra.slice(0, 2)));
    const meaning = (w) => {
      const d = A.D.byW.get(w);
      return d ? d.m : '';
    };
    const chat = tx.kind === 'line' || tx.kind === 'chat';
    const linesHtml = (fill) =>
      tx.lines
        .map((l, li) => {
          const rs = blanks.filter((b) => b.li === li).map((b) => ({ s: b.s, e: b.e, html: fill(b) }));
          const body = rs.length ? JP.htmlRanges(l.j, rs) : JP.html(l.j);
          return chat ? `<div class="tline${l.s ? '' : ' nos'}">${l.s ? `<span class="tsp">${U.esc(l.s)}</span>` : ''}<p class="jp">${body}</p></div>` : `<p class="jp tpara">${l.s ? `<b>${U.esc(l.s)}:</b> ` : ''}${body}</p>`;
        })
        .join('');
    const KIND = { line: 'переписка', chat: 'рабочий чат', story: 'история', email: 'письмо', diary: 'дневник', sns: 'пост', speech: 'речь' };
    host.innerHTML = `<article class="sheet">${head(it, JP.regBadge(tx.g, KIND[tx.kind] || ''))}
      <div class="sheet-b"><p class="q-label">${U.esc(tx.e || '')} <b>${U.esc(tx.title)}</b> — вставь слова в пропуски</p><div class="tbody${chat ? ' chatlike' : ''}"></div></div>
      <div class="sheet-c"><div class="bank words">${bank.map((w) => `<button type="button" class="chip-w" data-w="${U.esc(w)}"><span class="jp">${U.esc(w)}</span>${mine.has(w) ? '' : `<small>${meaning(w) ? `новое: ${U.esc(meaning(w))}` : 'новое слово'}</small>`}</button>`).join('')}</div>
        <div class="row-end"><button type="button" class="btn pri check" disabled>Проверить</button></div></div>
      <div class="sheet-fb" hidden></div></article>`;
    const body = U.$('.tbody', host);
    const filled = new Array(blanks.length).fill(null);
    let active = 0;
    let answered = false;
    const draw = (refocus) => {
      body.innerHTML = linesHtml(
        (b) =>
          `<button type="button" class="tblank${b.n === active && !answered ? ' act' : ''}${filled[b.n] ? ' full' : ''}" data-n="${b.n}" aria-pressed="${b.n === active}" aria-label="Пропуск ${b.n + 1}: ${filled[b.n] ? U.esc(filled[b.n]) : 'пусто'}"><i>${b.n + 1}</i>${filled[b.n] ? `<span class="jp">${U.esc(filled[b.n])}</span>` : ''}</button>`
      );
      U.$('.check', host).disabled = filled.some((f) => !f);
      if (refocus) {
        const f = U.$(`.tblank[data-n="${active}"]`, body);
        if (f) f.focus({ preventScroll: true });
      }
    };
    draw();
    body.addEventListener('click', (e) => {
      const b = e.target.closest('.tblank');
      if (!b || answered) return;
      const n = Number(b.dataset.n);
      if (filled[n]) filled[n] = null;
      active = n;
      draw(document.activeElement === b);
    });
    U.$('.bank', host).addEventListener('click', (e) => {
      const c = e.target.closest('.chip-w');
      if (!c || answered || !blanks.length) return;
      filled[active] = c.dataset.w;
      const nextEmpty = filled.findIndex((f) => !f);
      active = nextEmpty < 0 ? active : nextEmpty;
      draw();
    });
    U.$('.check', host).addEventListener('click', () => {
      if (answered) return;
      answered = true;
      U.$$('.chip-w', host).forEach((c) => (c.disabled = true));
      U.$('.check', host).disabled = true;
      const results = blanks.map((b) => {
        const ok = filled[b.n] === b.k.w;
        const id = U.wid(b.k.w);
        return { id: A.S.vocab.has(id) ? id : '', w: b.k.w, ty: 'text', rg: tx.g, g: ok ? 2 : 0, q: JP.plain(tx.lines[b.li].j), a: filled[b.n] || '', c: b.k.t };
      });
      const okN = results.filter((r) => r.g === 2).length;
      const g = okN === results.length ? 2 : okN >= results.length / 2 ? 1 : 0;
      body.innerHTML = linesHtml((b) => {
        const ok = filled[b.n] === b.k.w;
        return `<mark class="tg ${ok ? 'okm' : 'badm'}">${U.esc(b.k.t)}${ok ? '' : `<s>${U.esc(filled[b.n] || '')}</s>`}</mark>`;
      });
      const trs = tx.lines.map((l) => `<li>${l.s ? `<b>${U.esc(l.s)}:</b> ` : ''}${U.esc(l.ru)} ${A.TTS.button(JP.plain(l.j))}</li>`).join('');
      done(host, ctx, results, {
        g,
        why: `${okN} из ${results.length} на месте.`,
        html: `<details class="trs"><summary>Перевод текста</summary><ul>${trs}</ul></details>`,
      });
    });
  };

  R.translate = (it, host, ctx) => {
    const s = it.s;
    const info = A.D.info(it.id);
    const model = JP.plain(s.j);
    host.innerHTML = `<article class="sheet">${head(it, JP.regBadge(s.g, s.c))}
      <div class="sheet-b genko"><p class="q-label">Переведи на японский${A.AI.ok ? '' : ' — потом сверишься с образцом'}</p>
        <p class="sent-ru">${U.esc(s.ru)}</p>
        <p class="tr">Используй слово: <b class="jp">${U.esc(info.w)}</b>${info.r && info.r !== info.w ? ` <span class="jp rd">${U.esc(info.r)}</span>` : ''} — ${U.esc(info.m)}</p></div>
      <form class="sheet-c answer-col" autocomplete="off"><textarea class="inp jp ans" rows="2" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Твой перевод" placeholder="${A.S.prefs.kana ? 'можно ромадзи; Enter — проверить' : 'по-японски; Enter — проверить'}"></textarea>
        <div class="row-end"><button type="button" class="btn ghost sm mic" hidden aria-pressed="false">${U.icon('mic')}Голосом</button><button class="btn pri go">Проверить</button></div>
        <div class="ai-wait" hidden><span class="thinking">Claude проверяет…</span> <button type="button" class="btn ghost sm stop">${U.icon('stop')}Стоп</button></div></form>
      <div class="sheet-fb" hidden></div></article>`;
    const sheet = U.$('.sheet', host);
    const input = U.$('.ans', host);
    const go = U.$('.go', host);
    const mic = U.$('.mic', host);
    JP.bindKana(input, () => A.S.prefs.kana);
    A.MIC.attach(mic, input);
    let answered = false;
    let busy = false;
    let ctl = null;
    ctx.abort = () => {
      if (ctl) ctl.abort();
    };
    const lock = () => {
      input.disabled = true;
      go.disabled = true;
      mic.disabled = true;
    };
    const res = (g, html, why, ai) => {
      answered = true;
      lock();
      done(host, ctx, [{ id: it.id, w: info.w, ty: 'translate', rg: s.g, g, q: s.ru, a: input.value, c: model, sk: s.k }], {
        g,
        sentence: s,
        sentenceLabel: ai ? 'Образец из базы:' : '',
        info,
        html,
        why,
        override: !!ai,
      });
    };
    const selfGrade = (note) => {
      const box = document.createElement('div');
      box.className = 'self';
      box.innerHTML = `${note ? `<p class="note">${U.esc(note)}</p>` : ''}<p class="q-label">Образец:</p><p class="sent sm jp">${JP.html(s.j, { t: s.t, mode: 'mark' })}</p><p class="q-label">Как получилось?</p>
        <div class="seg"><button type="button" data-g="2">Так же или не хуже</button><button type="button" data-g="1">Почти</button><button type="button" data-g="0">Не вышло</button></div>`;
      U.$('form', host).after(box);
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-g]');
        if (!b) return;
        box.remove();
        res(Number(b.dataset.g), `<p class="cmp"><span>Твой перевод:</span> <b class="jp">${U.esc(input.value)}</b></p>`);
      });
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        U.$('form', host).requestSubmit();
      }
    });
    U.$('form', host).addEventListener('submit', async (e) => {
      e.preventDefault();
      if (answered || busy) return;
      busy = true;
      await A.MIC.stop();
      if (!sheet.isConnected) return;
      input.value = JP.submitKana(input.value).trim();
      if (!input.value) {
        busy = false;
        return input.focus();
      }
      if (!A.AI.ok) {
        lock();
        return selfGrade();
      }
      ctl = new AbortController();
      const signal = ctl.signal;
      const wait = U.$('.ai-wait', host);
      wait.hidden = false;
      input.readOnly = true;
      go.disabled = true;
      mic.disabled = true;
      U.$('.stop', host).onclick = () => ctl && ctl.abort();
      const stopped = () => {
        wait.hidden = true;
        ctl = null;
        busy = false;
        input.readOnly = false;
        go.disabled = false;
        mic.disabled = false;
        input.focus({ preventScroll: true });
      };
      try {
        const r = await A.AI.grade({ ru: s.ru, word: info, reg: s.g, model, answer: input.value }, signal);
        if (!sheet.isConnected) return;
        if (signal.aborted) return stopped();
        wait.hidden = true;
        ctl = null;
        const g = [0, 1, 2].includes(Number(r && r.grade)) ? Number(r.grade) : 1;
        const fix = r && typeof r.fix === 'string' && r.fix.trim() ? `<p class="cmp"><span>Как лучше:</span> <span class="jp">${JP.html(r.fix)}</span></p>` : '';
        const note = r && r.note ? `<p class="note">${U.esc(r.note)}</p>` : '';
        res(g, `<p class="cmp"><span>Твой перевод:</span> <b class="jp">${U.esc(input.value)}</b></p>${fix}${note}`, '', true);
      } catch (err) {
        const msg = A.AI.err(err);
        if (!sheet.isConnected) return;
        if (signal.aborted || !msg) return stopped();
        wait.hidden = true;
        ctl = null;
        lock();
        selfGrade(msg);
      }
    });
    setTimeout(() => input.focus({ preventScroll: true }), 60);
  };

  EX.render = (item, host, ctx) => {
    ctx.keys = null;
    ctx.abort = null;
    if (item.id && item.ty !== 'style' && item.ty !== 'scene' && !A.D.info(item.id)) throw new Error('word removed');
    host.innerHTML = '';
    (R[item.ty] || R.choice)(item, host, ctx);
  };
})();
