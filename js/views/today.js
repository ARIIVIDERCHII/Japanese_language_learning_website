(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const JP = A.JP;
  const UI = A.UI;

  UI.streak = () => {
    const days = A.S.days;
    let k = U.today();
    if (!(days.get(k) || {}).n) k = U.addDays(k, -1);
    let n = 0;
    while ((days.get(k) || {}).n) {
      n++;
      k = U.addDays(k, -1);
    }
    return n;
  };

  UI.regTotals = (sinceKey) => {
    const tot = Object.create(null);
    A.S.days.forEach((d) => {
      if (sinceKey && d.date < sinceKey) return;
      Object.keys(d.rg || {}).forEach((g) => {
        const t = tot[g] || (tot[g] = [0, 0]);
        t[0] += d.rg[g][0];
        t[1] += d.rg[g][1];
      });
    });
    return tot;
  };

  const NO_NAME = ['Без имени', 'Из файла'];
  UI.learnerName = () => {
    const card = typeof A.S.profile === 'function' ? A.S.profile() : null;
    const n = card && typeof card.name === 'string' ? card.name.trim() : '';
    return n && !NO_NAME.includes(n) ? n : '';
  };

  const greet = () => {
    const h = new Date().getHours();
    if (h < 5) return ['Доброй ночи', 'こんばんは'];
    if (h < 11) return ['Доброе утро', 'おはよう'];
    if (h < 18) return ['Добрый день', 'こんにちは'];
    return ['Добрый вечер', 'こんばんは'];
  };
  const helloHtml = () => {
    const [hello, jp] = greet();
    const name = UI.learnerName();
    return `${U.esc(hello)}${name ? `, ${U.esc(name)}` : ''} <span class="jp hello-jp">${U.esc(jp)}</span>`;
  };

  function mosaic(L, now) {
    const S = A.S;
    const all = Array.from(S.vocab.values());
    const rank = { cold: 0, cool: 1, fresh: 2, new: 3 };
    all.sort((a, b) => rank[L.fresh.get(a.id)] - rank[L.fresh.get(b.id)] || (b.add || 0) - (a.add || 0));
    const MAX = 240;
    const tiles = all.slice(0, MAX).map((v) => {
      const f = L.fresh.get(v.id);
      const info = A.D.info(v.id) || v;
      const pas = A.SRS.passive(v);
      const w = info.w.replace(/^〜/, '');
      const glyph = Array.from(w).length <= 2 ? w : Array.from(w).slice(0, 2).join('');
      const label = `${info.w} — ${info.m} (${A.SRS.FRESH[f]}${pas ? ', окаменевает' : ''})`;
      return `<button type="button" class="tile f-${f}${pas ? ' pas' : ''}" data-open-word="${U.esc(v.id)}" title="${U.esc(label)}" aria-label="${U.esc(label)}"><span class="jp">${U.esc(glyph)}</span></button>`;
    });
    const more = all.length - MAX;
    return `<div class="mosaic" role="group" aria-label="Карта слов">${tiles.join('')}${more > 0 ? `<a class="tile more" href="#words" aria-label="Ещё ${U.nf(more, U.WORDS)} — все слова">+${more}</a>` : ''}</div>
      <div class="legend"><span><i class="tile f-fresh"></i>свежее</span><span><i class="tile f-cool"></i>остывает</span><span><i class="tile f-cold"></i>забывается</span><span><i class="tile f-new"></i>не начато</span><span><i class="tile f-cool pas"></i>окаменевает</span></div>`;
  }

  function weekStrip() {
    const days = [];
    for (let k = 6; k >= 0; k--) days.push(U.addDays(U.today(), -k));
    const vals = days.map((k) => (A.S.days.get(k) || {}).n || 0);
    const max = Math.max(10, ...vals);
    const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
    return `<div class="week" aria-label="Ответы за неделю">${days
      .map((k, i) => `<div class="wk${k === U.today() ? ' now' : ''}"><span class="wk-n">${vals[i] || ''}</span><span class="wk-b"><i style="height:${Math.round((vals[i] / max) * 100)}%"></i></span><span class="wk-d">${WD[U.parseDay(k).getDay()]}</span></div>`)
      .join('')}</div>`;
  }

  function render(el) {
    const S = A.S;
    const now = Date.now();
    const L = A.SRS.lists(S.vocab, S.days, now);
    const today = S.days.get(U.today()) || { n: 0, ok: 0, cl: 0, bad: 0 };
    const goal = S.prefs.goal || 30;
    const streak = UI.streak();
    const size = S.prefs.size || 15;

    const rt = UI.regTotals(U.addDays(U.today(), -30));
    let weakReg = null;
    Object.keys(rt).forEach((g) => {
      if (!JP.REGS.includes(g) || rt[g][1] < 6) return;
      const a = rt[g][0] / rt[g][1];
      if (!weakReg || a < weakReg.a) weakReg = { g, a, n: rt[g][1] };
    });
    if (weakReg && weakReg.a >= 0.85) weakReg = null;

    const sug = [];
    if (L.passive.length) sug.push({ k: 'passive', ic: 'stone', t: 'Окаменевшие слова', d: `Узнаёшь, но сам почти не используешь: ${U.nf(L.passive.length, U.WORDS)}. Разморозим — впишешь и переведёшь сам.`, ws: L.passive, b: 'Разморозить' });
    if (L.errors.length) sug.push({ k: 'errors', ic: 'target', t: 'Где ошибаешься', d: `${U.nf(L.errors.length, U.WORDS)} с ошибками за последние две недели.`, ws: L.errors, b: 'Повторить ошибки' });
    const nCold = L.cold.length + L.cool.length;
    if (nCold) sug.push({ k: 'cold', ic: 'clock', t: 'Забываются', d: `${U.nf(nCold, U.WORDS)} ${U.plural(nCold, ['забывается или ещё не закрепилось', 'забываются или ещё не закрепились', 'забываются или ещё не закрепились'])} — пора освежить.`, ws: L.cold.concat(L.cool), b: 'Освежить' });
    if (weakReg) sug.push({ k: 'reg', ic: 'layers', t: `Слабый стиль: ${JP.REG[weakReg.g].ru}`, d: `За месяц ${U.pct(weakReg.a)} верных в стиле «${JP.REG[weakReg.g].jp}». Раунд только с такими фразами.`, b: 'Подтянуть', reg: weakReg.g });
    if (L.newW.length) sug.push({ k: 'new', ic: 'plus', t: 'Новые слова', d: `${U.nf(L.newW.length, U.WORDS)} ещё ни разу не ${U.plural(L.newW.length, ['тренировалось', 'тренировались', 'тренировались'])}.`, ws: L.newW, b: 'Познакомиться' });

    el.innerHTML = `
      <header class="page-h home-h"><p class="kicker">${U.esc(U.dateLong())}</p><h1>${helloHtml()}</h1></header>
      ${
        S.demo
          ? `<section class="demo-banner"><div><b>Это пример.</b> Здесь ${U.nf(S.vocab.size, U.WORDS)} с придуманной статистикой — посмотри, как всё устроено. Добавь свои слова, и пример исчезнет; в примере ничего не сохраняется.</div>
             <a class="btn pri" href="#words">${U.icon('plus')}Добавить свои слова</a></section>`
          : ''
      }
      <section class="home-top">
        <div class="sheet start-card">
          <div class="goal">
            ${UI.ring(today.n / goal, 112, `<b>${today.n}</b><small>из ${goal}</small>`)}
            <div><h2>Цель дня</h2><p>${today.n >= goal ? 'Выполнена — можно и больше.' : `Ещё ${U.nf(goal - today.n, ['ответ', 'ответа', 'ответов'])} до цели.`}</p>
              <p class="streak">${U.icon('flame')}<b>${streak}</b> ${U.plural(streak, ['день', 'дня', 'дней'])} подряд</p>
              ${today.n ? `<p class="muted">Сегодня: ◯ ${today.ok} · △ ${today.cl} · ✕ ${today.bad}</p>` : ''}</div>
          </div>
          <ul class="today-n">
            <li><b>${L.due.length}</b><span>пора повторить</span></li>
            <li><b>${L.errors.length}</b><span>с ошибками</span></li>
            <li><b>${L.newW.length}</b><span>новых</span></li>
          </ul>
          <div class="row"><button type="button" class="btn pri big go">${U.icon('play')}Начать тренировку · ${size}</button>
          ${L.due.length ? `<button type="button" class="btn ghost go-due">Только повторение</button>` : ''}</div>
        </div>
        <div class="sheet pad map-card">
          <div class="sec-row"><h2>Карта слов <small>${U.nf(S.vocab.size, U.WORDS)}</small></h2><a class="btn ghost sm" href="#words">Все слова ${U.icon('chevron')}</a></div>
          ${S.vocab.size ? mosaic(L, now) : '<p class="muted">Здесь появятся твои слова: свежие — тёмные, забывающиеся — красные.</p>'}
        </div>
      </section>
      <section>
        <h2 class="sec-h">Что потренировать</h2>
        ${
          sug.length
            ? `<div class="sug-grid">${sug
                .map(
                  (s, i) => `<article class="sheet sug" data-i="${i}"><h3>${U.icon(s.ic)}${U.esc(s.t)}</h3><p>${U.esc(s.d)}</p>
                  ${s.ws ? `<div class="sug-w">${s.ws.slice(0, 5).map((v) => UI.wordChip(v)).join('')}</div>` : ''}
                  <button type="button" class="btn ind sm sug-go">${U.esc(s.b)}${U.icon('arrow')}</button></article>`
                )
                .join('')}</div>`
            : `<div class="sheet pad">${S.vocab.size ? UI.empty('Всё под контролем', 'Нет ни ошибок, ни забытых слов. Добавь новые слова или поговори с Claude.', '<a class="btn ghost" href="#words">Добавить слова</a><a class="btn ghost" href="#talk">Разговор</a>') : UI.empty('Пока пусто', 'Добавь слова, которые ты выучил, — из базы или свои.', '<a class="btn pri" href="#words">Добавить слова</a>')}</div>`
        }
      </section>
      <section class="home-grid">
        <div class="sheet pad"><div class="sec-row"><h2>Неделя</h2><a class="btn ghost sm" href="#stats">Статистика ${U.icon('chevron')}</a></div>${weekStrip()}</div>
        <div class="side-col">
          <a class="sheet link-card" href="#dialogs">${U.icon('dialog')}<span><b>Диалоги</b><small>${U.nf(A.D.dialogs.length, ['сценка', 'сценки', 'сценок'])}: друзья, офис, клиенты</small></span>${U.icon('chevron')}</a>
          <a class="sheet link-card" href="#talk">${U.icon('chat')}<span><b>Разговор с Claude</b><small>${A.AI.ok ? 'Переписка, фото, письмо' : 'Работает на странице в Claude'}</small></span>${U.icon('chevron')}</a>
          <a class="sheet link-card" href="#practice">${U.icon('target')}<span><b>Все режимы</b><small>Девять видов упражнений</small></span>${U.icon('chevron')}</a>
        </div>
      </section>`;

    U.$('.go', el).addEventListener('click', () => UI.startSession({ mode: 'auto' }));
    const gd = U.$('.go-due', el);
    if (gd) gd.addEventListener('click', () => UI.startSession({ mode: 'auto', focus: 'due' }));
    U.$$('.sug', el).forEach((card) => {
      const s = sug[Number(card.dataset.i)];
      U.$('.sug-go', card).addEventListener('click', () => {
        if (s.k === 'reg') UI.startSession({ mode: 'auto', regs: [s.reg] });
        else UI.startSession({ mode: 'auto', focus: s.k });
      });
    });
  }

  A.V.today = {
    nav: 'today',
    render(el, ctx) {
      render(el);
      const re = () => render(el);
      ctx.on('vocab', re);
      ctx.on('demo', re);
      ctx.on('caps', re);
      ctx.on('profiles', () => {
        const h = U.$('.home-h h1', el);
        if (h) h.innerHTML = helloHtml();
      });
    },
  };
})();
