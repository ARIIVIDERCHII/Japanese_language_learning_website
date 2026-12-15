(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const JP = A.JP;
  const UI = A.UI;

  const st = { tab: 'find', q: '', filter: 'all', sort: 'need', shown: 60, mq: '', bulk: '', custom: null };
  let el = null;
  let lookCtl = null;
  let bulkCtl = null;
  let bulkSync = null;
  const bg = new Set();
  const LOOK_MAX = 40;
  const GEN_MAX = 8;

  const FILTERS = [
    { k: 'all', ru: 'Все' },
    { k: 'new', ru: 'Новые' },
    { k: 'l1', ru: 'Знакомлюсь' },
    { k: 'l2', ru: 'Узнаю' },
    { k: 'l3', ru: 'Использую' },
    { k: 'l4', ru: 'Свободно' },
    { k: 'passive', ru: 'Окаменевшие' },
    { k: 'cold', ru: 'Забываются' },
    { k: 'own', ru: 'Свои' },
  ];
  const SORTS = [
    { k: 'need', ru: 'что тренировать' },
    { k: 'recent', ru: 'недавно добавленные' },
    { k: 'strong', ru: 'самые сильные' },
    { k: 'errors', ru: 'больше ошибок' },
    { k: 'abc', ru: 'по чтению' },
  ];

  const CYR = /[а-яё]/i;
  const ROMA = /^[a-z' -]+$/i;
  const SEP = /\t|\s+[-—–ー〜~]\s+|\s*[—–:=→⇒]\s*|\s+-\s*|\s+[ー〜~]\s*(?=[а-яё])|[〜~]\s*(?=[а-яё])/i;
  const PAREN_RU = /^([^()а-яё]+(?:\([぀-ヿ]+\))?)\(([^()]*[а-яё][^()]*)\)$/i;
  const RU_PAREN = /^([^()]*[а-яё][^()]*?)\(([^()а-яё]*[぀-ヿ㐀-鿿々〆][^()а-яё]*)\)$/i;
  const JA_RU = /^([^\sа-яё]*[぀-ヿ㐀-鿿々〆)a-z'])([\s,、;；\-–—~〜\/]*)([а-яё].*)$/i;
  const RU_JA = /^([а-яё][^぀-ヿ㐀-鿿々〆]*?)[\s,、;；\-–—~〜\/:=]*([぀-ヿ㐀-鿿々〆]\S*|[a-z'][a-z'-]*)$/i;
  const JA_READ_RU = /^(\S*[㐀-鿿々〆]\S*\s+(?:[぀-ヿ]+|[a-z']+))[\s,、;；\-–—~〜\/]+([а-яё].*)$/i;

  const romaKana = (s) => {
    s = String(s).toLowerCase();
    if (/[lx]/.test(s)) return '';
    const k = JP.toHira(JP.roma(s, true)).replace(/[\s']/g, '');
    return !k || /[a-z]/.test(k) || /^[ぁぃぅぇぉゃゅょゎんー]/.test(k) ? '' : k;
  };

  function cleanLine(raw) {
    return String(raw)
      .replace(/^\s*[①-⑳]\s*/, '')
      .normalize('NFKC')
      .replace(/[\[【〔]/g, '(')
      .replace(/[\]】〕]/g, ')')
      .replace(/[「」『』]/g, '')
      .trim()
      .replace(/^(?:\(?\d{1,3}[.)、:]|\d{1,3}(?=\s))\s*/, '')
      .replace(/^[•·・*●○◦■□▪▫◆◇►▶✓✔\-–—]+\s*/, '')
      .replace(/\s+\(/g, '(')
      .trim();
  }

  function withReading(s) {
    const m = s.match(/^(\S*[㐀-鿿々〆]\S*)\s+([぀-ヿ]+|[a-z']+)$/i);
    if (!m) return s;
    const D = A.D;
    const kana = JP.isKana(m[2]) ? JP.toHira(m[2]) : romaKana(m[2]);
    const hit = D.byW.get(m[1]) || D.altW.get(m[1]);
    const oku = (m[1].match(/[぀-ゟ]+$/) || [''])[0];
    const ok = kana && (hit ? JP.toHira(hit.r) === kana : kana.endsWith(oku) && !D.byW.has(m[2]) && !D.altW.has(m[2]));
    return ok ? `${m[1]}(${m[2]})` : s;
  }

  function splitLine(line) {
    let left;
    let mean;
    let m = line.match(SEP);
    if (m && m.index > 0) {
      left = line.slice(0, m.index).trim();
      mean = line.slice(m.index + m[0].length).trim();
    } else if ((m = line.match(JA_READ_RU)) && withReading(m[1]) !== m[1]) {
      left = m[1];
      mean = m[2].trim();
    } else if ((m = line.match(PAREN_RU))) {
      left = m[1].trim();
      mean = m[2].trim();
    } else if ((m = line.match(RU_PAREN))) {
      left = m[2].trim();
      mean = m[1].trim();
    } else if ((m = line.match(JA_RU))) {
      left = m[1];
      if (!m[2] && /ー$/.test(left) && !/[ァ-ヺ]ー$/.test(left)) left = left.slice(0, -1);
      mean = m[3].trim();
    } else if ((m = line.match(RU_JA))) {
      left = m[2];
      mean = m[1].trim();
    } else {
      if (withReading(line) !== line) return [{ left: withReading(line), mean: '' }];
      return line
        .split(/[,、;；\s]+/)
        .filter((x) => x && !/^[ー〜~・\-–—]+$/.test(x))
        .map((x) => ({ left: x, mean: '' }));
    }
    if (!JP.hasJa(left) && (JP.hasJa(mean) || (CYR.test(left) && ROMA.test(mean)))) [left, mean] = [mean, left];
    left = withReading(left);
    if (JP.hasKanji(left) && !/[()]/.test(left)) {
      const k = mean.match(/^([぀-ヿ]+)\s*(?:[-—–:=\/,、]|\s)\s*(.*[а-яё].*)$/i);
      if (k && JP.isKana(k[1])) {
        left = `${left}(${k[1]})`;
        mean = k[2].trim();
      }
    }
    const parts = left.split(/\s*[,、;；]\s*/).filter(Boolean);
    if (parts.length > 1) {
      const ms = mean ? mean.split(/\s*[,;]\s*/) : [];
      return parts.map((p, i) => ({ left: p, mean: ms.length === parts.length ? ms[i] : '' }));
    }
    return [{ left, mean }];
  }

  function parseList(text) {
    const out = [];
    String(text || '')
      .split(/\r?\n/)
      .forEach((raw) => {
        const line = cleanLine(raw);
        if (line) splitLine(line).forEach((x) => x.left && out.push(x));
      });
    return out.slice(0, 300);
  }

  function splitReading(left) {
    left = left.replace(/^\((.+)\)$/, '$1').replace(/[。.!！?？]+$/, '');
    let m = left.match(/^(.+?)\s*\(\s*([^()]*?)\s*\)$/);
    if (m) {
      if (JP.isKana(m[2])) return { w: m[1].trim(), r: m[2] };
      return { w: m[1].trim(), r: ROMA.test(m[2]) ? romaKana(m[2]) : '' };
    }
    m = left.match(/^([^/]*[㐀-鿿々][^/]*)\/([぀-ゟ]+)$/);
    if (m) return { w: m[1].trim(), r: m[2] };
    return { w: left, r: '' };
  }

  const STOP = new Set(['для', 'при', 'под', 'над', 'без', 'или', 'про', 'что', 'как', 'это']);
  const stems = (s) =>
    String(s || '')
      .toLowerCase()
      .split(/[^а-яёa-z]+/)
      .filter((t) => t.length > 2 && !STOP.has(t))
      .map((t) => t.slice(0, Math.max(Math.min(4, t.length), t.length - 2)));
  function byMeaning(list, mean) {
    const ss = stems(mean);
    if (!ss.length) return null;
    const sc = list
      .map((x) => {
        const ws = x._m.split(/[^а-яёa-z]+/);
        return { x, n: ss.filter((s) => ws.some((w) => w.startsWith(s))).length };
      })
      .sort((a, b) => b.n - a.n);
    return sc[0].n && sc[1].n < sc[0].n ? sc[0].x : null;
  }
  const readingList = (kana) => A.D.byR.get(kana) || A.D.byR.get(kana + 'です') || [];

  function resolve(item) {
    const D = A.D;
    const sr = splitReading(item.left);
    const w = JP.hasJa(sr.w) ? sr.w.replace(/\s+/g, '') : sr.w.trim().replace(/^[〜~](?=[a-z])/i, '');
    const r = sr.r;
    const mean = item.mean || '';
    let hit = D.byW.get(w) || D.byW.get('〜' + w) || D.altW.get(w);
    let kana = '';
    let roma = false;
    let list = [];
    if (!hit && ROMA.test(w)) {
      kana = romaKana(w);
      if (!kana) return { status: 'skip', src: item.left };
      roma = true;
      const kata = JP.toKata(kana);
      hit = D.byW.get(kana) || D.byW.get('〜' + kana) || D.altW.get(kana) || D.byW.get(kata) || D.altW.get(kata);
      if (!hit) list = readingList(kana);
    } else if (!hit && JP.isKana(w)) {
      kana = w;
      list = readingList(JP.toHira(w));
      hit = list.find((x) => x.w === w);
    }
    if (!hit && list.length) {
      hit = list.length === 1 ? list[0] : byMeaning(list, mean);
      if (!hit) return { status: 'amb', cands: list.slice().sort((a, b) => (b.l || 0) - (a.l || 0)), pick: '', w: kana, r: '', m: mean, src: item.left };
    }
    if (!hit && r) hit = (D.byR.get(JP.toHira(r)) || []).find((x) => x.w.includes(w) || w.includes(x.w));
    if (hit) return { status: 'db', id: hit.id, w: hit.w, r: hit.r, m: hit.m, src: item.left, mean };
    if (roma) return { status: mean ? 'own' : 'none', w: kana, r: kana, m: mean, src: item.left, roma: true, edit: !mean };
    if (!JP.hasJa(w)) return { status: 'skip', src: item.left };
    return { status: mean ? 'own' : 'none', w, r: r || (JP.isKana(w) ? JP.toHira(w) : ''), m: mean, src: item.left, edit: !mean };
  }

  function myList() {
    const S = A.S;
    const SRS = A.SRS;
    const now = Date.now();
    let list = Array.from(S.vocab.values());
    const q = st.mq.trim().toLowerCase();
    if (q) {
      const kana = /[a-z]/.test(q) ? JP.toHira(JP.roma(q, true)) : JP.toHira(q);
      list = list.filter((v) => {
        const i = A.D.info(v.id) || v;
        return i.w.includes(q) || JP.toHira(i.r || '').includes(kana) || String(i.m).toLowerCase().includes(q);
      });
    }
    const f = st.filter;
    if (f === 'new') list = list.filter((v) => SRS.isNew(v));
    else if (/^l\d$/.test(f)) list = list.filter((v) => !SRS.isNew(v) && SRS.level(v, now) === Number(f[1]));
    else if (f === 'passive') list = list.filter((v) => SRS.passive(v));
    else if (f === 'cold') list = list.filter((v) => ['cold', 'cool'].includes(SRS.fresh(v, now)));
    else if (f === 'own') list = list.filter((v) => !A.D.byId.has(v.id));
    const need = (v) => (SRS.isDue(v, now) ? 2 : 0) + SRS.errRate(v) * 2 + (1 - (SRS.R(v, now) == null ? 0.5 : SRS.R(v, now))) + (SRS.passive(v) ? 0.5 : 0);
    const read = (v) => JP.toHira((A.D.info(v.id) || v).r || v.w);
    const sorters = {
      need: (a, b) => need(b) - need(a),
      recent: (a, b) => (b.add || 0) - (a.add || 0),
      strong: (a, b) => SRS.strength(b, now) - SRS.strength(a, now),
      errors: (a, b) => SRS.errRate(b) - SRS.errRate(a) || b.st.bad - a.st.bad,
      abc: (a, b) => read(a).localeCompare(read(b), 'ja'),
    };
    return list.sort(sorters[st.sort] || sorters.need);
  }

  function rowHtml(v, now) {
    const SRS = A.SRS;
    const info = A.D.info(v.id) || v;
    const lvl = SRS.level(v, now);
    const f = SRS.fresh(v, now);
    const st2 = v.st || {};
    const acc = st2.n ? (st2.ok + st2.cl * 0.5) / st2.n : null;
    return `<button type="button" class="wrow" data-open-word="${U.esc(v.id)}">
      <span class="wr-w"><span class="jp w">${U.esc(info.w)}</span>${info.r && info.r !== info.w ? `<span class="jp r">${U.esc(info.r)}</span>` : ''}</span>
      <span class="wr-m">${U.esc(info.m)}${A.D.byId.has(v.id) ? '' : ' <span class="tag">своё</span>'}</span>
      <span class="wr-l">${UI.meter(lvl)}<span>${U.esc(UI.levelName(lvl))}</span></span>
      <span class="wr-f"><i class="dot f-${f}${SRS.passive(v) ? ' pas' : ''}"></i>${U.esc(SRS.passive(v) ? 'окаменевает' : SRS.FRESH[f])}</span>
      <span class="wr-a">${acc == null ? '—' : U.pct(acc)}<small>${st2.n ? st2.n : ''}</small></span>
    </button>`;
  }

  function drawMine() {
    const box = U.$('.mine-list', el);
    if (!box) return;
    const now = Date.now();
    const list = myList();
    const shown = list.slice(0, st.shown);
    U.$('.mine-n', el).textContent = list.length === A.S.vocab.size ? U.nf(list.length, U.WORDS) : `${list.length} из ${A.S.vocab.size}`;
    box.innerHTML = list.length
      ? `<div class="wlist">${shown.map((v) => rowHtml(v, now)).join('')}</div>${list.length > shown.length ? `<div class="row center"><button type="button" class="btn ghost more">Показать ещё ${Math.min(60, list.length - shown.length)}</button></div>` : ''}`
      : A.S.vocab.size
      ? '<p class="muted pad">Ничего не нашлось с такими фильтрами.</p>'
      : UI.empty('Слов пока нет', 'Найди слово в базе выше, вставь список или возьми готовый набор.');
    const more = U.$('.more', box);
    if (more) more.addEventListener('click', () => {
      const n = st.shown;
      st.shown += 60;
      drawMine();
      const row = U.$$('.mine-list .wrow', el)[n];
      if (row) row.focus();
    });
  }

  function addBtnState(b) {
    const has = A.S.vocab.has(b.dataset.id) && !A.S.demo;
    b.disabled = has;
    b.className = `btn sm ${has ? 'ghost' : 'ind'} add-one`;
    b.innerHTML = has ? `${U.icon('check')}в словах` : `${U.icon('plus')}Добавить`;
  }

  function refreshTab() {
    if (!el) return;
    if (st.tab === 'find') U.$$('.results .add-one', el).forEach(addBtnState);
    else if (st.tab === 'bulk') {
      if (bulkSync) bulkSync();
    } else if (st.tab === 'packs') {
      const body = U.$('.tab-body', el);
      if (body) drawPacks(body);
    }
  }

  function drawFind(body) {
    body.innerHTML = `
      <div class="search-row"><span class="search-ic">${U.icon('search')}</span><input class="inp big-inp find-q" type="search" value="${U.esc(st.q)}" placeholder="食べる, たべる, taberu или «есть»" aria-label="Найти слово в базе" autocomplete="off" spellcheck="false"></div>
      <p class="sr find-st" role="status"></p>
      <ul class="results"></ul>
      <div class="custom"></div>`;
    const input = U.$('.find-q', body);
    const res = U.$('.results', body);
    const status = U.$('.find-st', body);
    const draw = () => {
      const q = st.q.trim();
      if (!q) {
        res.innerHTML = `<li class="hint-li">В базе ${U.nf(A.D.words.length, U.WORDS)} с живыми примерами. Ищи кандзи, каной, ромадзи или по-русски.</li>`;
        status.textContent = '';
        return;
      }
      const found = A.D.search(q, 30);
      res.innerHTML = found.length
        ? found
            .map(
              (w) => `<li class="res"><button type="button" class="res-main" data-open-word="${U.esc(w.id)}"><span class="jp w">${U.esc(w.w)}</span>${w.r && w.r !== w.w ? `<span class="jp r">${U.esc(w.r)}</span>` : ''}<span class="m">${U.esc(w.m)}</span><span class="meta">${w.l ? 'N' + w.l : 'вне JLPT'} · ${U.esc(JP.POS[w.p] || '')} · ${U.nf(w.x.length, ['пример', 'примера', 'примеров'])}</span></button>
              <button type="button" class="add-one" data-id="${U.esc(w.id)}"></button></li>`
            )
            .join('')
        : '<li class="hint-li">В базе такого нет — добавь как своё слово ниже.</li>';
      U.$$('.add-one', res).forEach(addBtnState);
      status.textContent = found.length ? `Найдено: ${U.nf(found.length, U.WORDS)}` : 'В базе такого нет';
    };
    input.addEventListener('input', U.debounce(() => {
      st.q = input.value;
      draw();
    }, 120));
    res.addEventListener('click', (e) => {
      const b = e.target.closest('.add-one');
      if (!b) return;
      const w = A.D.byId.get(b.dataset.id);
      if (!w) return;
      if (document.activeElement === b) U.$('.res-main', b.closest('.res')).focus();
      const wasDemo = A.S.demo;
      const r = A.S.addWord(A.D.info(w.id));
      if (wasDemo) U.toast('Пример закрыт — теперь здесь только твои слова');
      else U.toast(r.existed ? 'Уже в твоих словах' : `«${w.w}» добавлено`);
      addBtnState(b);
    });
    draw();
    drawCustom(U.$('.custom', body));
    if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) setTimeout(() => input.focus({ preventScroll: true }), 30);
  }

  function customFrom(q) {
    const ja = JP.hasJa(q);
    const kana = !ja && ROMA.test(q) ? romaKana(q) : '';
    return { w: ja ? q : kana, r: ja ? (JP.isKana(q) ? JP.toHira(q) : '') : kana, m: CYR.test(q) ? q : '', gen: A.AI.ok, busy: false };
  }

  const stopLook = () => {
    if (lookCtl) lookCtl.abort();
    lookCtl = null;
    if (st.custom) st.custom.busy = false;
  };

  function drawCustom(box) {
    const c = st.custom;
    if (!c) {
      box.innerHTML = `<button type="button" class="btn ghost sm open-custom">${U.icon('plus')}Своё слово, которого нет в базе</button>`;
      U.$('.open-custom', box).addEventListener('click', () => {
        st.custom = customFrom(st.q.trim());
        drawCustom(box);
        const f = U.$('form', box);
        (U.$$('.cw, .cm', f).find((i) => !i.value) || U.$('.cw', f)).focus();
      });
      return;
    }
    box.innerHTML = `<form class="custom-form sheet-in" autocomplete="off">
      <h3>Своё слово</h3>
      <div class="grid3">
        <label class="field"><span>Слово</span><input class="inp jp cw" value="${U.esc(c.w)}" placeholder="例: 推し" required></label>
        <label class="field"><span>Чтение (кана)</span><input class="inp jp cr" value="${U.esc(c.r)}" placeholder="おし"></label>
        <label class="field"><span>Перевод</span><input class="inp cm" value="${U.esc(c.m)}" placeholder="любимчик, кумир" required></label>
      </div>
      ${A.AI.ok ? `<label class="check"><input type="checkbox" class="cg"${c.gen ? ' checked' : ''}> Claude сочинит примеры для упражнений</label>` : '<p class="muted">Без примеров это слово попадёт только в разговорные режимы. Примеры может сочинить Claude, когда страница открыта в Claude.</p>'}
      <div class="row">
        ${A.AI.ok ? `<button type="button" class="btn ghost look"${c.busy ? ' disabled' : ''}>${U.icon('spark')}<span>${c.busy ? 'Ищу…' : 'Заполнить с Claude'}</span></button>` : ''}
        <button class="btn pri add-c"${c.busy ? ' disabled' : ''}>${U.icon('plus')}Добавить</button>
        <button type="button" class="btn ghost cancel">Отмена</button>
      </div></form>`;
    const f = U.$('form', box);
    const sync = () => {
      c.w = U.$('.cw', f).value.trim();
      c.r = U.$('.cr', f).value.trim();
      c.m = U.$('.cm', f).value.trim();
      const g = U.$('.cg', f);
      if (g) c.gen = g.checked;
    };
    f.addEventListener('input', sync);
    f.addEventListener('change', sync);
    JP.bindKana(U.$('.cw', f), () => A.S.prefs.kana);
    JP.bindKana(U.$('.cr', f), () => true);
    const close = () => {
      stopLook();
      st.custom = null;
      drawCustom(box);
      U.$('.open-custom', box).focus();
    };
    U.$('.cancel', f).addEventListener('click', close);
    const look = U.$('.look', f);
    const setBusy = (on) => {
      c.busy = on;
      if (look) {
        look.disabled = on;
        U.$('span', look).textContent = on ? 'Ищу…' : 'Заполнить с Claude';
      }
      U.$('.add-c', f).disabled = on;
    };
    if (look)
      look.addEventListener('click', async () => {
        sync();
        const qq = c.w || c.m || st.q.trim();
        if (!qq) return U.toast('Впиши слово или перевод');
        stopLook();
        const ctl = (lookCtl = new AbortController());
        setBusy(true);
        try {
          const r = await A.AI.lookup(qq, ctl.signal);
          if (r && typeof r.w === 'string' && JP.hasJa(r.w) && st.custom === c) {
            c.w = r.w.trim();
            c.r = JP.toHira(String(r.r || ''));
            c.m = String(r.m || c.m);
            c.p = JP.POS[r.p] ? r.p : '';
            U.$('.cw', f).value = c.w;
            U.$('.cr', f).value = c.r;
            U.$('.cm', f).value = c.m;
            const hit = A.D.byW.get(c.w) || A.D.altW.get(c.w);
            if (hit) U.toast(`«${hit.w}» есть в базе — можно добавить его с готовыми примерами`);
          }
        } catch (e) {
          const msg = A.AI.err(e);
          if (msg) U.toast(msg, 'bad');
        }
        if (lookCtl !== ctl) return;
        lookCtl = null;
        setBusy(false);
        if (look.isConnected && document.activeElement === document.body) look.focus();
      });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      sync();
      const w = JP.submitKana(c.w).trim();
      if (!w || !JP.hasJa(w)) return U.toast('Слово нужно написать по-японски');
      const hit = A.D.byW.get(w) || A.D.altW.get(w);
      if (hit) {
        A.S.addWord(A.D.info(hit.id));
        U.toast(`«${hit.w}» добавлено из базы`);
        close();
        return;
      }
      if (!c.m) return U.toast('Добавь перевод');
      const word = { w, r: JP.toHira(JP.roma(c.r, true)), m: c.m };
      const r = A.S.addWord({ w: word.w, r: word.r, m: word.m, p: c.p || '', src: 'user' });
      if (r.existed) return U.toast('Уже в твоих словах');
      U.toast(`«${w}» добавлено`);
      const gen = c.gen && A.AI.ok;
      close();
      if (gen) {
        U.toast('Claude сочиняет примеры…');
        const ctl = new AbortController();
        const gen = A.profileGen;
        bg.add(ctl);
        try {
          const got = A.AI.cleanSentences(await A.AI.sentences(word, ctl.signal));
          if (A.profileGen !== gen) return;
          const n = UI.addSentences(r.id, got);
          if (n) U.toast(`Готово: ${U.nf(n, ['пример', 'примера', 'примеров'])} для «${word.w}»`);
          else if (A.S.vocab.has(r.id)) U.toast(`Claude не прислал примеров для «${word.w}» — сочини их в карточке слова`);
        } catch (err) {
          const msg = A.AI.err(err);
          if (msg) U.toast(msg, 'bad');
        } finally {
          bg.delete(ctl);
        }
      }
    });
  }

  const stopBulk = () => {
    if (bulkCtl) bulkCtl.abort();
    bulkCtl = null;
  };

  function drawBulk(body) {
    body.innerHTML = `
      <p class="muted">По слову в строке. Можно с переводом через тире или двоеточие, можно ромадзи или кану — найду в базе.</p>
      <textarea class="inp jp bulk-in" rows="6" aria-label="Слова списком, по одному в строке" placeholder="食べる&#10;やっぱり — всё-таки&#10;otsukaresama&#10;推し — любимчик, кумир">${U.esc(st.bulk)}</textarea>
      <div class="row"><button type="button" class="btn ind parse">${U.icon('list')}Разобрать</button></div>
      <div class="bulk-out"></div>`;
    const ta = U.$('.bulk-in', body);
    const out = U.$('.bulk-out', body);
    let cur = null;
    let own = [];
    const idOf = (x) => (x.status === 'amb' ? x.pick : x.id || U.wid(x.w));
    const addable = (x) => x.status === 'db' || x.status === 'own' || (x.status === 'amb' && !!x.pick);
    const has = (x) => addable(x) && A.S.vocab.has(idOf(x)) && !A.S.demo;
    const toAdd = () => {
      const ids = new Set();
      return cur.rows.filter((x) => {
        if (!addable(x) || has(x) || ids.has(idOf(x))) return false;
        ids.add(idOf(x));
        return true;
      });
    };
    const toLook = () => cur.rows.filter((x) => !x.looked && (x.status === 'none' || (x.status === 'own' && x.roma)));
    const label = (x) => (x.status === 'none' ? 'не найдено' : x.status === 'amb' && !x.pick ? 'несколько слов' : has(x) ? 'уже есть' : x.status === 'own' ? 'своё' : 'из базы');
    const rowCls = (x) => `b-${x.status === 'amb' && x.pick ? 'db' : x.status}${has(x) ? ' has' : ''}`;
    const bulkRow = (x, i) => {
      let m = U.esc(x.m || x.mean || '');
      if (x.status === 'amb')
        m = `<select class="inp sel sm-inp amb" data-i="${i}" aria-label="Какое слово: ${U.esc(x.w)}"><option value="">выбери слово…</option>${x.cands
          .map((c) => `<option value="${U.esc(c.id)}"${x.pick === c.id ? ' selected' : ''}>${U.esc(c.w)} — ${U.esc(c.m)}</option>`)
          .join('')}</select>`;
      else if (x.edit) m = `<input class="inp sm-inp nm" data-i="${i}" value="${U.esc(x.m || '')}" placeholder="перевод" aria-label="Перевод для ${U.esc(x.w)}">`;
      return `<li class="${rowCls(x)}"><span class="jp w">${U.esc(x.w || x.src)}</span><span class="jp r">${x.r && x.r !== x.w ? U.esc(x.r) : ''}</span><span class="m">${m}</span><span class="st">${label(x)}</span></li>`;
    };
    const syncFoot = () => {
      const add = U.$('.add-all', out);
      if (!add) return;
      const n = toAdd().length;
      add.disabled = !n || !!cur.busy;
      U.$('span', add).textContent = `Добавить ${U.nf(n, U.WORDS)}`;
      const fill = U.$('.ai-fill', out);
      const k = toLook().length;
      fill.hidden = !k || !A.AI.ok || typeof A.AI.lookupMany !== 'function';
      fill.disabled = !!cur.busy;
      U.$('span', fill).textContent = cur.busy === 'fill' ? 'Claude ищет…' : `Найти ${k > LOOK_MAX ? `${LOOK_MAX} из ${k}` : k} с Claude`;
    };
    const needEx = () => own.filter((id) => A.S.vocab.has(id) && !A.D.sentences(id).length);
    const drawGen = () => {
      const box = U.$('.bulk-gen', out);
      if (!box) return;
      const ids = needEx();
      if (!ids.length) {
        box.innerHTML = '';
        return;
      }
      const can = A.AI.ok && typeof A.AI.sentencesMany === 'function';
      const k = Math.min(ids.length, GEN_MAX);
      const one = ids.length === 1;
      box.innerHTML = `<p class="muted">${one ? 'У этого слова нет примеров, поэтому в упражнения оно пока не попадёт' : 'У этих слов нет примеров, поэтому в упражнения они пока не попадут'} — только в разговор с Claude.${can ? '' : A.AI.ok ? ' Примеры можно сочинить в карточке слова.' : ' Сочинить их может Claude, когда страница открыта в Claude.'}</p>
        <div class="sug-w">${ids.slice(0, 12).map((id) => UI.wordChip(A.S.vocab.get(id))).join('')}${ids.length > 12 ? `<span class="muted">и ещё ${ids.length - 12}</span>` : ''}</div>
        ${can ? `<div class="row"><button type="button" class="btn ind gen-x"${cur.busy ? ' disabled' : ''}>${U.icon('spark')}<span>${cur.busy === 'gen' ? 'Claude сочиняет примеры…' : `Сочинить примеры${ids.length > k ? ` для ${k} из ${ids.length}` : ''}`}</span></button></div>` : ''}`;
    };
    const draw = () => {
      const sk = cur.skipped;
      out.innerHTML = `<ul class="bulk-list">${cur.rows.map(bulkRow).join('')}</ul>
        <div class="row"><button type="button" class="btn pri add-all">${U.icon('plus')}<span></span></button>
        <button type="button" class="btn ghost ai-fill" hidden>${U.icon('spark')}<span></span></button></div>
        ${sk.length ? `<p class="muted">Без японского, пропущено: ${sk.slice(0, 8).map((s) => `«${U.esc(s)}»`).join(', ')}${sk.length > 8 ? ` и ещё ${sk.length - 8}` : ''}</p>` : ''}
        <div class="bulk-gen"></div>`;
      syncFoot();
      drawGen();
    };
    const syncRow = (ctrl, x) => {
      const li = ctrl.closest('li');
      li.className = rowCls(x);
      U.$('.st', li).textContent = label(x);
      syncFoot();
    };
    bulkSync = () => {
      if (!cur || !out.isConnected) return;
      U.$$('.bulk-list li', out).forEach((li, i) => {
        const x = cur.rows[i];
        if (!x) return;
        li.className = rowCls(x);
        U.$('.st', li).textContent = label(x);
      });
      syncFoot();
      if (cur.busy !== 'gen') drawGen();
    };

    const addAll = () => {
      const list = toAdd();
      if (!list.length) return;
      const wasDemo = A.S.demo;
      const n = A.S.addMany(list.map((x) => (x.status === 'own' ? { w: x.w, r: x.r, m: x.m, p: x.p || '', src: 'user' } : A.D.info(idOf(x)))));
      U.toast(`${wasDemo ? 'Пример закрыт. ' : ''}Добавлено: ${U.nf(n, U.WORDS)}`);
      own = U.uniq(own.concat(list.filter((x) => x.status === 'own').map(idOf)));
      st.bulk = '';
      ta.value = '';
      draw();
      (U.$('.gen-x', out) || U.$('.parse', body)).focus();
    };

    const applyLook = (x, r) => {
      const w = r && typeof r.w === 'string' ? r.w.trim() : '';
      if (!JP.hasJa(w)) return false;
      const hit = A.D.byW.get(w) || A.D.altW.get(w);
      if (hit) Object.assign(x, { status: 'db', id: hit.id, w: hit.w, r: hit.r, m: hit.m, edit: false, roma: false });
      else {
        const m = x.m || String(r.m || '').trim();
        Object.assign(x, { status: m ? 'own' : 'none', w, r: JP.toHira(JP.isKana(w) ? w : String(r.r || '').trim()), m, p: JP.POS[r.p] ? r.p : '', roma: false });
      }
      return true;
    };
    const fill = async () => {
      const list = toLook().slice(0, LOOK_MAX);
      if (!list.length || typeof A.AI.lookupMany !== 'function') return;
      stopBulk();
      const ctl = (bulkCtl = new AbortController());
      const c = cur;
      c.busy = 'fill';
      syncFoot();
      let n = 0;
      let failed = false;
      try {
        const res = await A.AI.lookupMany(list.map((x) => ({ q: x.src, m: x.m || '' })), ctl.signal);
        const arr = Array.isArray(res) ? res : [];
        list.forEach((x, i) => {
          const r = arr.find((y) => y && String(y.q || '').trim() === x.src) || (arr.length === list.length ? arr[i] : null);
          if (applyLook(x, r)) n++;
        });
      } catch (e) {
        failed = true;
        const msg = A.AI.err(e);
        if (msg) U.toast(msg, 'bad');
      }
      if (bulkCtl !== ctl || cur !== c || !out.isConnected) return;
      bulkCtl = null;
      c.busy = '';
      if (!failed) list.forEach((x) => (x.looked = true));
      draw();
      if (!failed) U.toast(n ? `Claude нашёл: ${n} из ${list.length}` : 'Claude не узнал эти слова — впиши перевод сам');
    };
    const genEx = async () => {
      const ids = needEx().slice(0, GEN_MAX);
      if (!ids.length || typeof A.AI.sentencesMany !== 'function') return;
      const words = ids.map((id) => {
        const i = A.D.info(id);
        return { id, w: i.w, r: i.r, m: i.m };
      });
      stopBulk();
      const ctl = (bulkCtl = new AbortController());
      const c = cur;
      c.busy = 'gen';
      const btn = U.$('.gen-x', out);
      btn.disabled = true;
      U.$('span', btn).textContent = 'Claude сочиняет примеры…';
      syncFoot();
      try {
        const res = await A.AI.sentencesMany(words.map(({ w, r, m }) => ({ w, r, m })), ctl.signal);
        const arr = Array.isArray(res) ? res : [];
        let n = 0;
        words.forEach((x, i) => {
          const got = arr.find((y) => y && String(y.w || '').trim() === x.w) || (arr.length === words.length ? arr[i] : null);
          if (!got) return;
          if (UI.addSentences(x.id, A.AI.cleanSentences(got.x))) n++;
          const v = A.S.vocab.get(x.id);
          const rd = typeof got.r === 'string' ? got.r.trim() : '';
          if (v && !v.r && rd && JP.isKana(rd)) A.S.updateWord(x.id, { r: JP.toHira(rd) });
        });
        U.toast(n ? `Примеры готовы: ${U.nf(n, U.WORDS)}` : 'Claude не прислал подходящих примеров — попробуй ещё раз');
      } catch (e) {
        const msg = A.AI.err(e);
        if (msg) U.toast(msg, 'bad');
      }
      if (bulkCtl !== ctl || cur !== c || !out.isConnected) return;
      bulkCtl = null;
      c.busy = '';
      drawGen();
      syncFoot();
      if (!out.contains(document.activeElement)) (U.$('.gen-x', out) || U.$('.parse', body)).focus();
    };

    ta.addEventListener('input', () => (st.bulk = ta.value));
    U.$('.parse', body).addEventListener('click', () => {
      stopBulk();
      const all = parseList(ta.value).map(resolve);
      const seen = new Set();
      const rows = all.filter((x) => {
        if (x.status === 'skip') return false;
        const k = x.id || 'w:' + x.w;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      cur = null;
      if (!rows.length) {
        out.innerHTML = '<p class="muted">Не нашёл японских слов в тексте.</p>';
        return;
      }
      cur = { rows, skipped: U.uniq(all.filter((x) => x.status === 'skip').map((x) => x.src)), busy: '' };
      draw();
    });
    out.addEventListener('input', (e) => {
      const inp = e.target.closest('.nm');
      if (!inp || !cur) return;
      const x = cur.rows[Number(inp.dataset.i)];
      x.m = inp.value.trim();
      x.status = x.m ? 'own' : 'none';
      syncRow(inp, x);
    });
    out.addEventListener('change', (e) => {
      const s = e.target.closest('.amb');
      if (!s || !cur) return;
      const x = cur.rows[Number(s.dataset.i)];
      x.pick = s.value;
      syncRow(s, x);
    });
    out.addEventListener('click', (e) => {
      if (!cur || cur.busy) return;
      if (e.target.closest('.add-all')) addAll();
      else if (e.target.closest('.ai-fill')) fill();
      else if (e.target.closest('.gen-x')) genEx();
    });
  }

  function drawPacks(body) {
    const P = A.D.packs();
    const chip = (p) => {
      const have = p.list.filter((w) => A.S.vocab.has(w.id) && !A.S.demo).length;
      return `<button type="button" class="pack" data-key="${U.esc(p.key)}"><b>${U.esc(p.label)}</b><small>${have ? `${have} / ` : ''}${p.list.length}</small>${UI.bar(have / p.list.length)}</button>`;
    };
    body.innerHTML = `<p class="muted">Готовые наборы из базы. Открой набор и отметь слова, которые уже знаешь.</p>
      <h3 class="mini-h">По уровню</h3><div class="packs">${P.levels.map(chip).join('')}</div>
      <h3 class="mini-h">По темам</h3><div class="packs">${P.tags.map(chip).join('')}</div>`;
  }
  function onPackClick(e) {
    const b = e.target.closest('.pack');
    if (!b) return;
    const P = A.D.packs();
    const p = P.levels.concat(P.tags).find((x) => x.key === b.dataset.key);
    if (p) packModal(p);
  }

  function packModal(p) {
    const list = p.list.slice().sort((a, b) => (b.l || 0) - (a.l || 0) || JP.toHira(a.r).localeCompare(JP.toHira(b.r), 'ja'));
    const sel = new Set();
    const box = document.createElement('div');
    box.className = 'pack-m';
    const has = (w) => A.S.vocab.has(w.id) && !A.S.demo;
    box.innerHTML = `<div class="row"><button type="button" class="btn ghost sm all">Отметить все</button><button type="button" class="btn ghost sm none">Снять все</button><button type="button" class="btn ghost sm rnd">Случайные 10</button></div>
      <ul class="pack-list">${list
        .map((w) => `<li><label class="${has(w) ? 'has' : ''}"><input type="checkbox" value="${U.esc(w.id)}"${has(w) ? ' checked disabled' : ''}><span class="jp w">${U.esc(w.w)}</span><span class="jp r">${w.r !== w.w ? U.esc(w.r) : ''}</span><span class="m">${U.esc(w.m)}</span><span class="lv">${w.l ? 'N' + w.l : ''}</span></label></li>`)
        .join('')}</ul>`;
    let m;
    const upd = () => {
      const btn = U.$('.modal-f .pri', m.el);
      if (btn) {
        btn.textContent = `Добавить ${U.nf(sel.size, U.WORDS)}`;
        btn.disabled = !sel.size;
      }
    };
    const gen = A.profileGen;
    m = U.modal({
      title: `Набор: ${p.label}`,
      body: box,
      wide: true,
      profile: true,
      actions: [
        { label: 'Закрыть', kind: 'ghost' },
        {
          label: 'Добавить',
          kind: 'pri',
          onClick: () => {
            if (A.profileGen !== gen) return U.toast('Профиль сменился — ничего не добавлено');
            const wasDemo = A.S.demo;
            const n = A.S.addMany(Array.from(sel).map((id) => A.D.info(id)));
            U.toast(`${wasDemo ? 'Пример закрыт. ' : ''}Добавлено: ${U.nf(n, U.WORDS)}`);
          },
        },
      ],
    });
    const boxes = () => U.$$('input[type=checkbox]:not(:disabled)', box);
    box.addEventListener('change', (e) => {
      if (e.target.type !== 'checkbox') return;
      if (e.target.checked) sel.add(e.target.value);
      else sel.delete(e.target.value);
      upd();
    });
    const setAll = (fn) => {
      boxes().forEach((c, i) => {
        c.checked = fn(c, i);
        if (c.checked) sel.add(c.value);
        else sel.delete(c.value);
      });
      upd();
    };
    U.$('.all', box).addEventListener('click', () => setAll(() => true));
    U.$('.none', box).addEventListener('click', () => setAll(() => false));
    U.$('.rnd', box).addEventListener('click', () => {
      const pick = new Set(U.sample(boxes().map((c) => c.value), 10));
      setAll((c) => pick.has(c.value));
    });
    upd();
  }

  function render(root) {
    el = root;
    const S = A.S;
    root.innerHTML = `
      <header class="page-h"><p class="kicker">単語 · tango</p><h1>Мои слова</h1>
        <p class="lead">Впиши слова, которые ты выучил: по одному, списком или набором. Каждое слово сразу попадает в упражнения с живыми фразами.</p></header>
      ${S.demo ? `<section class="demo-banner"><div><b>Сейчас показан пример.</b> Как только добавишь первое своё слово, пример исчезнет.</div></section>` : ''}
      <section class="sheet add-box">
        <div class="tabs" role="tablist">
          <button type="button" role="tab" data-tab="find" aria-selected="${st.tab === 'find'}">${U.icon('search')}Найти слово</button>
          <button type="button" role="tab" data-tab="bulk" aria-selected="${st.tab === 'bulk'}">${U.icon('list')}Списком</button>
          <button type="button" role="tab" data-tab="packs" aria-selected="${st.tab === 'packs'}">${U.icon('grid')}Наборы</button>
        </div>
        <div class="tab-body" role="tabpanel"></div>
      </section>
      <section class="mine">
        <div class="sec-row"><h2>Мой словарь <small class="mine-n"></small></h2></div>
        <div class="mine-tools">
          <input class="inp mine-q" type="search" value="${U.esc(st.mq)}" placeholder="Искать в моих словах" aria-label="Искать в моих словах">
          <select class="inp sel mine-sort" aria-label="Сортировка">${SORTS.map((s) => `<option value="${s.k}"${st.sort === s.k ? ' selected' : ''}>${U.esc(s.ru)}</option>`).join('')}</select>
        </div>
        <div class="chips mine-f">${FILTERS.map((f) => `<button type="button" class="chip" data-f="${f.k}" aria-pressed="${st.filter === f.k}">${U.esc(f.ru)}</button>`).join('')}</div>
        <div class="wlist-h" aria-hidden="true"><span>Слово</span><span>Перевод</span><span>Уровень</span><span>Свежесть</span><span>Точность</span></div>
        <div class="mine-list"></div>
      </section>`;
    const drawTab = () => {
      stopLook();
      stopBulk();
      U.$$('[data-tab]', root).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === st.tab)));
      const old = U.$('.tab-body', root);
      const fresh = old.cloneNode(false);
      old.replaceWith(fresh);
      if (st.tab === 'find') drawFind(fresh);
      else if (st.tab === 'bulk') drawBulk(fresh);
      else {
        drawPacks(fresh);
        fresh.addEventListener('click', onPackClick);
      }
    };
    U.$$('[data-tab]', root).forEach((b) => b.addEventListener('click', () => {
      st.tab = b.dataset.tab;
      drawTab();
    }));
    drawTab();
    const mq = U.$('.mine-q', root);
    mq.addEventListener('input', U.debounce(() => {
      st.mq = mq.value;
      st.shown = 60;
      drawMine();
    }, 120));
    U.$('.mine-sort', root).addEventListener('change', (e) => {
      st.sort = e.target.value;
      drawMine();
    });
    U.$$('[data-f]', root).forEach((b) => b.addEventListener('click', () => {
      st.filter = b.dataset.f;
      st.shown = 60;
      U.$$('[data-f]', root).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      drawMine();
    }));
    drawMine();
  }

  A.bus.on('profile', () => {
    stopLook();
    stopBulk();
    bg.forEach((c) => c.abort());
    bg.clear();
    bulkSync = null;
    Object.assign(st, { q: '', filter: 'all', shown: 60, mq: '', bulk: '', custom: null });
  });

  A.V.words = {
    nav: 'words',
    render(root, ctx) {
      render(root);
      ctx.on('vocab', () => {
        drawMine();
        refreshTab();
      });
      ctx.on('demo', () => {
        const banner = U.$('.demo-banner', root);
        if (banner) banner.remove();
        drawMine();
        refreshTab();
      });
      ctx.on('record', U.debounce(() => drawMine(), 300));
    },
    leave() {
      stopLook();
      stopBulk();
      bulkSync = null;
      el = null;
    },
  };
})();
