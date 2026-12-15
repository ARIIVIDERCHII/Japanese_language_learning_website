(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const JP = A.JP;

  const VOICES = [
    { k: 'airy', ru: 'Лёгкий' },
    { k: 'buttery', ru: 'Мягкий' },
    { k: 'glassy', ru: 'Звонкий' },
    { k: 'rounded', ru: 'Тёплый' },
  ];
  const SAMPLE = '{今日|きょう}、{仕事|しごと}{終|お}わったら{飲|の}みに{行|い}かない？';
  let downloads;

  const seg = (key, opts, cur, labelId) =>
    `<div class="seg" role="group" aria-labelledby="${labelId}">${opts.map((o) => `<button type="button" data-pref="${key}" data-v="${U.esc(String(o.k))}" aria-pressed="${String(o.k) === String(cur)}">${U.esc(o.ru)}</button>`).join('')}</div>`;
  const toggle = (key, on, labelId, yes, no) =>
    `<label class="switch"><input type="checkbox" role="switch" data-bool="${key}" aria-labelledby="${labelId}"${on ? ' checked' : ''}><span aria-hidden="true">${on ? yes : no}</span></label>`;
  const regsOf = (p) => (Array.isArray(p.regs) && p.regs.length ? p.regs : JP.REGS);
  const nums = (list, cur) =>
    (list.includes(cur) || !(Number.isFinite(cur) && cur > 0) ? list : list.concat(cur).sort((a, b) => a - b)).map((k) => ({ k, ru: String(k) }));
  const SIZES = [10, 15, 25, 40];
  const NEW_PER_DAY = [3, 5, 8, 10, 12, 15, 20];
  const GOALS = [10, 15, 20, 30, 50, 80, 120];

  const inCloud = () => A.S.mode === 'cloud' && A.S.note !== 'no-write';

  function storageText() {
    const S = A.S;
    if (inCloud()) return 'Слова и статистика сохраняются в твоём аккаунте Claude и видны только тебе. На другом устройстве всё будет на месте.';
    const n = S.note;
    const why =
      n === 'no-write'
        ? 'Облачное хранилище Claude не принимает изменения с этой страницы, поэтому прогресс сохраняется только в этом браузере.'
        : n === 'signed-out'
        ? 'Сохранять прогресс в аккаунте Claude здесь нельзя: ты не вошёл в Claude или у тебя нет доступа к хранилищу этой страницы. Поэтому данные хранятся в этом браузере.'
        : n === 'timeout'
        ? 'Облачное хранилище Claude пока не ответило, поэтому данные временно хранятся в этом браузере. Когда оно ответит, прогресс объединится с сохранённым в аккаунте.'
        : n === 'error'
        ? 'Не удалось загрузить прогресс из облачного хранилища Claude, поэтому сейчас данные хранятся в этом браузере. Обнови страницу позже, чтобы попробовать снова.'
        : window.claude
        ? 'Сохранение в аккаунте Claude здесь недоступно, поэтому данные хранятся в этом браузере.'
        : 'Страница открыта вне Claude, поэтому данные хранятся в этом браузере.';
    return `${why} Сделай резервную копию, чтобы ничего не потерять.`;
  }

  const activeCard = () => (typeof A.S.profile === 'function' ? A.S.profile() : null);
  const nameOf = (card) => (A.P && A.P.name ? A.P.name(card) : (card && card.name) || 'Без имени');
  function whoHtml() {
    const card = activeCard();
    if (!card) return '';
    const av = A.P && A.P.avatar ? A.P.avatar(card, 'xs') : '';
    return `<p class="lead row pf-who">${av}<span>Настройки профиля «${U.esc(nameOf(card))}»</span><a class="btn ghost sm" href="#profile">Профиль${U.icon('chevron')}</a></p>`;
  }
  const fileName = () => {
    const card = activeCard();
    const safe = Array.from(String((card && card.name) || '').replace(/\s+/g, '-').replace(/[^\p{L}\p{N}_-]/gu, '')).slice(0, 24).join('').replace(/^-+|-+$/g, '');
    return `kotoba-${safe || 'profile'}-${U.today()}.json`;
  };

  const refocus = (sel) =>
    setTimeout(() => {
      const t = U.$(sel, document.getElementById('main'));
      if (t && !t.disabled) t.focus();
    }, 0);

  function render(el) {
    const S = A.S;
    const p = S.prefs;
    const regs = regsOf(p);
    const ic = inCloud() ? 'cloud' : 'device';
    el.innerHTML = `
      <header class="page-h"><p class="kicker">設定 · settei</p><h1>Настройки</h1>${whoHtml()}</header>
      <section class="sheet pad set">
        <h2 class="store-h" data-ic="${ic}">${U.icon(ic)}Где хранится прогресс</h2>
        <p class="store-t">${U.esc(storageText())}</p>
        <p class="muted sync-line"></p>
      </section>
      <section class="sheet pad set">
        <h2>Чтение</h2>
        <div class="set-row"><div><b id="pf-furi">Фуригана над кандзи</b><p class="muted">Подсказки чтения мелкой каной. «По наведению»: наведи курсор на кандзи или нажми на него.</p></div>${seg('furi', [{ k: 'on', ru: 'Всегда' }, { k: 'hover', ru: 'По наведению' }, { k: 'off', ru: 'Скрыть' }], p.furi, 'pf-furi')}</div>
        <p class="sample jp">${JP.html(SAMPLE)}</p>
        <div class="set-row"><div><b id="pf-kana">Ромадзи → кана</b><p class="muted">Пишешь «tabeta» — получается «たべた». С японской раскладкой работает как обычно.</p></div>
          ${toggle('kana', p.kana, 'pf-kana', 'Включено', 'Выключено')}</div>
      </section>
      <section class="sheet pad set">
        <h2>Голос</h2>
        ${
          A.TTS.available()
            ? `<div class="set-row"><div><b id="pf-voice">Голос</b><p class="muted">${A.TTS.ok ? 'Озвучка Claude.' : 'Японский голос твоей системы.'}</p></div>${A.TTS.ok ? seg('voice', VOICES, p.voice, 'pf-voice') : ''}</div>
          <div class="set-row"><div><b>Скорость</b><p class="muted"><span class="rate-v">${Number(p.rate || 1).toFixed(2)}</span>×</p></div><input type="range" class="rate" min="0.7" max="1.3" step="0.05" value="${Number(p.rate || 1)}" aria-label="Скорость речи"></div>
          <div class="set-row"><div><b id="pf-autoplay">Озвучивать верные ответы</b><p class="muted">После правильного ответа фраза звучит сама.</p></div>${toggle('autoplay', p.autoplay, 'pf-autoplay', 'Да', 'Нет')}</div>
          <div class="row"><button type="button" class="btn ghost try">${U.icon('speaker')}Прослушать пример</button></div>`
            : '<p class="muted">Озвучка работает, когда страница открыта в Claude, или если в системе установлен японский голос.</p>'
        }
      </section>
      <section class="sheet pad set">
        <h2>Тренировка</h2>
        <div class="set-row"><div><b id="pf-size">Заданий в раунде</b></div>${seg('size', nums(SIZES, p.size), p.size, 'pf-size')}</div>
        <div class="set-row"><div><b id="pf-new">Новых слов в день</b><p class="muted">Сколько ещё не тренированных слов добавлять в авто-микс.</p></div>${seg('newPerDay', nums(NEW_PER_DAY, p.newPerDay), p.newPerDay, 'pf-new')}</div>
        <div class="set-row"><div><b id="pf-goal">Цель дня</b><p class="muted">Ответов в день.</p></div>${seg('goal', nums(GOALS, p.goal), p.goal, 'pf-goal')}</div>
        <div class="set-row"><div><b id="pf-regs">Стили речи</b><p class="muted">Из каких фраз строить упражнения.</p></div><div class="chips" role="group" aria-labelledby="pf-regs">${JP.REGS.map((g) => `<button type="button" class="chip reg-t reg-${g}" data-reg="${g}" aria-pressed="${regs.includes(g)}">${U.esc(JP.REG[g].ru)}</button>`).join('')}</div></div>
      </section>
      <section class="sheet pad set">
        <h2>Claude</h2>
        ${
          A.AI.ok
            ? `<div class="set-row"><div><b id="pf-ai">Проверка ответов и разговор</b><p class="muted">«Точнее» — внимательнее к нюансам, но отвечает дольше.</p></div>${seg('ai', [{ k: 'quick', ru: 'Быстрее' }, { k: 'default', ru: 'Точнее' }], p.ai, 'pf-ai')}</div>`
            : '<p class="muted">Проверка переводов, разговор, разбор фраз и примеры для своих слов работают, когда страница открыта в Claude.</p>'
        }
      </section>
      <section class="sheet pad set">
        <h2>Данные</h2>
        <div class="set-row"><div><b>Резервная копия</b><p class="muted">Все слова, статистика и настройки в одном файле.</p></div>
          <div class="row"><button type="button" class="btn ghost exp">${U.icon('download')}Сохранить файл</button><button type="button" class="btn ghost copy">${U.icon('copy')}Скопировать</button></div></div>
        <div class="set-row"><div><b>Восстановить</b><p class="muted">Из файла или вставленного текста. Данные объединяются: у каждого слова остаётся более полная статистика.</p></div>
          <div class="row"><button type="button" class="btn ghost imp-btn">${U.icon('upload')}Из файла</button><input type="file" accept="application/json,.json" class="imp-file" hidden><button type="button" class="btn ghost paste">Вставить текст</button></div></div>
        <div class="set-row danger-zone"><div><b>Начать заново</b><p class="muted">Удалит слова, статистику и результаты диалогов этого профиля.</p></div><button type="button" class="btn danger reset"${S.demo ? ' disabled' : ''}>${U.icon('trash')}Очистить профиль</button></div>
      </section>
      <section class="sheet pad set about">
        <h2>База</h2>
        <ul class="about-n">
          <li><b>${A.D.words.length.toLocaleString('ru-RU')}</b> слов</li>
          <li><b>${(A.D.sentenceCount || 0).toLocaleString('ru-RU')}</b> живых фраз</li>
          <li><b>${A.D.dialogs.length}</b> диалогов</li>
          <li><b>${A.D.styles.length}</b> фраз в трёх стилях</li>
          <li><b>${A.D.texts.length}</b> текстов</li>
          <li><b>${A.D.scenes.length}</b> ситуаций</li>
        </ul>
        <p class="muted">Фразы написаны так, как говорят в жизни: тамэгути с друзьями, です・ます с малознакомыми, кэйго на работе, сленг. Всё с фуриганой и переводом.</p>
      </section>`;

    const storeLine = () => {
      const h = U.$('.store-h', el);
      const t = U.$('.store-t', el);
      const ic = inCloud() ? 'cloud' : 'device';
      if (h && h.dataset.ic !== ic) {
        h.dataset.ic = ic;
        h.innerHTML = `${U.icon(ic)}Где хранится прогресс`;
      }
      const txt = storageText();
      if (t && t.textContent !== txt) t.textContent = txt;
    };
    const syncLine = () => {
      storeLine();
      const s = U.$('.sync-line', el);
      if (!s) return;
      if (S.demo) s.textContent = 'Сейчас открыт пример — он не сохраняется.';
      else if (S.syncError)
        s.textContent =
          S.syncError === 'local-full'
            ? 'Хранилище браузера переполнено — сделай резервную копию.'
            : S.syncError === 'quota_exceeded'
            ? 'Облачное хранилище заполнено — часть изменений не сохранилась. Удали лишние слова или сделай резервную копию.'
            : 'Сохранить не получилось — повторяю попытку.';
      else if (S.pending()) s.textContent = 'Сохраняю изменения…';
      else s.textContent = S.lastSaved ? `Всё сохранено · ${new Date(S.lastSaved).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : 'Всё сохранено.';
    };
    syncLine();
    el._sync = syncLine;

    U.$$('[data-pref]', el).forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.pref;
      const num = ['size', 'newPerDay', 'goal'].includes(k);
      S.setPref(k, num ? Number(b.dataset.v) : b.dataset.v);
      if (k === 'voice' && A.TTS.available()) A.TTS.speak(JP.plain(SAMPLE), { voice: b.dataset.v });
      U.$$(`[data-pref="${k}"]`, el).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    }));
    U.$$('[data-bool]', el).forEach((c) => c.addEventListener('change', () => {
      S.setPref(c.dataset.bool, c.checked);
      c.nextElementSibling.textContent = c.dataset.bool === 'kana' ? (c.checked ? 'Включено' : 'Выключено') : c.checked ? 'Да' : 'Нет';
    }));
    U.$$('[data-reg]', el).forEach((b) => b.addEventListener('click', () => {
      const g = b.dataset.reg;
      let r = regsOf(S.prefs).slice();
      r = r.includes(g) ? r.filter((x) => x !== g) : r.concat(g);
      if (!r.length) return U.toast('Нужен хотя бы один стиль речи');
      S.setPref('regs', r);
      U.$$('[data-reg]', el).forEach((x) => x.setAttribute('aria-pressed', String(r.includes(x.dataset.reg))));
    }));
    const rate = U.$('.rate', el);
    if (rate) {
      rate.addEventListener('input', () => (U.$('.rate-v', el).textContent = Number(rate.value).toFixed(2)));
      rate.addEventListener('change', () => S.setPref('rate', Number(rate.value)));
    }
    const tr = U.$('.try', el);
    if (tr) tr.addEventListener('click', () => A.TTS.speak(JP.plain(SAMPLE)));

    const json = () => JSON.stringify(S.exportData());
    U.$('.exp', el).addEventListener('click', async () => {
      if (S.demo) return U.toast('В примере нечего сохранять — добавь свои слова');
      if (downloads === undefined) downloads = window.claude && window.claude.use ? await window.claude.use('downloads').catch(() => null) : null;
      if (downloads) {
        try {
          await downloads.save({ filename: fileName(), data: json() });
          U.toast('Файл сохранён');
          return;
        } catch (e) {
          const code = e && e.code;
          if (code === 'declined') return;
          if (code === 'rate_limited') return U.toast('Подожди немного и попробуй ещё раз');
          if (code === 'host_unavailable') {
            downloads = null;
            U.toast('Это приложение не сохраняет файлы — открой страницу в браузере или на компьютере', 'bad');
          } else if (['too_large', 'bad_request', 'transform_error', 'rejected_extension', 'extension_not_enabled'].includes(code)) {
            U.toast('Не получилось сохранить файл — скопируй текст', 'bad');
          } else downloads = null;
        }
      }
      showText(json());
    });
    U.$('.copy', el).addEventListener('click', async () => {
      if (S.demo) return U.toast('В примере нечего копировать — добавь свои слова');
      try {
        await navigator.clipboard.writeText(json());
        U.toast('Скопировано — сохрани текст в заметках или файле');
      } catch (e) {
        showText(json());
      }
    });
    const doImport = (text, focusSel, gen) => {
      if (A.profileGen !== gen) {
        U.toast('Профиль сменился — ничего не изменено');
        return true;
      }
      let r;
      try {
        r = S.importData(JSON.parse(text));
      } catch (e) {
        U.toast(e && e.message && !/JSON/.test(e.message) ? e.message : 'Это не похоже на резервную копию', 'bad');
        return false;
      }
      U.toast(`Восстановлено: ${U.nf(r.words, U.WORDS)}, ${U.nf(r.days, ['день', 'дня', 'дней'])} статистики`);
      if (el.isConnected) render(el);
      else if (U.$('.v-prefs', document.getElementById('main'))) A.app.render();
      refocus(focusSel);
      return true;
    };
    let fileGen = null;
    U.$('.imp-btn', el).addEventListener('click', () => {
      fileGen = A.profileGen;
      U.$('.imp-file', el).click();
    });
    U.$('.imp-file', el).addEventListener('change', async (e) => {
      const input = e.target;
      const f = input.files && input.files[0];
      if (!f) return;
      let text;
      try {
        text = await f.text();
      } catch (err) {
        return U.toast('Не получилось прочитать файл', 'bad');
      } finally {
        input.value = '';
      }
      doImport(text, '.imp-btn', fileGen);
    });
    U.$('.paste', el).addEventListener('click', () => {
      const gen = A.profileGen;
      const m = U.modal({
        title: 'Восстановить из текста',
        body: '<textarea class="inp imp-t" rows="8" placeholder="Вставь сюда текст резервной копии" aria-label="Текст резервной копии"></textarea>',
        profile: true,
        actions: [
          { label: 'Отмена', kind: 'ghost' },
          { label: 'Восстановить', kind: 'pri', onClick: () => doImport(U.$('.imp-t', m.body).value, '.paste', gen) },
        ],
      });
    });
    U.$('.reset', el).addEventListener('click', async () => {
      const gen = A.profileGen;
      const card = activeCard();
      const whose = card ? ` из профиля «${nameOf(card)}»` : '';
      const ok = await U.confirm(`Удалить${whose} ${U.nf(S.vocab.size, U.WORDS)}, всю статистику и результаты диалогов? Это нельзя отменить — сначала можно сохранить резервную копию.`, 'Очистить профиль', true);
      if (A.profileGen !== gen) return U.toast('Профиль сменился — ничего не изменено');
      if (!ok) return;
      S.resetAll();
      U.toast('Профиль очищен');
      render(el);
      refocus(S.demo ? '.paste' : '.reset');
    });
  }

  function showText(text) {
    U.modal({
      title: 'Резервная копия',
      body: `<p class="muted">Выдели текст и сохрани его в заметках или файле.</p><textarea class="inp" rows="10" readonly aria-label="Текст резервной копии">${U.esc(text)}</textarea>`,
      actions: [{ label: 'Готово', kind: 'pri' }],
    });
  }

  A.V.prefs = {
    nav: 'prefs',
    render(el, ctx) {
      render(el);
      ctx.on('sync', () => el._sync && el._sync());
      ctx.on('caps', () => render(el));
      ctx.on('profiles', () => {
        const line = U.$('.pf-who', el);
        const html = whoHtml();
        if (line && html) line.replaceWith(U.el(html));
      });
    },
  };
})();
