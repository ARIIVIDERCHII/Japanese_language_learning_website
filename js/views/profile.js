(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const JP = A.JP;
  const UI = A.UI;
  const P = (A.P = {});
  A.V = A.V || {};

  const SIZES = ['xs', 'sm', 'md', 'lg', 'xl'];
  const AV_RU = { 猫: 'кошка', 犬: 'собака', 狐: 'лиса', 狸: 'тануки', 熊: 'медведь', 兎: 'заяц', 鳥: 'птица', 龍: 'дракон', 桜: 'сакура', 竹: 'бамбук', 月: 'луна', 星: 'звезда', 山: 'гора', 海: 'море', 火: 'огонь', 侍: 'самурай' };
  const ruOf = (k) => (Object.prototype.hasOwnProperty.call(AV_RU, k) ? AV_RU[k] : '');
  const GOALS = [10, 20, 30, 50];
  const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const DAYKEY = /^\d{4}-\d{2}-\d{2}$/;
  const num = (x) => (Number.isFinite(+x) ? +x : 0);
  const fmt = (n) => Math.round(num(n)).toLocaleString('ru-RU');
  const cssq = (s) => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'));

  const avatars = () => (Array.isArray(A.S.AVATARS) ? A.S.AVATARS : []);
  const colors = () => (Array.isArray(A.S.COLORS) ? A.S.COLORS : []);
  const levels = () => (Array.isArray(A.S.LEVELS) ? A.S.LEVELS : []);
  const okGoal = (g) => (Array.isArray(A.S.GOALS) && A.S.GOALS.length ? A.S.GOALS : GOALS).includes(g);
  const cards = () => (Array.isArray(A.S.profiles) ? A.S.profiles : []);
  const activeCard = () => (typeof A.S.profile === 'function' && A.S.profile()) || null;
  const lastPid = () => (typeof A.S.lastPid === 'function' ? A.S.lastPid() : A.S.pid);
  const maxN = () => (Number.isFinite(A.S.MAX_PROFILES) ? A.S.MAX_PROFILES : 8);
  const profilesN = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'профиля' : 'профилей'}`;
  const clean = (s) =>
    typeof A.S.cleanName === 'function'
      ? A.S.cleanName(s)
      : Array.from(String(s == null ? '' : s).replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim()).slice(0, 24).join('').trim();
  const colorKey = (c) => (colors().some((x) => x.k === c) ? c : 'shu');

  const inCloud = () => A.S.mode === 'cloud' && A.S.note !== 'no-write';
  const why = (n) =>
    n === 'no-write'
      ? 'У тебя доступ к странице только для просмотра, поэтому сохранить в аккаунт Claude нельзя.'
      : n === 'signed-out'
      ? 'Ты не вошёл в Claude.'
      : n === 'timeout' || n === 'error'
      ? 'Облачное хранилище Claude пока не отвечает.'
      : '';
  const storeLine = () => (inCloud() ? 'Профиль сохранится в твоём аккаунте Claude — его видишь только ты.' : `Профиль сохранится в этом браузере.${why(A.S.note) ? ' ' + why(A.S.note) : ''}`);
  const storeLineHtml = () => `<p class="pf-store-line">${U.icon(inCloud() ? 'cloud' : 'device')}<span>${U.esc(storeLine())}</span></p>`;
  const storeSync = (box) => {
    const p = U.$('.pf-store-line', box);
    if (p && U.$('span', p).textContent !== storeLine()) p.outerHTML = storeLineHtml();
  };

  P.avatar = (card, size) => {
    const sz = SIZES.includes(size) ? size : 'sm';
    if (!card) return `<span class="av av-${sz} c-none" aria-hidden="true"><b>？</b></span>`;
    const av = card.av && typeof card.av === 'object' ? card.av : {};
    const ks = avatars();
    const k = typeof av.k === 'string' && (ks.length ? ks.includes(av.k) : Array.from(av.k).length === 1) ? av.k : '猫';
    return `<span class="av av-${sz} c-${U.esc(colorKey(av.c))}" aria-hidden="true"><b>${U.esc(k)}</b></span>`;
  };
  P.levelText = (lvl) => {
    const L = levels();
    const x = L.find((l) => l.k === lvl) || L.find((l) => l.k === 'n4');
    return x ? `${x.ru} · ${x.jp}` : '';
  };
  P.name = (card) => (card && typeof card.name === 'string' && card.name.trim() ? card.name : 'Без имени');

  const labels = new WeakMap();
  const busyBtn = (b, text) => {
    if (!b) return;
    if (text) {
      if (!labels.has(b)) labels.set(b, b.innerHTML);
      b.setAttribute('aria-disabled', 'true');
      b.setAttribute('aria-busy', 'true');
      b.textContent = text;
    } else {
      if (labels.has(b)) b.innerHTML = labels.get(b);
      labels.delete(b);
      b.removeAttribute('aria-disabled');
      b.removeAttribute('aria-busy');
    }
  };

  let seq = 0;
  const nextId = () => 'prf' + ++seq;

  function createDefaults(legacy) {
    const S = A.S;
    const used = cards();
    const free = (all, taken) => {
      const f = all.filter((x) => !taken.includes(x));
      return f.length ? f : all;
    };
    const ks = avatars();
    const cs = colors().map((c) => c.k);
    const lp = legacy && S.prefs && typeof S.prefs === 'object' ? S.prefs : {};
    const regs = Array.isArray(lp.regs) ? JP.REGS.filter((g) => lp.regs.includes(g)) : [];
    const quick = GOALS.filter(okGoal);
    const kept = okGoal(lp.goal) ? lp.goal : 0;
    return {
      name: '',
      k: ks.length ? U.pick(free(ks, used.map((c) => c.av && c.av.k))) : '猫',
      c: cs.length ? U.pick(free(cs, used.map((c) => c.av && c.av.c))) : 'shu',
      lvl: 'n4',
      goal: kept || 30,
      goals: kept && !quick.includes(kept) ? quick.concat(kept).sort((a, b) => a - b) : quick,
      regs: regs.length ? regs : JP.REGS.slice(),
    };
  }

  function formHtml(o) {
    const id = o.id;
    const create = o.mode !== 'edit';
    const c = colorKey(o.c);
    const k = String(o.k || '');
    const name = String(o.name || '');
    const nm = clean(name);
    const regs = Array.isArray(o.regs) ? o.regs : JP.REGS;
    const radio = (g, value, on) => `<input type="radio" name="${id}-${g}" value="${U.esc(value)}"${on ? ' checked' : ''} data-key="f-${g}-${U.esc(value)}">`;
    return `<form class="pf-form" novalidate>
      <div class="pf-prev genko" aria-hidden="true"><span class="pf-prev-av">${P.avatar({ av: { k, c } }, 'md')}</span><span class="pf-prev-t"><b class="pf-prev-n${nm ? '' : ' is-empty'}">${U.esc(nm || 'Твоё имя')}</b><small class="pf-prev-l">${U.esc(P.levelText(o.lvl))}</small></span></div>
      <div class="pf-f">
        <label class="pf-l" for="${id}-n">Имя</label>
        <input id="${id}-n" class="inp pf-name" type="text" value="${U.esc(name)}" maxlength="24" required autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Например, Саша" aria-describedby="${id}-n-h" data-key="f-name">
        <p class="pf-err" id="${id}-n-e" hidden></p>
        <p class="pf-hint" id="${id}-n-h">Так тебя будут называть тренажёр и собеседники в разговоре с Claude.</p>
      </div>
      <fieldset class="pf-f">
        <legend class="pf-l">Печать-аватар</legend>
        <div class="pf-stamps c-${U.esc(c)}">${avatars()
          .map((x) => `<label class="pf-opt pf-st" title="${U.esc(ruOf(x))}">${radio('k', x, x === k)}<span class="pf-face" lang="ja">${U.esc(x)}</span><span class="sr"> — ${U.esc(ruOf(x))}</span></label>`)
          .join('')}</div>
      </fieldset>
      <fieldset class="pf-f">
        <legend class="pf-l">Цвет печати</legend>
        <div class="pf-colors">${colors()
          .map((x) => `<label class="pf-opt pf-sw">${radio('c', x.k, x.k === c)}<span class="pf-face c-${U.esc(colorKey(x.k))}" aria-hidden="true">${U.esc(k)}</span><span class="pf-sw-n">${U.esc(x.ru)}</span></label>`)
          .join('')}</div>
      </fieldset>
      <fieldset class="pf-f" aria-describedby="${id}-l-h">
        <legend class="pf-l">Уровень японского</legend>
        <div class="pf-lvls">${levels()
          .map((x) => `<label class="pf-opt pf-lv">${radio('l', x.k, x.k === o.lvl)}<span class="pf-face"><b class="pf-lv-jp">${U.esc(x.jp)}</b><span class="pf-lv-t"><b>${U.esc(x.ru)}</b><small>${U.esc(x.hint)}</small></span></span></label>`)
          .join('')}</div>
        <p class="pf-hint" id="${id}-l-h">${create ? 'От уровня зависят фуригана, число новых слов в день и то, как просто с тобой говорит Claude.' : 'Claude подстроит под него свой японский. Фуригану и новые слова в день меняй в настройках.'}</p>
      </fieldset>
      ${
        create
          ? `<fieldset class="pf-f">
        <legend class="pf-l">Цель дня</legend>
        <div class="pf-goal"><div class="pf-seg">${(Array.isArray(o.goals) ? o.goals : GOALS).map((g) => `<label class="pf-opt">${radio('g', g, g === o.goal)}<span class="pf-face">${U.esc(g)}<span class="sr"> ответов</span></span></label>`).join('')}</div><span class="pf-goal-u" aria-hidden="true">ответов в день</span></div>
      </fieldset>
      <fieldset class="pf-f">
        <legend class="pf-l">Стили речи</legend>
        <div class="pf-regs">${JP.REGS.map((g) => `<label class="chip reg-t reg-${g} pf-chk"><input type="checkbox" name="${id}-r" value="${g}"${regs.includes(g) ? ' checked' : ''} data-key="f-r-${g}" aria-describedby="${id}-r-h">${U.esc(JP.REG[g].ru)} <small class="jp">${U.esc(JP.REG[g].jp)}</small></label>`).join('')}</div>
        <p class="pf-err" id="${id}-r-e" hidden></p>
        <p class="pf-hint" id="${id}-r-h">Из каких фраз строить упражнения.</p>
      </fieldset>`
          : ''
      }
      ${o.mode === 'welcome' ? `<div class="pf-submit"><button type="submit" class="btn pri big pf-go" data-key="f-go">Создать профиль</button>${storeLineHtml()}</div>` : o.mode === 'create' ? storeLineHtml() : ''}
      <p class="sr pf-live" aria-live="assertive"></p>
    </form>`;
  }

  function formCtl(form, o) {
    const id = o.id;
    const nameI = U.$('.pf-name', form);
    const pick = (g) => {
      const r = U.$(`input[name="${id}-${g}"]:checked`, form);
      return r ? r.value : '';
    };
    const regBoxes = () => U.$$(`input[name="${id}-r"]`, form);
    const values = () => ({
      name: nameI.value,
      k: pick('k') || o.k,
      c: pick('c') || o.c,
      lvl: pick('l') || o.lvl,
      goal: Number(pick('g')) || o.goal,
      regs: regBoxes().filter((b) => b.checked).map((b) => b.value),
    });
    let drawn = `${o.k}|${o.c}`;
    const paint = () => {
      const v = values();
      const nm = clean(v.name);
      const n = U.$('.pf-prev-n', form);
      n.textContent = nm || 'Твоё имя';
      n.classList.toggle('is-empty', !nm);
      U.$('.pf-prev-l', form).textContent = P.levelText(v.lvl);
      if (`${v.k}|${v.c}` !== drawn) {
        drawn = `${v.k}|${v.c}`;
        U.$('.pf-prev-av', form).innerHTML = P.avatar({ av: { k: v.k, c: v.c } }, 'md');
        U.$('.pf-stamps', form).className = 'pf-stamps c-' + colorKey(v.c);
        U.$$('.pf-sw .pf-face', form).forEach((f) => (f.textContent = v.k));
      }
      if (o.onChange) o.onChange(v);
    };
    const live = U.$('.pf-live', form);
    let sayT = 0;
    const say = (msg) => {
      clearTimeout(sayT);
      if (!live) return;
      live.textContent = '';
      if (msg) sayT = setTimeout(() => (live.textContent = msg), 120);
    };
    const mark = (field, msg) => {
      const box = U.$(`#${id}-${field}-e`, form);
      if (!box) return;
      box.textContent = msg;
      box.hidden = !msg;
      (field === 'n' ? [nameI] : regBoxes()).forEach((x) => {
        if (msg) x.setAttribute('aria-invalid', 'true');
        else x.removeAttribute('aria-invalid');
        x.setAttribute('aria-describedby', `${msg ? `${id}-${field}-e ` : ''}${id}-${field}-h`);
      });
      if (!msg) say('');
      if (o.onMark) o.onMark(field, msg);
    };
    const check = () => {
      const v = values();
      const name = clean(v.name);
      const bad = [];
      const nMsg = name ? '' : 'Напиши, как тебя зовут.';
      mark('n', nMsg);
      if (nMsg) bad.push([nameI, nMsg]);
      if (o.mode !== 'edit') {
        const rMsg = v.regs.length ? '' : 'Нужен хотя бы один стиль речи.';
        mark('r', rMsg);
        if (rMsg) bad.push([regBoxes()[0], rMsg]);
      }
      if (bad.length) {
        const [first, msg] = bad[0];
        if (first && first === document.activeElement) say(msg);
        else if (first) first.focus();
        return null;
      }
      const out = { name, av: { k: v.k, c: v.c }, lvl: v.lvl };
      if (o.mode !== 'edit') {
        out.goal = v.goal;
        out.regs = v.regs;
      }
      return out;
    };
    form.addEventListener('input', paint);
    form.addEventListener('change', paint);
    nameI.addEventListener('input', () => {
      if (nameI.hasAttribute('aria-invalid') && clean(nameI.value)) mark('n', '');
    });
    form.addEventListener('change', (e) => {
      const boxes = regBoxes();
      if (e.target.name === `${id}-r` && boxes.some((b) => b.checked) && boxes[0].hasAttribute('aria-invalid')) mark('r', '');
    });
    return { values, check, mark };
  }

  P.openCreate = () => {
    const max = maxN();
    if (cards().length >= max) {
      U.toast(`Можно создать не больше ${profilesN(max)}`, 'bad');
      return;
    }
    const o = Object.assign({ id: nextId(), mode: 'create' }, createDefaults(false));
    const body = document.createElement('div');
    body.innerHTML = formHtml(o);
    const form = U.$('form', body);
    const ctl = formCtl(form, o);
    let busy = false;
    let off = null;
    const submit = async (b) => {
      if (busy) return false;
      const v = ctl.check();
      if (!v) return false;
      busy = true;
      busyBtn(b, 'Создаю…');
      const cancel = U.$('.modal-f .btn.ghost', m.el);
      if (cancel) cancel.setAttribute('aria-disabled', 'true');
      let pid = null;
      try {
        pid = await A.S.createProfile(v);
      } catch (e) {
        console.error(e);
        U.toast('Не удалось создать профиль — попробуй ещё раз', 'bad');
      }
      busy = false;
      busyBtn(b, '');
      if (cancel) cancel.removeAttribute('aria-disabled');
      return !!pid;
    };
    const m = U.modal({
      title: 'Новый профиль',
      wide: true,
      body,
      actions: [
        { label: 'Отмена', kind: 'ghost', onClick: () => (busy ? false : undefined) },
        { label: 'Создать профиль', kind: 'pri', onClick: async (b) => ((await submit(b)) ? undefined : false) },
      ],
      canClose: () => !busy,
      onClose: () => off && off(),
    });
    off = A.bus.on('sync', () => storeSync(body));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (await submit(U.$('.modal-f .btn.pri', m.el))) m.close();
    });
  };

  P.openEdit = (pid) => {
    const card = cards().find((c) => c.id === pid);
    if (!card) return;
    const av = card.av || {};
    const o = {
      id: nextId(),
      mode: 'edit',
      name: typeof card.name === 'string' ? card.name : '',
      k: avatars().includes(av.k) ? av.k : avatars()[0] || '猫',
      c: colorKey(av.c),
      lvl: levels().some((l) => l.k === card.lvl) ? card.lvl : 'n4',
    };
    const body = document.createElement('div');
    body.innerHTML = `${formHtml(o)}
      <div class="pf-danger"><div><b>Удалить профиль</b><p class="muted">Его слова, статистика и настройки удалятся навсегда.</p></div>
        <button type="button" class="btn ghost danger-t pf-del" data-key="pf-del">${U.icon('trash')}Удалить профиль</button></div>`;
    const form = U.$('form', body);
    const ctl = formCtl(form, o);
    let busy = false;
    const now = () => cards().find((c) => c.id === pid) || card;
    const save = async (b) => {
      if (busy) return false;
      const v = ctl.check();
      if (!v) return false;
      const cur = now();
      const was = cur.av || {};
      if (v.name === cur.name && v.av.k === was.k && v.av.c === was.c && v.lvl === cur.lvl) return true;
      busy = true;
      busyBtn(b, 'Сохраняю…');
      let ok = false;
      try {
        ok = await A.S.updateProfile(pid, { name: v.name, av: v.av, lvl: v.lvl });
      } catch (e) {
        console.error(e);
        U.toast('Не удалось сохранить профиль — попробуй ещё раз', 'bad');
      }
      busy = false;
      busyBtn(b, '');
      if (ok) U.toast('Профиль сохранён');
      else if (!cards().some((c) => c.id === pid)) m.close();
      return ok;
    };
    const m = U.modal({
      title: 'Изменить профиль',
      wide: true,
      body,
      actions: [
        { label: 'Отмена', kind: 'ghost' },
        { label: 'Сохранить', kind: 'pri', onClick: async (b) => ((await save(b)) ? undefined : false) },
      ],
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (await save(U.$('.modal-f .btn.pri', m.el))) m.close();
    });
    const del = U.$('.pf-del', body);
    del.addEventListener('click', async () => {
      if (busy) return;
      const nm = P.name(now());
      if (!(await U.confirm(`Удалить профиль «${nm}»? Его слова, статистика и настройки удалятся навсегда.`, 'Удалить', true))) return;
      if (busy) return;
      busy = true;
      busyBtn(del, 'Удаляю…');
      const saveB = U.$('.modal-f .btn.pri', m.el);
      if (saveB) saveB.setAttribute('aria-disabled', 'true');
      let ok = false;
      try {
        ok = await A.S.deleteProfile(pid);
      } catch (e) {
        console.error(e);
        U.toast('Не удалось удалить профиль — попробуй ещё раз', 'bad');
      }
      busy = false;
      if (ok) {
        m.close();
        U.toast(`Профиль «${nm}» удалён`);
        return;
      }
      busyBtn(del, '');
      if (saveB) saveB.removeAttribute('aria-disabled');
    });
  };

  let draft = null;
  let draftDef = null;
  let draftErr = {};
  let formBusy = false;
  let gateBusy = null;
  let gateKind = '';
  let gateRoot = null;
  let gateFocus = null;

  const gateHead = (id, kicker, title) =>
    `<header class="gate-h"><span class="hanko gate-hanko" aria-hidden="true">活</span><div><p class="kicker">${kicker}</p><h1 id="${id}-h">${title}</h1></div></header>`;

  function legacyText(lg) {
    if (!lg) return '';
    const parts = [];
    if (num(lg.words) > 0) parts.push(U.nf(Math.round(num(lg.words)), U.WORDS));
    if (num(lg.days) > 0) parts.push(`${U.nf(Math.round(num(lg.days)), ['день', 'дня', 'дней'])} занятий`);
    return parts.length ? `Мы нашли сохранённый прогресс: ${parts.join(' и ')}. Он перейдёт в этот профиль.` : '';
  }

  function welcomeHtml(o, legacy) {
    const lg = legacyText(legacy);
    return `<div class="gate gate-welcome"><section class="sheet gate-sheet" aria-labelledby="${o.id}-h">
      ${gateHead(o.id, 'ようこそ · yōkoso', 'Создай профиль')}
      <p class="lead">Тренажёр запомнит твои слова, ошибки и успехи. У каждого свой профиль — у тебя, у друга, у всех, кто занимается здесь.</p>
      ${lg ? `<p class="note gate-legacy">${U.icon('check')}<span>${U.esc(lg)}</span></p>` : ''}
      ${formHtml(o)}
    </section></div>`;
  }

  function pickHtml(o) {
    const full = o.cards.length >= o.max;
    const tile = (c) => {
      const busy = o.busy === c.id;
      const last = c.id === o.last;
      return `<li><button type="button" class="pick${last ? ' is-last' : ''}" data-pid="${U.esc(c.id)}" data-key="pick:${U.esc(c.id)}"${busy ? ' aria-busy="true" aria-disabled="true"' : o.busy ? ' disabled' : ''}>${P.avatar(c, 'lg')}<b class="pick-n">${U.esc(P.name(c))}</b><small class="pick-l">${busy ? 'Открываю…' : U.esc(P.levelText(c.lvl))}</small>${last ? '<span class="tag pick-tag">в прошлый раз</span>' : ''}</button></li>`;
    };
    return `<div class="gate gate-pick"><section class="sheet gate-sheet" aria-labelledby="${o.id}-h">
      ${gateHead(o.id, 'おかえり · okaeri', 'Кто занимается?')}
      <ul class="pick-grid">${o.cards.map(tile).join('')}
        <li><button type="button" class="pick pick-new" data-key="pick-new"${full || o.busy ? ' disabled' : ''}><span class="pick-plus" aria-hidden="true">${U.icon('plus')}</span><b class="pick-n">Новый профиль</b><small class="pick-l">${full ? `Можно создать до ${profilesN(o.max)}` : 'для себя или для друга'}</small></button></li>
      </ul>
    </section></div>`;
  }

  function drawPick(root) {
    const a = document.activeElement;
    const key = a && root.contains(a) && a.dataset ? a.dataset.key : null;
    root.innerHTML = pickHtml({ id: nextId(), cards: cards(), last: lastPid(), max: maxN(), busy: gateBusy });
    const t = key && root.querySelector(`[data-key="${cssq(key)}"]`);
    if (t) t.focus();
  }

  function drawWelcome(root) {
    const def = createDefaults(!!A.S.legacy);
    if (!draft) draft = def;
    else if (draftDef) {
      if (draft.goal === draftDef.goal) draft.goal = def.goal;
      if (String(draft.regs) === String(draftDef.regs)) draft.regs = def.regs;
    }
    draftDef = { goal: def.goal, regs: def.regs };
    const o = Object.assign({ id: nextId(), mode: 'welcome', onChange: (v) => (draft = v), onMark: (f, msg) => (draftErr[f] = msg) }, draft, { goals: def.goals });
    root.innerHTML = welcomeHtml(o, A.S.legacy);
    const form = U.$('form', root);
    const ctl = formCtl(form, o);
    Object.keys(draftErr).forEach((f) => draftErr[f] && ctl.mark(f, draftErr[f]));
    if (formBusy) busyBtn(U.$('.pf-go', form), 'Создаю…');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (formBusy) return;
      const v = ctl.check();
      if (!v) return;
      formBusy = true;
      busyBtn(U.$('.pf-go', form), 'Создаю…');
      let pid = null;
      try {
        pid = await A.S.createProfile(v);
      } catch (err) {
        console.error(err);
        U.toast('Не удалось создать профиль — попробуй ещё раз', 'bad');
      }
      formBusy = false;
      if (pid) {
        draft = draftDef = null;
        draftErr = {};
      }
      const go = U.$('.gate .pf-go', document.getElementById('main'));
      if (go) busyBtn(go, '');
    });
  }

  P.gate = (root) => {
    const S = A.S;
    const kind = S.gate === 'pick' || (S.gate !== 'welcome' && cards().length) ? 'pick' : 'welcome';
    const again = kind === gateKind;
    gateKind = kind;
    gateRoot = root;
    const lost = !document.activeElement || document.activeElement === document.body;
    const offs = [];
    if (kind === 'pick') {
      drawPick(root);
      root.addEventListener('click', async (e) => {
        const b = e.target.closest && e.target.closest('.pick');
        if (!b || !root.contains(b) || b.disabled || gateBusy) return;
        if (b.classList.contains('pick-new')) return P.openCreate();
        gateBusy = b.dataset.pid;
        drawPick(root);
        try {
          await A.S.switchProfile(gateBusy);
        } catch (err) {
          console.error(err);
        }
        gateBusy = null;
        if (gateRoot && gateRoot.isConnected && gateKind === 'pick') drawPick(gateRoot);
      });
    } else {
      drawWelcome(root);
      offs.push(A.bus.on('sync', () => root.isConnected && storeSync(root)));
    }
    root.addEventListener('focusin', (e) => {
      const k = e.target.closest && e.target.closest('[data-key]');
      gateFocus = k && root.contains(k) ? k.dataset.key : null;
    });
    if (lost) {
      const key = again ? gateFocus : kind === 'pick' ? `pick:${S.pid}` : null;
      let t = (key && root.querySelector(`[data-key="${cssq(key)}"]`)) || (!again && kind === 'pick' ? U.$('.pick', root) : null);
      if (t && t.type === 'radio' && !t.checked) t = U.$(`input[name="${cssq(t.name)}"]:checked`, root) || t;
      if (t && !t.disabled) {
        t.focus();
        if (t.classList.contains('pf-name')) t.setSelectionRange(t.value.length, t.value.length);
      }
    }
    return {
      leave() {
        offs.forEach((f) => f());
        if (!A.S.gate) {
          gateKind = '';
          gateRoot = null;
          gateFocus = null;
          draft = draftDef = null;
          draftErr = {};
        }
      },
    };
  };

  const streakOf = (days) => {
    let k = U.today();
    if (!num((days.get(k) || {}).n)) k = U.addDays(k, -1);
    let n = 0;
    while (num((days.get(k) || {}).n)) {
      n++;
      k = U.addDays(k, -1);
    }
    return n;
  };
  const bestRun = (days) => {
    const ks = [];
    days.forEach((d) => {
      if (d && DAYKEY.test(d.date) && num(d.n) > 0) ks.push(d.date);
    });
    ks.sort();
    let best = 0;
    let run = 0;
    let prev = null;
    ks.forEach((k) => {
      if (k !== prev) run = prev && U.addDays(prev, 1) === k ? run + 1 : 1;
      prev = k;
      best = Math.max(best, run);
    });
    return best;
  };

  function metrics(vocab, days, prefs, now) {
    const SRS = A.SRS;
    const L = SRS.lists(vocab, days, now);
    const m = { words: vocab.size, newW: L.newW.length, strong: L.all.filter((v) => SRS.level(v, now) >= 3).length, streak: streakOf(days), best: bestRun(days), total: 0, ok: 0, cl: 0, bad: 0, clean: 0, talk: 0, tame: { c: 0, t: 0 }, keigo: { c: 0, t: 0 }, dlg: 0 };
    days.forEach((d) => {
      if (!d || !DAYKEY.test(d.date)) return;
      const n = num(d.n);
      const ok = num(d.ok);
      m.total += n;
      m.ok += ok;
      m.cl += num(d.cl);
      m.bad += num(d.bad);
      m.talk += num(d.talk);
      if (n > 0 && ok === n) m.clean = Math.max(m.clean, n);
      ['tame', 'keigo'].forEach((g) => {
        const p = d.rg && d.rg[g];
        if (!Array.isArray(p)) return;
        m[g].c += num(p[0]);
        m[g].t += num(p[1]);
      });
    });
    const dlg = prefs && prefs.dlg && typeof prefs.dlg === 'object' ? prefs.dlg : {};
    m.dlg = Object.keys(dlg).filter((id) => typeof dlg[id] === 'number' && Number.isFinite(dlg[id])).length;
    return m;
  }

  const ACH = [
    { k: 'w1', g: '初', t: 'Первое слово', d: 'Добавь в словарь первое слово', v: 'words', n: 1 },
    { k: 'w10', g: '十', t: 'Десять слов', d: '10 слов в словаре', v: 'words', n: 10 },
    { k: 'w100', g: '百', t: 'Сотня слов', d: '100 слов в словаре', v: 'words', n: 100 },
    { k: 's3', g: '続', t: 'Три дня подряд', d: 'Занимайся три дня подряд', v: 'best', n: 3 },
    { k: 's7', g: '週', t: 'Неделя подряд', d: 'Семь дней подряд без пропусков', v: 'best', n: 7 },
    { k: 's30', g: '暦', t: 'Месяц подряд', d: 'Тридцать дней подряд без пропусков', v: 'best', n: 30 },
    { k: 'a100', g: '答', t: 'Сто ответов', d: '100 ответов в упражнениях', v: 'total', n: 100 },
    { k: 'a1000', g: '千', t: 'Тысяча ответов', d: '1000 ответов в упражнениях', v: 'total', n: 1000 },
    { k: 'clean', g: '丸', t: 'Чистый день', d: 'День без ошибок: от 20 ответов, и все верные', v: 'clean', n: 20 },
    { k: 'tame', g: '友', t: 'Свой в тамэгути', d: 'От 85% верных в тамэгути на 50+ ответах', acc: 'tame', min: 0.85 },
    { k: 'keigo', g: '敬', t: 'Кэйго без страха', d: 'От 80% верных в кэйго на 50+ ответах', acc: 'keigo', min: 0.8 },
    { k: 'talk', g: '話', t: 'Разговорчивый', d: '20 реплик в разговоре с Claude', v: 'talk', n: 20 },
    { k: 'dlg', g: '劇', t: 'Сценарист', d: 'Пройди пять диалогов', v: 'dlg', n: 5 },
  ];
  const badges = (m) =>
    ACH.map((a) => {
      if (a.acc) {
        const p = m[a.acc];
        const on = p.t >= 50 && p.c >= a.min * p.t - 1e-9;
        return Object.assign({}, a, { on, prog: p.t < 50 ? `${fmt(p.t)} из 50 ответов` : `точность ${U.pct(p.c / p.t)}, нужно ${U.pct(a.min)}` });
      }
      const v = num(m[a.v]);
      return Object.assign({}, a, { on: v >= a.n, prog: `${fmt(Math.min(v, a.n))} из ${fmt(a.n)}` });
    });

  const sinceText = (ms) => {
    const t = num(ms);
    if (t <= 0) return '';
    const d = new Date(t);
    if (isNaN(d.getTime())) return '';
    return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`;
  };

  function pageHtml(o) {
    const { card, m } = o;
    const nm = P.name(card);
    const full = o.list.length >= o.max;
    const busyAny = !!o.busy;
    const off = busyAny ? ' disabled' : '';
    const earned = o.ach.filter((x) => x.on).length;
    const row = (c) => {
      const cur = c.id === o.active;
      const n = P.name(c);
      const busy = o.busy && o.busy.pid === c.id;
      const btn = cur
        ? `<button type="button" class="btn ghost pf-edit" data-key="row-edit"${off}>${U.icon('pen')}Изменить<span class="sr"> профиль «${U.esc(n)}»</span></button>`
        : busy
        ? `<button type="button" class="btn ghost pf-open" data-pid="${U.esc(c.id)}" data-key="open:${U.esc(c.id)}" aria-busy="true" aria-disabled="true">Открываю…</button>`
        : `<button type="button" class="btn ghost pf-open" data-pid="${U.esc(c.id)}" data-key="open:${U.esc(c.id)}"${off}>Открыть<span class="sr"> профиль «${U.esc(n)}»</span></button>`;
      return `<li class="pf-row${cur ? ' is-cur' : ''}">${P.avatar(c, 'sm')}<span class="pf-row-t"><span class="pf-row-n"><b>${U.esc(n)}</b>${cur ? '<span class="tag ok">сейчас</span>' : ''}</span><small>${U.esc(P.levelText(c.lvl))}</small></span>${btn}</li>`;
    };
    const imp = o.busy && o.busy.imp;
    return `
      <header class="page-h"><p class="kicker">プロフィール · purofīru</p><h1>Профиль</h1></header>
      <section class="sheet pad pf-hero" aria-labelledby="pf-hero-n">
        <div class="pf-hero-av genko">${P.avatar(card, 'xl')}</div>
        <div class="pf-hero-t">
          <h2 class="pf-hero-n" id="pf-hero-n">${U.esc(nm)}</h2>
          <p class="pf-meta"><span class="tag ok">${U.esc(P.levelText(card.lvl))}</span>${o.since ? `<span>в тренажёре с ${U.esc(o.since)}</span>` : ''}</p>
          <p class="pf-store">${U.icon(o.cloud ? 'cloud' : 'device')}<span>${o.cloud ? 'Сохраняется в аккаунте Claude' : 'Сохраняется в этом браузере'}</span></p>
          <div class="row"><button type="button" class="btn ghost pf-edit" data-key="hero-edit"${off}>${U.icon('pen')}Изменить</button><button type="button" class="btn ghost pf-switch" data-key="hero-switch">${U.icon('refresh')}Сменить профиль</button></div>
        </div>
      </section>
      ${o.demo ? `<section class="demo-banner pf-demo"><div>Сейчас показан пример. Добавь свои слова — и здесь появится твой прогресс.</div><a class="btn pri" href="#words">${U.icon('plus')}Добавить слова</a></section>` : ''}
      <section aria-labelledby="pf-prog-h">
        <div class="sec-row"><h2 id="pf-prog-h">Прогресс</h2><a class="btn ghost" href="#stats">Вся статистика${U.icon('chevron')}</a></div>
        <div class="kpis">
          <div class="kpi"><span class="k-l">Слов в словаре</span><b class="k-v">${fmt(m.words)}</b><span class="k-s">новых: ${fmt(m.newW)}</span></div>
          <div class="kpi"><span class="k-l">Знаешь уверенно</span><b class="k-v">${fmt(m.strong)}</b><span class="k-s">${m.words ? U.pct(m.strong / m.words) + ' словаря' : '—'}</span></div>
          <div class="kpi"><span class="k-l">Дней подряд</span><b class="k-v">${fmt(m.streak)}</b><span class="k-s">лучшая серия: ${fmt(m.best)}</span></div>
          <div class="kpi"><span class="k-l">Ответов всего</span><b class="k-v">${fmt(m.total)}</b><span class="k-s">◯ ${fmt(m.ok)} · △ ${fmt(m.cl)} · ✕ ${fmt(m.bad)}</span></div>
        </div>
      </section>
      <section class="sheet pad pf-ach" aria-labelledby="pf-ach-h">
        <h2 id="pf-ach-h">Значки <small>${earned} из ${o.ach.length}</small></h2>
        <ul class="ach">${o.ach
          .map((x) => `<li class="ach-i ${x.on ? 'is-on' : 'is-off'}${x.fresh ? ' fresh' : ''}"><span class="ach-st" aria-hidden="true">${U.esc(x.g)}</span><b class="ach-t">${U.esc(x.t)}</b><span class="ach-d">${U.esc(x.d)}</span><span class="ach-s">${x.on ? 'получено' : `<span class="sr">прогресс </span>${U.esc(x.prog)}`}</span></li>`)
          .join('')}</ul>
      </section>
      <section class="sheet pad pf-list" id="profiles" aria-labelledby="pf-list-h">
        <h2 id="pf-list-h" tabindex="-1" data-key="pf-list-h">${o.cloud ? 'Профили в аккаунте Claude' : 'Профили в этом браузере'} <small>${o.list.length} из ${o.max}</small></h2>
        <ul class="pf-rows">${o.list.map(row).join('')}</ul>
        <div class="row pf-list-acts">
          <button type="button" class="btn ind pf-add" data-key="pf-add"${full || busyAny ? ' disabled' : ''}>${U.icon('plus')}Добавить профиль</button>
          ${imp ? '<button type="button" class="btn ghost pf-imp" data-key="pf-imp" aria-busy="true" aria-disabled="true">Переношу…</button>' : `<button type="button" class="btn ghost pf-imp" data-key="pf-imp"${full || busyAny ? ' disabled' : ''}>${U.icon('upload')}Перенести из файла</button>`}
          <input type="file" accept="application/json,.json" class="pf-file" hidden>
        </div>
        <p class="muted pf-list-n">${full ? `Можно создать до ${profilesN(o.max)}.` : '«Перенести из файла» создаёт профиль из резервной копии тренажёра.'}</p>
      </section>
      <section class="sheet pad pf-invite" aria-labelledby="pf-inv-h">
        <h2 id="pf-inv-h">${U.icon('send')}Как позвать друга</h2>
        <p>Нажми «Поделиться» в Claude и отправь другу ссылку. Он откроет страницу в своём аккаунте и создаст свой профиль — твои слова и статистику он не увидит. Если у друга доступ только для просмотра, его профиль будет храниться в его браузере.</p>
        <p>На одном компьютере тоже можно заниматься вдвоём: добавь ещё один профиль и переключайтесь здесь.</p>
      </section>`;
  }

  let pageBusy = null;
  let pageEl = null;
  let pageCloud = null;
  const shown = new Map();

  function drawPage(el) {
    const S = A.S;
    const card = activeCard();
    pageCloud = inCloud();
    if (!card) {
      el.innerHTML = `<header class="page-h"><p class="kicker">プロフィール · purofīru</p><h1>Профиль</h1></header>
        <section class="sheet pad">${UI.empty('Профиль не выбран', 'Создай профиль — тренажёр будет хранить в нём твои слова и статистику.', '<button type="button" class="btn pri pf-add" data-key="pf-add">Создать профиль</button>')}</section>`;
      return;
    }
    const now = Date.now();
    const vocab = S.demo ? new Map() : S.vocab;
    const days = (S.demo ? S.realDays : S.days) || new Map();
    const m = metrics(vocab, days, S.prefs, now);
    if (!S.demo && UI.streak) m.streak = UI.streak();
    const seen = shown.get(card.id) || new Set();
    shown.set(card.id, seen);
    const ach = badges(m).map((x) => {
      x.fresh = x.on && !seen.has(x.k);
      if (x.on) seen.add(x.k);
      return x;
    });
    el.innerHTML = pageHtml({ card, cloud: pageCloud, demo: !!S.demo, since: sinceText(card.created), m, ach, list: cards(), active: card.id, max: maxN(), busy: pageBusy });
  }

  function refresh(el) {
    const a = document.activeElement;
    const key = a && a !== el && el.contains(a) && a.dataset ? a.dataset.key : null;
    drawPage(el);
    const t = key && el.querySelector(`[data-key="${cssq(key)}"]`);
    if (t && !t.disabled) t.focus({ preventScroll: true });
  }

  function toList(el) {
    const sec = U.$('#profiles', el);
    const h = sec && U.$('h2', sec);
    if (!h) return;
    const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    sec.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    h.focus({ preventScroll: true });
  }

  const refreshShown = () => {
    if (pageEl && pageEl.isConnected) refresh(pageEl);
  };

  async function openFromPage(el, pid) {
    pageBusy = { pid };
    refresh(el);
    try {
      await A.S.switchProfile(pid);
    } catch (e) {
      console.error(e);
    }
    pageBusy = null;
    refreshShown();
  }

  async function importFile(el, input) {
    const f = input.files && input.files[0];
    if (!f || pageBusy) {
      input.value = '';
      return;
    }
    let text;
    try {
      text = await f.text();
    } catch (e) {
      U.toast('Не получилось прочитать файл', 'bad');
      return;
    } finally {
      input.value = '';
    }
    let obj = null;
    try {
      obj = JSON.parse(text);
    } catch (e) {
      U.toast('Это не похоже на резервную копию', 'bad');
      return;
    }
    if (!obj || typeof obj !== 'object') {
      U.toast('Это не файл резервной копии тренажёра.', 'bad');
      return;
    }
    pageBusy = { imp: true };
    refresh(el);
    let pid = null;
    try {
      pid = await A.S.importAsProfile(obj);
    } catch (e) {
      U.toast((e && typeof e.message === 'string' && e.message) || 'Это не файл резервной копии тренажёра.', 'bad');
    }
    pageBusy = null;
    refreshShown();
    if (pid) U.toast('Профиль перенесён из файла');
  }

  A.V.profile = {
    nav: 'profile',
    render(el, ctx) {
      pageEl = el;
      drawPage(el);
      let queued = false;
      const redraw = () => {
        if (queued) return;
        queued = true;
        Promise.resolve().then(() => {
          queued = false;
          if (el.isConnected) refresh(el);
        });
      };
      ['profiles', 'profile', 'vocab', 'record', 'prefs', 'demo'].forEach((ev) => ctx.on(ev, redraw));
      ctx.on('sync', () => {
        if (inCloud() !== pageCloud) redraw();
      });
      el.addEventListener('click', (e) => {
        const b = e.target.closest && e.target.closest('button');
        if (!b || !el.contains(b) || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
        if (b.classList.contains('pf-switch')) return toList(el);
        if (pageBusy) return;
        if (b.classList.contains('pf-edit')) P.openEdit(A.S.pid);
        else if (b.classList.contains('pf-add')) P.openCreate();
        else if (b.classList.contains('pf-imp')) {
          const f = U.$('.pf-file', el);
          if (f) f.click();
        } else if (b.classList.contains('pf-open')) openFromPage(el, b.dataset.pid);
      });
      el.addEventListener('change', (e) => {
        if (e.target.classList && e.target.classList.contains('pf-file')) importFile(el, e.target);
      });
    },
    leave() {
      pageEl = null;
    },
  };
})();
