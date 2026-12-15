(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const JP = A.JP;
  const UI = A.UI;

  const st = { period: 30, ety: '', erg: '', eshown: 30 };
  const PERIODS = [
    { k: 7, ru: '7 дней' },
    { k: 30, ru: '30 дней' },
    { k: 90, ru: '90 дней' },
    { k: 0, ru: 'всё время' },
  ];
  const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const DAYKEY = /^\d{4}-\d{2}-\d{2}$/;
  let offResize = null;

  const nice = (v) => {
    if (v <= 4) return 4;
    if (v <= 6) return 6;
    if (v <= 10) return 10;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 2, 3, 4, 5, 6, 8, 10]) if (v <= m * p) return m * p;
    return 10 * p;
  };
  const num = (x) => (Number.isFinite(+x) ? +x : 0);
  const fmt = (n) => Math.round(num(n)).toLocaleString('ru-RU');
  const accOf = (d) => (num(d.n) ? (num(d.ok) + num(d.cl) * 0.5) / num(d.n) : null);
  const validDays = () => Array.from(A.S.days.values()).filter((d) => d && DAYKEY.test(d.date));
  const daysSince = (sinceKey) => validDays().filter((d) => !sinceKey || d.date >= sinceKey);
  const sumDays = (list) => {
    const t = { n: 0, ok: 0, cl: 0, bad: 0 };
    list.forEach((d) => {
      t.n += num(d.n);
      t.ok += num(d.ok);
      t.cl += num(d.cl);
      t.bad += num(d.bad);
    });
    return t;
  };
  const sinceKey = (p) => (p ? U.addDays(U.today(), -(p - 1)) : '');
  const tableView = (title, head, rows) =>
    `<details class="tview"><summary>${U.icon('list')}Таблица<span class="sr">: ${U.esc(title)}</span></summary><div class="tv-wrap"><table><caption class="sr">${U.esc(title)}</caption><thead><tr>${head.map((h) => `<th scope="col">${U.esc(h)}</th>`).join('')}</tr></thead><tbody>${rows
      .map((r) => `<tr>${r.map((c, i) => (i ? `<td>${U.esc(c)}</td>` : `<th scope="row">${U.esc(c)}</th>`)).join('')}</tr>`)
      .join('')}</tbody></table></div></details>`;

  function buckets(period) {
    const today = U.today();
    const days = A.S.days;
    const out = [];
    const span = (() => {
      if (period) return period;
      let first = today;
      days.forEach((d) => {
        if (num(d.n) && DAYKEY.test(d.date) && d.date < first) first = d.date;
      });
      return Math.round((U.parseDay(today) - U.parseDay(first)) / U.DAY) + 1;
    })();
    const add = (from, to, label, long) => {
      const list = [];
      for (let k = from; k <= to; k = U.addDays(k, 1)) if (days.get(k)) list.push(days.get(k));
      out.push(Object.assign(sumDays(list), { from, to, label, long }));
    };
    if (span <= 31) {
      const n = Math.max(period || span, 7);
      for (let i = n - 1; i >= 0; i--) {
        const k = U.addDays(today, -i);
        add(k, k, U.dateShort(k), U.dateLong(U.parseDay(k)));
      }
      return { unit: 'day', list: out };
    }
    if (span <= 26 * 7) {
      const weeks = Math.ceil(span / 7);
      for (let i = weeks - 1; i >= 0; i--) {
        const to = U.addDays(today, -7 * i);
        const from = U.addDays(to, -6);
        add(from, to, U.dateShort(from), `${U.dateShort(from)} – ${U.dateShort(to)}`);
      }
      return { unit: 'week', list: out };
    }
    const end = U.parseDay(today);
    const months = Math.min(24, Math.ceil(span / 30.4) + 1);
    for (let i = months - 1; i >= 0; i--) {
      const d0 = new Date(end.getFullYear(), end.getMonth() - i, 1);
      const d1 = new Date(end.getFullYear(), end.getMonth() - i + 1, 0);
      const from = U.dayKey(d0);
      const to = U.dayKey(d1 > end ? end : d1);
      add(from, to, `${MONTHS[d0.getMonth()]}`, `${MONTHS[d0.getMonth()]} ${d0.getFullYear()}`);
    }
    return { unit: 'month', list: out };
  }

  const tickSet = (n, maxT) => {
    let t = Math.max(2, Math.min(n, maxT));
    for (let k = t; k > 2 && k >= t - 2; k--) {
      if ((n - 1) % (k - 1) === 0) {
        t = k;
        break;
      }
    }
    const step = (n - 1) / Math.max(1, t - 1);
    return new Set(Array.from({ length: Math.min(n, t) }, (_, i) => Math.round(i * step)));
  };
  function fitX(root) {
    const x = U.$('.cc-x', root);
    if (!x) return;
    const spans = Array.from(x.children);
    const n = spans.length;
    const box = spans.map((s) => {
      const r = document.createRange();
      r.selectNodeContents(s);
      return r.getBoundingClientRect();
    });
    const fits = (set) => {
      const idx = Array.from(set).sort((a, b) => a - b);
      return idx.every((i, j) => !j || box[i].left - box[idx[j - 1]].right >= 8);
    };
    let on = tickSet(n, 2);
    for (let t = Math.min(7, n); t > 2; t--) {
      const cand = tickSet(n, t);
      if (fits(cand)) {
        on = cand;
        break;
      }
    }
    spans.forEach((s, i) => s.classList.toggle('hid', !on.has(i)));
  }

  function rove(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const cols = U.$$('.cc-col', e.currentTarget);
    const i = cols.indexOf(e.target);
    if (i < 0) return;
    e.preventDefault();
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? cols.length - 1 : U.clamp(i + (e.key === 'ArrowLeft' ? -1 : 1), 0, cols.length - 1);
    cols.forEach((c, k) => (c.tabIndex = k === j ? 0 : -1));
    cols[j].focus();
  }

  function columns(period) {
    const B = buckets(period);
    const list = B.list;
    const max = nice(Math.max(1, ...list.map((b) => b.n)));
    const top = list.reduce((m, b, i) => (b.n > (list[m] || { n: -1 }).n ? i : m), 0);
    const tickIdx = tickSet(list.length, 6);
    const unitRu = B.unit === 'day' ? 'по дням' : B.unit === 'week' ? 'по неделям' : 'по месяцам';
    const cols = list
      .map((b, i) => {
        const h = (b.n / max) * 100;
        const a = accOf(b);
        const tip = b.n ? `${b.n} ${U.plural(b.n, ['ответ', 'ответа', 'ответов'])} · точность ${U.pct(a)}\n${b.long}\n◯ ${b.ok} · △ ${b.cl} · ✕ ${b.bad}` : `Нет ответов\n${b.long}`;
        const seg = (cls, v) => (v ? `<i class="${cls}" style="flex-grow:${v}"></i>` : '');
        return `<div class="cc-col" role="img" tabindex="${i === list.length - 1 ? 0 : -1}" data-tip="${U.esc(tip)}" aria-label="${U.esc(tip.replace(/\n/g, ', '))}">
          ${i === top && b.n ? `<b class="cc-lab" style="bottom:${h.toFixed(1)}%">${fmt(b.n)}</b>` : ''}
          <div class="cc-stack" style="height:${h.toFixed(2)}%">${seg('s-ok', b.ok)}${seg('s-cl', b.cl)}${seg('s-bad', b.bad)}</div></div>`;
      })
      .join('');
    const xl = list.map((b, i) => `<span${tickIdx.has(i) ? '' : ' class="hid"'}>${U.esc(b.label)}</span>`).join('');
    const half = (max / 2).toLocaleString('ru-RU', { maximumFractionDigits: 1 });
    return `<div class="cchart" style="--n:${list.length}">
        <div class="cc-y" aria-hidden="true"><span style="bottom:100%">${fmt(max)}</span><span style="bottom:50%">${half}</span><span style="bottom:0">0</span></div>
        <div class="cc-plot"><span class="cc-gl" style="bottom:100%"></span><span class="cc-gl" style="bottom:50%"></span><span class="cc-gl base" style="bottom:0"></span>
          <div class="cc-cols" role="group" aria-label="${U.esc(`Ответы ${unitRu}. Стрелки влево и вправо переходят между столбцами`)}">${cols}</div></div>
        <div class="cc-x" aria-hidden="true">${xl}</div>
      </div>
      <div class="legend"><span><i class="sw s-ok"></i>◯ верно</span><span><i class="sw s-cl"></i>△ почти</span><span><i class="sw s-bad"></i>✕ ошибка</span><span class="muted">${unitRu}</span></div>
      ${tableView(
        'Ответы ' + unitRu,
        ['Период', 'Ответов', '◯', '△', '✕', 'Точность'],
        list.filter((b) => b.n).reverse().map((b) => [b.long, String(b.n), String(b.ok), String(b.cl), String(b.bad), U.pct(accOf(b))])
      )}`;
  }

  function heatmap() {
    const S = A.S;
    const goal = Math.max(1, num(S.prefs.goal) || 30);
    const today = U.parseDay(U.today());
    const dow = (today.getDay() + 6) % 7;
    const start = U.addDays(U.today(), -dow - 25 * 7);
    const step = (n) => (!n ? 0 : n < goal * 0.34 ? 1 : n < goal * 0.67 ? 2 : n < goal ? 3 : n < goal * 1.5 ? 4 : 5);
    const mAt = (w) => U.parseDay(U.addDays(start, w * 7)).getMonth();
    let cells = '';
    let months = '';
    let prevM = -1;
    const weeks = [];
    for (let w = 0; w < 26; w++) {
      const wk = { from: U.addDays(start, w * 7), n: 0, ok: 0, cl: 0, act: 0 };
      const m = mAt(w);
      const show = w === 0 ? mAt(1) === m && mAt(2) === m && mAt(3) === m : m !== prevM;
      months += `<span>${show ? MONTHS[m] : ''}</span>`;
      prevM = m;
      for (let d = 0; d < 7; d++) {
        const k = U.addDays(start, w * 7 + d);
        if (k > U.today()) {
          cells += '<i class="hc out"></i>';
          continue;
        }
        const day = S.days.get(k);
        const n = num(day && day.n);
        if (n) {
          wk.n += n;
          wk.ok += num(day.ok);
          wk.cl += num(day.cl);
          wk.act++;
        }
        const tip = n ? `${n} ${U.plural(n, ['ответ', 'ответа', 'ответов'])}\n${U.dateLong(U.parseDay(k))}\nточность ${U.pct(accOf(day))}` : `Нет ответов\n${U.dateLong(U.parseDay(k))}`;
        cells += `<i class="hc h${step(n)}${k === U.today() ? ' now' : ''}" data-tip="${U.esc(tip)}"></i>`;
      }
      weeks.push(wk);
    }
    return `<div class="heat"><div class="hm-m">${months}</div><div class="hm-wrap"><div class="hm-d"><span>пн</span><span></span><span>ср</span><span></span><span>пт</span><span></span><span></span></div><div class="hm-grid">${cells}</div></div></div>
      <div class="legend"><span class="muted">меньше</span>${[0, 1, 2, 3, 4, 5].map((i) => `<i class="hc h${i}"></i>`).join('')}<span class="muted">больше · цель дня ${goal}</span></div>
      ${tableView(
        'Активность по неделям',
        ['Неделя с', 'Ответов', 'Активных дней', 'Точность'],
        weeks.filter((w) => w.n).reverse().map((w) => [U.dateShort(w.from), String(w.n), String(w.act), U.pct((w.ok + w.cl * 0.5) / w.n)])
      )}`;
  }

  const meterList = (rows, title) =>
    rows.length
      ? `<ul class="mlist">${rows
          .map(
            (r) => `<li><span class="ml-n">${r.name}<small>${U.esc(r.sub)}</small></span><span class="mbar" aria-hidden="true" data-tip="${U.esc(r.tip)}"><i style="width:${Math.round(U.clamp(num(r.v), 0, 1) * 100)}%"></i></span><span class="ml-v">${U.pct(r.v)}</span></li>`
          )
          .join('')}</ul>${tableView(title, ['', 'Точность', 'Ответов'], rows.map((r) => [r.plain, U.pct(r.v), String(r.n)]))}`
      : '<p class="muted">Пока нет ответов за этот период.</p>';

  function regRows(list) {
    const tot = Object.create(null);
    list.forEach((d) => Object.keys(d.rg || {}).forEach((g) => {
      const t = tot[g] || (tot[g] = [0, 0]);
      t[0] += num((d.rg[g] || [])[0]);
      t[1] += num((d.rg[g] || [])[1]);
    }));
    return JP.REGS.filter((g) => tot[g] && tot[g][1]).map((g) => ({
      name: JP.regBadge(g),
      plain: JP.REG[g].ru,
      sub: `${JP.REG[g].hint} · ${tot[g][1]} ${U.plural(tot[g][1], ['ответ', 'ответа', 'ответов'])}`,
      v: tot[g][0] / tot[g][1],
      n: tot[g][1],
      tip: `${U.pct(tot[g][0] / tot[g][1])} верно\n${JP.REG[g].ru} (${JP.REG[g].jp})\n${tot[g][1]} ${U.plural(tot[g][1], ['ответ', 'ответа', 'ответов'])}`,
    }));
  }
  function typeRows(list) {
    const tot = Object.create(null);
    list.forEach((d) => Object.keys(d.ty || {}).forEach((t) => {
      const x = tot[t] || (tot[t] = [0, 0]);
      x[0] += num((d.ty[t] || [])[0]);
      x[1] += num((d.ty[t] || [])[1]);
    }));
    return Object.keys(tot)
      .filter((t) => tot[t][1])
      .sort((a, b) => tot[b][1] - tot[a][1])
      .map((t) => ({
        name: `<span class="ty-n">${U.esc(UI.typeName(t))}</span>`,
        plain: UI.typeName(t),
        sub: `${tot[t][1]} ${U.plural(tot[t][1], ['ответ', 'ответа', 'ответов'])}${A.SRS.ACTIVE.has(t) ? ' · сам пишешь' : ' · узнаёшь'}`,
        v: tot[t][0] / tot[t][1],
        n: tot[t][1],
        tip: `${U.pct(tot[t][0] / tot[t][1])} верно\n${UI.typeName(t)}\n${tot[t][1]} ${U.plural(tot[t][1], ['ответ', 'ответа', 'ответов'])}`,
      }));
  }

  function levelsBar() {
    const S = A.S;
    const now = Date.now();
    const cnt = [0, 0, 0, 0, 0];
    S.vocab.forEach((v) => cnt[A.SRS.level(v, now)]++);
    const total = U.sum(cnt) || 1;
    const blocks = cnt
      .map((c, i) => {
        if (!c) return '';
        const share = c / total;
        const tip = `${c} ${U.plural(c, U.WORDS)} · ${U.pct(share)}\n${A.SRS.LEVELS[i].ru}`;
        return `<span class="seg-b lv${i}" style="flex:${c} 1 0%" data-tip="${U.esc(tip)}">${share >= 0.09 ? `<em>${U.pct(share)}</em>` : ''}</span>`;
      })
      .join('');
    const said = A.SRS.LEVELS.map((l, i) => (cnt[i] ? `${l.ru}: ${U.nf(cnt[i], U.WORDS)} (${U.pct(cnt[i] / total)})` : '')).filter(Boolean).join(', ');
    return `<div class="segbar" role="img" aria-label="${U.esc('Слова по уровням. ' + said)}">${blocks}</div>
      <div class="legend">${A.SRS.LEVELS.map((l, i) => `<span><i class="sw lv${i}"></i>${U.esc(l.ru)}</span>`).join('')}</div>
      ${tableView('Слова по уровням', ['Уровень', 'Слов', 'Доля'], A.SRS.LEVELS.map((l, i) => [l.ru, String(cnt[i]), U.pct(cnt[i] / total)]))}`;
  }

  function pvsA() {
    const p = [0, 0];
    const a = [0, 0];
    A.S.vocab.forEach((v) => {
      if (!v.st) return;
      const sp = v.st.p || [];
      const sa = v.st.a || [];
      p[0] += num(sp[0]);
      p[1] += num(sp[1]);
      a[0] += num(sa[0]);
      a[1] += num(sa[1]);
    });
    const row = (name, sub, pair) =>
      pair[1]
        ? { name: `<b>${name}</b>`, plain: name, sub, v: pair[0] / pair[1], n: pair[1], tip: `${U.pct(pair[0] / pair[1])} верно\n${name}\n${pair[1]} ${U.plural(pair[1], ['ответ', 'ответа', 'ответов'])}` }
        : null;
    return [row('Узнаёшь', 'выбор, картинки, тексты, диалоги', p), row('Используешь сам', 'впиши, собери, на слух, перевод, разговор', a)].filter(Boolean);
  }

  const wordRow = (v, metric) => {
    const info = A.D.info(v.id) || v;
    return `<li><button type="button" class="lrow" data-open-word="${U.esc(v.id)}"><span class="jp">${U.esc(info.w)}</span><span class="m">${U.esc(info.m)}</span><span class="v">${metric}</span></button></li>`;
  };

  function render(el) {
    const S = A.S;
    const SRS = A.SRS;
    const now = Date.now();
    const L = SRS.lists(S.vocab, S.days, now);
    const t30 = sumDays(daysSince(sinceKey(30)));
    const prev = sumDays(validDays().filter((d) => d.date >= U.addDays(U.today(), -59) && d.date < sinceKey(30)));
    const all = sumDays(validDays());
    const a30 = accOf(t30);
    const ap = accOf(prev);
    const delta = a30 != null && ap != null && prev.n >= 10 && t30.n >= 10 ? Math.round((a30 - ap) * 100) : null;
    const active = validDays().filter((d) => num(d.n)).length;
    const strong = L.all.filter((v) => SRS.level(v, now) >= 3).length;
    const pList = daysSince(sinceKey(st.period));
    const regs = regRows(pList);
    const types = typeRows(pList);
    const weakR = regs.filter((r) => r.n >= 6).sort((a, b) => a.v - b.v)[0];
    const weakT = types.filter((r) => r.n >= 6).sort((a, b) => a.v - b.v)[0];

    const errs = [];
    pList.forEach((d) => (Array.isArray(d.err) ? d.err : []).forEach((e) => {
      if (e && typeof e === 'object') errs.push(Object.assign({}, e, { date: d.date }));
    }));
    errs.sort((a, b) => num(b.ts) - num(a.ts));
    const eTypes = U.uniq(errs.map((e) => e.ty)).filter((t) => t && typeof t === 'string');
    const eRegs = U.uniq(errs.map((e) => e.rg)).filter((g) => JP.REGS.includes(g));
    if (st.ety && !eTypes.includes(st.ety)) st.ety = '';
    if (st.erg && !eRegs.includes(st.erg)) st.erg = '';
    const errF = errs.filter((e) => (!st.ety || e.ty === st.ety) && (!st.erg || e.rg === st.erg));
    const errIds = U.uniq(errF.map((e) => e.id).filter((id) => id && S.vocab.has(id)));

    const insights = [];
    if (weakR && weakR.v < 0.85) insights.push({ t: `Слабее всего стиль «${weakR.plain}»: ${U.pct(weakR.v)} верных`, b: 'Тренировать этот стиль', act: { mode: 'auto', regs: [JP.REGS.find((g) => JP.REG[g].ru === weakR.plain)] } });
    if (weakT && weakT.v < 0.8) insights.push({ t: `Труднее всего упражнение «${weakT.plain}»: ${U.pct(weakT.v)}`, b: 'Потренировать его', act: A.EX.TYPES[Object.keys(A.EX.TYPES).find((k) => A.EX.TYPES[k].ru === weakT.plain)] ? { mode: Object.keys(A.EX.TYPES).find((k) => A.EX.TYPES[k].ru === weakT.plain) } : null });
    if (L.passive.length) insights.push({ t: `Окаменевает ${U.nf(L.passive.length, U.WORDS)}: узнаёшь, но сам не используешь`, b: 'Разморозить', act: { mode: 'auto', focus: 'passive' } });
    if (L.cold.length) insights.push({ t: `Забываются или не закрепились: ${U.nf(L.cold.length, U.WORDS)}`, b: 'Освежить', act: { mode: 'auto', focus: 'cold' } });

    el.innerHTML = `
      <header class="page-h"><p class="kicker">統計 · tōkei</p><h1>Статистика</h1>
        <p class="lead">Какие слова ты используешь уверенно, где ошибаешься и что пора потренировать.</p></header>
      ${S.demo ? '<section class="demo-banner"><div><b>Статистика примера.</b> Цифры придуманы, чтобы показать, как всё выглядит. С первым своим словом начнётся твоя настоящая статистика.</div><a class="btn pri" href="#words">Добавить свои слова</a></section>' : ''}
      <section class="kpis">
        <div class="kpi"><span class="k-l">Слов в словаре</span><b class="k-v">${fmt(S.vocab.size)}</b><span class="k-s">новых: ${L.newW.length}</span></div>
        <div class="kpi"><span class="k-l">Используешь уверенно</span><b class="k-v">${fmt(strong)}</b><span class="k-s">${S.vocab.size ? U.pct(strong / S.vocab.size) + ' словаря' : '—'}</span></div>
        <div class="kpi"><span class="k-l">Точность за 30 дней</span><b class="k-v">${a30 == null ? '—' : U.pct(a30)}</b><span class="k-s">${delta == null ? `${fmt(t30.n)} ${U.plural(t30.n, ['ответ', 'ответа', 'ответов'])}` : delta === 0 ? '<span class="delta">= 0 п.п.</span> к прошлым 30 дням' : `<span class="delta ${delta > 0 ? 'up' : 'down'}">${delta > 0 ? '▲' : '▼'} ${Math.abs(delta)} п.п.</span> к прошлым 30 дням`}</span></div>
        <div class="kpi"><span class="k-l">Дней подряд</span><b class="k-v">${UI.streak()}</b><span class="k-s">активных дней: ${active}</span></div>
        <div class="kpi"><span class="k-l">Ответов всего</span><b class="k-v">${fmt(all.n)}</b><span class="k-s">◯ ${fmt(all.ok)} · △ ${fmt(all.cl)} · ✕ ${fmt(all.bad)}</span></div>
      </section>
      ${
        insights.length
          ? `<section class="sheet pad insights"><h2>${U.icon('bulb')}Что потренировать</h2><ul>${insights.map((x, i) => `<li><span>${U.esc(x.t)}</span>${x.act ? `<button type="button" class="btn ind sm ins" data-i="${i}">${U.esc(x.b)}${U.icon('arrow')}</button>` : ''}</li>`).join('')}</ul></section>`
          : ''
      }
      <section class="sheet pad"><h2>Активность <small>за полгода</small></h2>${heatmap()}</section>
      <div class="filter-row" role="group" aria-label="Период"><span class="opt-l">Период</span><div class="seg">${PERIODS.map((p) => `<button type="button" data-p="${p.k}" aria-pressed="${st.period === p.k}">${U.esc(p.ru)}</button>`).join('')}</div></div>
      <section class="sheet pad"><h2>Ответы и точность</h2>${columns(st.period)}</section>
      <section class="grid2">
        <div class="sheet pad"><h2>Стиль речи</h2><p class="muted">Насколько точно ты попадаешь в нужный стиль: с друзьями, вежливо, на работе.</p>${meterList(regs, 'Точность по стилю речи')}</div>
        <div class="sheet pad"><h2>Упражнения</h2>${meterList(types, 'Точность по упражнениям')}</div>
      </section>
      <section class="grid2">
        <div class="sheet pad"><h2>Узнаёшь или используешь</h2><p class="muted">Если узнаёшь слово, но не можешь сам его вставить или перевести, знание «окаменевает». Разрыв между полосами и есть то, что стоит тренировать.</p>${meterList(pvsA(), 'Узнавание и употребление')}</div>
        <div class="sheet pad"><h2>Уровни слов <small>${U.nf(S.vocab.size, U.WORDS)}</small></h2>${S.vocab.size ? levelsBar() : '<p class="muted">Слов пока нет.</p>'}</div>
      </section>
      <section class="grid2 lists">
        <div class="sheet pad"><div class="sec-row"><h2>Лучше всего используешь</h2></div>
          ${L.best.length ? `<ol class="llist">${L.best.slice(0, 10).map((v) => wordRow(v, `${UI.meter(SRS.level(v, now))} ${SRS.strength(v, now)}%`)).join('')}</ol>` : '<p class="muted">Появится после нескольких тренировок.</p>'}</div>
        <div class="sheet pad"><div class="sec-row"><h2>Больше всего ошибок</h2>${L.worst.length ? `<button type="button" class="btn ind sm tr-worst">Тренировать</button>` : ''}</div>
          ${L.worst.length ? `<ol class="llist">${L.worst.slice(0, 10).map((v) => wordRow(v, `✕ ${fmt(v.st.bad)} △ ${fmt(v.st.cl)} <small>${U.pct(SRS.errRate(v))}</small>`)).join('')}</ol>` : '<p class="muted">Ошибок пока нет.</p>'}</div>
        <div class="sheet pad"><div class="sec-row"><h2>Окаменевшие</h2>${L.passive.length ? `<button type="button" class="btn ind sm tr-pas">Разморозить</button>` : ''}</div>
          ${L.passive.length ? `<ol class="llist">${L.passive.slice(0, 10).map((v) => wordRow(v, `узнаёшь ${U.pct(SRS.acc(v.st.p))} · сам ${v.st.a[1] ? U.pct(SRS.acc(v.st.a)) : '—'}`)).join('')}</ol>` : '<p class="muted">Нет: всё, что узнаёшь, ты и используешь.</p>'}</div>
        <div class="sheet pad"><div class="sec-row"><h2>Забываются или не закрепились</h2>${L.cold.length + L.cool.length ? `<button type="button" class="btn ind sm tr-cold">Освежить</button>` : ''}</div>
          ${L.cold.length + L.cool.length ? `<ol class="llist">${L.cold.concat(L.cool).slice(0, 10).map((v) => wordRow(v, `было ${U.esc(U.ago(v.st.last))}`)).join('')}</ol>` : '<p class="muted">Ничего не остывает.</p>'}</div>
      </section>
      <section class="sheet pad journal">
        <div class="sec-row"><h2>Журнал ошибок <small>${errF.length}</small></h2>${errIds.length ? `<button type="button" class="btn ind sm tr-err">Тренировать эти слова (${errIds.length})</button>` : ''}</div>
        <div class="row">
          <select class="inp sel e-ty" aria-label="Упражнение"><option value="">все упражнения</option>${eTypes.map((t) => `<option value="${U.esc(t)}"${st.ety === t ? ' selected' : ''}>${U.esc(UI.typeName(t))}</option>`).join('')}</select>
          <select class="inp sel e-rg" aria-label="Стиль речи"><option value="">все стили</option>${eRegs.map((g) => `<option value="${U.esc(g)}"${st.erg === g ? ' selected' : ''}>${U.esc(JP.REG[g].ru)}</option>`).join('')}</select>
        </div>
        ${
          errF.length
            ? `<ul class="errs">${errF
                .slice(0, st.eshown)
                .map(
                  (e) => `<li class="g${e.g === 2 ? 2 : e.g === 1 ? 1 : 0}"><span class="gl">${UI.glyph(e.g)}</span><div class="e-main">
                  <p class="e-h">${e.w ? `<b class="jp">${U.esc(e.w)}</b>` : ''}<span class="muted">${U.esc(UI.typeName(e.ty))} · ${U.esc(U.dateShort(e.date))}</span>${JP.REGS.includes(e.rg) ? JP.regBadge(e.rg) : ''}</p>
                  ${e.q ? `<p class="jp e-q">${U.esc(e.q)}</p>` : ''}
                  ${e.c ? `<p class="e-a">${e.a ? `<s class="jp">${U.esc(e.a)}</s> → ` : ''}<b class="jp">${U.esc(e.c)}</b></p>` : ''}</div>
                  ${e.id && S.vocab.has(e.id) ? `<button type="button" class="btn ghost sm" data-open-word="${U.esc(e.id)}" aria-label="Карточка слова">${U.icon('chevron')}</button>` : ''}</li>`
                )
                .join('')}</ul>${errF.length > st.eshown ? '<div class="row center"><button type="button" class="btn ghost more-e">Показать ещё</button></div>' : ''}`
            : '<p class="muted">За этот период ошибок нет.</p>'
        }
      </section>`;

    fitX(el);
    const cc = U.$('.cc-cols', el);
    if (cc) cc.addEventListener('keydown', rove);
    const re = (sel) => {
      render(el);
      const t = U.$(sel, el);
      if (t) t.focus();
    };
    U.$$('[data-p]', el).forEach((b) => b.addEventListener('click', () => {
      st.period = Number(b.dataset.p);
      st.eshown = 30;
      re(`[data-p="${st.period}"]`);
    }));
    U.$$('.ins', el).forEach((b) => b.addEventListener('click', () => UI.startSession(insights[Number(b.dataset.i)].act)));
    const on = (sel, fn) => {
      const b = U.$(sel, el);
      if (b) b.addEventListener('click', fn);
    };
    on('.tr-worst', () => UI.startSession({ mode: 'auto', ids: L.worst.slice(0, 15).map((v) => v.id), size: 15 }));
    on('.tr-pas', () => UI.startSession({ mode: 'auto', focus: 'passive' }));
    on('.tr-cold', () => UI.startSession({ mode: 'auto', focus: 'cold' }));
    on('.tr-err', () => UI.startSession({ mode: 'auto', ids: errIds.slice(0, 20), size: Math.min(20, errIds.length * 2) }));
    on('.more-e', () => {
      const from = st.eshown;
      st.eshown += 40;
      render(el);
      const li = U.$$('.errs > li', el)[from];
      if (li) {
        li.tabIndex = -1;
        li.focus();
      }
    });
    U.$('.e-ty', el).addEventListener('change', (e) => {
      st.ety = e.target.value;
      re('.e-ty');
    });
    U.$('.e-rg', el).addEventListener('change', (e) => {
      st.erg = e.target.value;
      re('.e-rg');
    });
  }

  A.V.stats = {
    nav: 'stats',
    render(el, ctx) {
      render(el);
      ctx.on('vocab', () => render(el));
      ctx.on('demo', () => render(el));
      if (offResize) offResize();
      const refit = U.debounce(() => fitX(el), 120);
      if (window.ResizeObserver) {
        let lastW = -1;
        const ro = new ResizeObserver((entries) => {
          const w = Math.round(entries[entries.length - 1].contentRect.width);
          if (w === lastW) return;
          lastW = w;
          refit();
        });
        ro.observe(el);
        offResize = () => {
          ro.disconnect();
          refit.cancel();
        };
      } else {
        window.addEventListener('resize', refit);
        offResize = () => {
          window.removeEventListener('resize', refit);
          refit.cancel();
        };
      }
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => el.isConnected && fitX(el));
    },
    leave() {
      UI.hideTip();
      if (offResize) offResize();
      offResize = null;
    },
  };
})();
