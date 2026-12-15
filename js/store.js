(function () {
  'use strict';
  const A = window.A;
  const U = A.U;

  const subs = new Map();
  A.bus = {
    on(ev, fn) {
      if (!subs.has(ev)) subs.set(ev, new Set());
      subs.get(ev).add(fn);
      return () => subs.get(ev).delete(fn);
    },
    emit(ev, data) {
      (subs.get(ev) || []).forEach((fn) => {
        try {
          fn(data);
        } catch (e) {
          console.error(e);
        }
      });
    },
  };
  A.profileGen = 0;
  A.bus.on('profile', () => {
    A.profileGen++;
  });

  const S = (A.S = {
    mode: 'loading',
    demo: false,
    vocab: new Map(),
    days: new Map(),
    prefs: {},
    note: undefined,
    syncError: null,
    lastSaved: 0,
    profiles: [],
    pid: null,
    gate: null,
    legacy: null,
  });

  const DEF = {
    furi: 'on',
    kana: true,
    voice: 'airy',
    rate: 0.95,
    autoplay: true,
    goal: 30,
    size: 15,
    newPerDay: 8,
    regs: ['tame', 'teinei', 'keigo', 'slang'],
    ai: 'quick',
    dlg: {},
  };
  const LS = 'kotoba-drill:v1:';
  const USE_WAIT = 8000;
  const LOAD_WAIT = 10000;
  const CAN_WAIT = 3000;
  const STALE = 5 * 60000;
  const NOWRITE_TTL = 7 * U.DAY;
  const NOWRITE_MSG = 'Сохранение в аккаунт Claude недоступно — прогресс хранится в этом браузере';

  let db = null;
  let ns = null;
  let uid = null;
  let slot = 'main';
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const lsGet = (k, d) => {
    try {
      const v = localStorage.getItem(LS + k);
      return v ? JSON.parse(v) : d;
    } catch (e) {
      return d;
    }
  };
  const lsSet = (k, v) => {
    try {
      localStorage.setItem(LS + k, JSON.stringify(v));
      return true;
    } catch (e) {
      return false;
    }
  };
  const lsDel = (k) => {
    try {
      localStorage.removeItem(LS + k);
    } catch (e) {
    }
  };
  const arr = (x) => (Array.isArray(x) ? x : []);
  const num = (x, d) => (typeof x === 'number' && isFinite(x) ? x : d);
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const pairOf = (p) => (Array.isArray(p) ? [num(p[0], 0), num(p[1], 0)] : [0, 0]);
  const isPair = (p) => Array.isArray(p) && num(p[0], null) !== null && num(p[1], null) !== null;
  const pairMap = (m) => {
    if (!isObj(m)) return {};
    const o = {};
    Object.keys(m).forEach((k) => {
      if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') o[k] = isPair(m[k]) ? m[k] : pairOf(m[k]);
    });
    return o;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const TIMEOUT = { timeout: true };
  const withTimeout = (p, ms) => {
    let t;
    const timer = new Promise((r) => {
      t = setTimeout(() => r(TIMEOUT), ms);
    });
    return Promise.race([p, timer]).finally(() => clearTimeout(t));
  };
  const errCode = (e) => (e && typeof e.code === 'string' ? e.code : 'unavailable');
  const NOWRITE = new Set(['invalid_argument', 'transform_error', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed']);

  S.newStats = () => ({ n: 0, ok: 0, cl: 0, bad: 0, a: [0, 0], p: [0, 0], ty: {}, rg: {}, last: 0, lok: 0, h: [], ls: [], srs: A.SRS.blank() });
  const fixWord = (v) => {
    if (!isObj(v.st)) v.st = S.newStats();
    const st = v.st;
    ['n', 'ok', 'cl', 'bad', 'last', 'lok'].forEach((k) => (st[k] = num(st[k], 0)));
    if (!isPair(st.a)) st.a = pairOf(st.a);
    if (!isPair(st.p)) st.p = pairOf(st.p);
    st.ty = pairMap(st.ty);
    st.rg = pairMap(st.rg);
    if (!Array.isArray(st.h)) st.h = [];
    else if (!st.h.every(Array.isArray)) st.h = st.h.filter(Array.isArray);
    if (!Array.isArray(st.ls)) st.ls = [];
    const b = A.SRS.blank();
    const s = isObj(st.srs) ? st.srs : (st.srs = {});
    Object.keys(b).forEach((k) => {
      if (k === 'up') {
        if (typeof s.up !== 'string') s.up = b.up;
      } else s[k] = num(s[k], b[k]);
    });
    s.ease = U.clamp(s.ease, 1.3, 3);
    return v;
  };
  const fixDay = (d) => {
    const o = Object.assign({ n: 0, ok: 0, cl: 0, bad: 0, ty: {}, rg: {}, w: {}, err: [], talk: 0 }, d);
    ['n', 'ok', 'cl', 'bad', 'talk'].forEach((k) => (o[k] = num(o[k], 0)));
    ['ty', 'rg', 'w'].forEach((k) => (o[k] = pairMap(o[k])));
    if (!Array.isArray(o.err)) o.err = [];
    else if (!o.err.every(isObj)) o.err = o.err.filter(isObj);
    return o;
  };
  const replaceIn = (obj, val) => {
    Object.keys(obj).forEach((k) => delete obj[k]);
    Object.assign(obj, val);
  };
  const maxDlg = (a, b) => {
    const o = {};
    [a, b].forEach((m) => {
      if (!isObj(m)) return;
      Object.keys(m).forEach((k) => {
        const v = m[k];
        if (typeof v === 'number' && isFinite(v) && (!(k in o) || v > o[k])) o[k] = v;
      });
    });
    return o;
  };

  S.MAX_PROFILES = 8;
  S.AVATARS = ['猫', '犬', '狐', '狸', '熊', '兎', '鳥', '龍', '桜', '竹', '月', '星', '山', '海', '火', '侍'];
  S.COLORS = [
    { k: 'shu', ru: 'Киноварь' },
    { k: 'ai', ru: 'Индиго' },
    { k: 'matcha', ru: 'Матча' },
    { k: 'sakura', ru: 'Сакура' },
    { k: 'kin', ru: 'Охра' },
    { k: 'sora', ru: 'Небо' },
    { k: 'murasaki', ru: 'Фиалка' },
    { k: 'sumi', ru: 'Тушь' },
  ];
  S.LEVELS = [
    { k: 'n5', ru: 'Новичок', jp: 'N5', hint: 'Только начинаю', furi: 'on', newPerDay: 5 },
    { k: 'n4', ru: 'Начальный', jp: 'N4', hint: 'Знаю базу', furi: 'on', newPerDay: 8 },
    { k: 'n3', ru: 'Средний', jp: 'N3', hint: 'Читаю простые тексты', furi: 'hover', newPerDay: 10 },
    { k: 'n2', ru: 'Продвинутый', jp: 'N2', hint: 'Свободно читаю и говорю', furi: 'hover', newPerDay: 12 },
    { k: 'n1', ru: 'Свободный', jp: 'N1', hint: 'Почти как носитель', furi: 'off', newPerDay: 15 },
  ];
  S.GOALS = [10, 15, 20, 30, 50, 80, 120];
  const AVS = new Set(S.AVATARS);
  const COLS = new Set(S.COLORS.map((c) => c.k));
  const LVL = new Map(S.LEVELS.map((l) => [l.k, { furi: l.furi, newPerDay: l.newPerDay }]));
  const GOALS = S.GOALS.slice();
  const FORM_KEYS = ['goal', 'regs', 'furi', 'newPerDay'];
  const okPid = (p) => typeof p === 'string' && /^(main|p[a-z0-9]{6,12})$/.test(p);
  S.cleanName = (s) =>
    Array.from(
      String(s == null ? '' : s)
        .replace(/[\p{Cc}\p{Cf}]/gu, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
      .slice(0, 24)
      .join('')
      .trim();
  function cardOf(x) {
    if (!isObj(x) || !okPid(x.id)) return null;
    const av = isObj(x.av) ? x.av : {};
    return {
      id: x.id,
      name: (typeof x.name === 'string' && S.cleanName(x.name)) || 'Без имени',
      av: { k: AVS.has(av.k) ? av.k : '猫', c: COLS.has(av.c) ? av.c : 'shu' },
      lvl: LVL.has(x.lvl) ? x.lvl : 'n4',
      created: num(x.created, 0),
      upd: num(x.upd, 0),
      v: 1,
    };
  }
  function tidy(list) {
    const by = new Map();
    list.forEach((c) => {
      const o = by.get(c.id);
      if (!o || c.upd > o.upd) by.set(c.id, c);
    });
    return Array.from(by.values())
      .sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .slice(0, S.MAX_PROFILES);
  }
  S.profile = () => S.profiles.find((c) => c.id === S.pid) || null;
  const sfx = (pid) => (pid === 'main' ? '' : '.' + pid);
  const pfx = (pid) => (pid === 'main' ? '' : 'p.' + pid + ':');
  const spaceId = () => uid || 'anon';
  const home = (id) => `data/users/${id}`;
  const prefsPath = (id, pid) => `${home(id)}/profile${sfx(pid)}`;
  const vocabPath = (id, pid) => `${home(id)}/vocab${sfx(pid)}`;
  const logPath = (id, pid) => `${home(id)}/log${sfx(pid)}`;
  const cardPath = (id, pid) => `${home(id)}/meta/profiles/${pid}`;
  const keyPath = (id, pid, key) => (key === 'p' ? prefsPath(id, pid) : key[0] === 'w' ? `${vocabPath(id, pid)}/words/${key.slice(2)}` : `${logPath(id, pid)}/days/${key.slice(2)}`);
  const cardsCol = (dbNs, id) => dbNs.doc(`${home(id)}/meta`).collection('profiles');

  const jKey = (id, pid) => 'journal:' + (id || 'anon') + (pid && pid !== 'main' ? ':' + pid : '');
  let journal = new Set();
  let journalDirty = false;
  let localOk = true;
  let merging = null;
  const journalAdd = (k) => {
    if (journal.has(k)) return;
    journal.add(k);
    journalDirty = true;
  };
  const saveJournal = () => {
    if (journalDirty && localOk) journalDirty = !lsSet(jKey(uid, slot), Array.from(journal));
  };
  const clearJournals = () => {
    merging = null;
    lsDel(jKey(uid, slot));
    lsDel(jKey(null, slot));
  };
  const mergedSaved = (key) => {
    if (!merging || !merging.delete(key)) return;
    if (!merging.size) clearJournals();
    else lsSet(jKey(uid, slot), Array.from(merging));
  };

  let loadedAt = 0;
  let touched = new Set();
  const hasClaude = () => !!(window.claude && typeof window.claude.use === 'function');
  const use = (name) => {
    try {
      return Promise.resolve(window.claude.use(name)).catch(() => null);
    } catch (e) {
      return Promise.resolve(null);
    }
  };
  const ask = async (f) => {
    try {
      return await f();
    } catch (e) {
      return null;
    }
  };

  async function account(r) {
    const dbNs = r && r[0];
    const userNs = r && r[1];
    const id = dbNs && userNs ? await ask(() => userNs.id()) : null;
    if (!id) return { note: 'signed-out' };
    const can = await withTimeout(ask(() => userNs.can('data.write')), CAN_WAIT);
    if (can === false) return { id, note: 'no-write' };
    const nw = lsGet('nowrite', null);
    if (isObj(nw) && nw.uid === id && Date.now() - num(nw.at, 0) < NOWRITE_TTL && can !== true) return { id, note: 'no-write' };
    return { dbNs, id };
  }

  S.init = async (onStatus) => {
    const lp = lsGet('prefs', {});
    S.prefs = Object.assign(clone(DEF), isObj(lp) ? lp : {});
    S.prefs.dlg = maxDlg(S.prefs.dlg);
    applyPrefs();
    try {
      if (!hasClaude()) startLocal(undefined);
      else {
        if (onStatus) onStatus('Подключаю сохранение прогресса…');
        const who = Promise.all([use('db'), use('user')]).then(account);
        const a = await withTimeout(who, USE_WAIT);
        if (a === TIMEOUT) {
          startLocal('timeout');
          who.then((acc) => connect(acc, null, true)).catch((e) => console.warn('db connect', e));
        } else await connect(a, onStatus, false);
      }
    } catch (e) {
      console.warn('store init', e);
      if (S.mode !== 'cloud') startLocal('error');
    }
    applyPrefs();
    if (S.pid && !S.vocab.size && !S.demo) {
      try {
        S.enterDemo();
      } catch (e) {
        console.error('demo', e);
      }
    }
  };

  async function connect(a, onStatus, late) {
    if (a.id) setUid(a.id);
    if (a.note) return stayLocal(a.note, late);
    const dbNs = a.dbNs;
    const id = a.id;
    if (onStatus) onStatus('Загружаю твои слова…');
    const load = loadCloud(dbNs, id);
    let x;
    try {
      x = await withTimeout(load, LOAD_WAIT);
    } catch (e) {
      console.warn('cloud load failed', e);
      return stayLocal('error', late);
    }
    if (x === TIMEOUT) {
      stayLocal('timeout', late);
      load
        .then(
          (y) => adoptCloud(dbNs, id, y),
          (e) => {
            console.warn('cloud load failed', e);
            if (S.mode === 'local' && S.note === 'timeout') {
              S.note = 'error';
              emitSync();
            }
          }
        )
        .catch((e) => console.warn('cloud adopt failed', e));
      return;
    }
    await adoptCloud(dbNs, id, x);
  }

  function readLocal(pid) {
    const vocab = new Map();
    const days = new Map();
    arr(lsGet(pfx(pid) + 'vocab', [])).forEach((v) => {
      if (isObj(v) && v.id) vocab.set(v.id, fixWord(v));
    });
    arr(lsGet(pfx(pid) + 'days', [])).forEach((d) => {
      if (isObj(d) && d.date) days.set(d.date, fixDay(d));
    });
    return { vocab, days };
  }
  const localPrefs = (pid) => {
    const lp = lsGet(pfx(pid) + 'prefs', {});
    const p = Object.assign(clone(DEF), isObj(lp) ? lp : {});
    p.dlg = maxDlg(p.dlg);
    return p;
  };
  const gateFor = (n) => (!n ? 'welcome' : n > 1 ? 'pick' : null);
  function firstOf(list, sp, moves) {
    if (!list.length) return null;
    if (list.length === 1) return list[0].id;
    const a = lsGet('active:' + sp, null);
    const r = (moves && moves.get(a)) || a;
    return list.some((c) => c.id === r) ? r : list[0].id;
  }
  S.lastPid = () => {
    const r = lsGet('active:' + spaceId(), null);
    return S.profiles.some((c) => c.id === r) ? r : null;
  };
  const legacyOf = () => (S.vocab.size || S.days.size ? { words: S.vocab.size, days: S.days.size } : null);

  function startLocal(note) {
    S.mode = 'local';
    S.note = note;
    const cs = localCards(spaceId());
    S.profiles = cs.list;
    inCloud = cs.flags;
    const pid = firstOf(cs.list, spaceId());
    openLocal(pid || 'main');
    S.pid = pid;
    S.gate = gateFor(cs.list.length);
    S.legacy = pid ? null : legacyOf();
    if (!pid && !S.legacy && !journal.has('p')) S.prefs = clone(DEF);
    emitSync();
  }
  function stayLocal(note, late) {
    if (!late || S.mode !== 'local') return startLocal(note);
    if (S.note !== note) {
      S.note = note;
      emitSync();
    }
  }
  function setUid(id) {
    if (uid === id) return;
    const was = uid;
    uid = id;
    if (S.mode !== 'local' || db) return;
    arr(lsGet(jKey(id, slot), [])).forEach((k) => journal.add(k));
    journalDirty = true;
    saveLocal();
    if (!was) serial(joinSpace);
    emitSync();
  }

  async function readCloud(dbNs, id, pid) {
    const at = Date.now();
    const out = { prefs: null, vocab: new Map(), days: new Map(), seen: new Map(), at };
    let cached = false;
    const note = (snap) => {
      if (snap && snap.metadata && snap.metadata.fromCache) cached = true;
    };
    const prof = await dbNs.doc(prefsPath(id, pid)).get();
    note(prof);
    if (prof.exists) {
      const p = clone(prof.data() || {});
      if (isObj(p.prefs)) out.prefs = p.prefs;
    }
    const words = dbNs.doc(vocabPath(id, pid)).collection('words');
    let last = null;
    for (let guard = 0; guard < 50; guard++) {
      const q = last ? words.where('id', '>', last).orderBy('id').limit(500) : words.orderBy('id').limit(500);
      const snap = await q.get();
      note(snap);
      snap.docs.forEach((d) => {
        const v = clone(d.data() || {});
        if (!v.id) return;
        out.seen.set('w:' + v.id, { t: at, rev: v._rev, n: num(v.st && v.st.n, 0), copy: null });
        delete v._rev;
        out.vocab.set(v.id, fixWord(v));
      });
      if (snap.size < 500) break;
      last = snap.docs[snap.docs.length - 1].id;
    }
    const ds = await dbNs.doc(logPath(id, pid)).collection('days').orderBy('date', 'desc').limit(400).get();
    note(ds);
    ds.docs.forEach((d) => {
      const v = clone(d.data() || {});
      if (!v.date) return;
      out.seen.set('d:' + v.date, { t: at, rev: v._rev, n: num(v.n, 0), copy: null });
      delete v._rev;
      out.days.set(v.date, fixDay(v));
    });
    if (cached) {
      out.at = 0;
      out.seen.forEach((s) => (s.t = 0));
    }
    return out;
  }
  async function readCards(dbNs, id) {
    const snap = await cardsCol(dbNs, id).orderBy('id').limit(50).get();
    const list = [];
    snap.docs.forEach((d) => {
      const c = cardOf(Object.assign({}, d.data() || {}, { id: d.id }));
      if (c) list.push(c);
    });
    return { list: tidy(list), cached: !!(snap.metadata && snap.metadata.fromCache) };
  }
  async function retried(f) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await f();
      } catch (e) {
        const code = errCode(e);
        if (attempt || NOWRITE.has(code) || code === 'quota_exceeded' || code === 'timeout') throw e;
        await sleep(1000 + Math.random() * 2000);
      }
    }
  }
  const inTime = async (p) => {
    const r = await withTimeout(p, LOAD_WAIT);
    if (r === TIMEOUT) throw { code: 'timeout' };
    return r;
  };
  const loadOne = (dbNs, id, pid) => retried(() => readCloud(dbNs, id, pid));
  const loadCloud = (dbNs, id) =>
    retried(async () => {
      const cards = await readCards(dbNs, id);
      const plan = planCards(cards, browserCards(id));
      const pid = wanted(plan.list, null, id, plan.moves) || 'main';
      return { cards, pid, d: await readCloud(dbNs, id, pid) };
    });

  function wanted(list, loaded, id, moves) {
    const m = moves || new Map();
    const has = (p) => list.some((c) => c.id === p);
    const cur = m.get(S.pid) || S.pid;
    if (cur && has(cur)) return cur;
    if (!list.length) return null;
    return has(loaded) && !m.has(loaded) ? loaded : firstOf(list, id, m);
  }

  async function adoptCloud(dbNs, id, x) {
    for (let round = 0; round < 5; round++) {
      if (S.mode === 'cloud') return;
      const seq = actSeq;
      const plan = planCards(x.cards, browserCards(id));
      const want = wanted(plan.list, x.pid, id, plan.moves);
      const pid = want || 'main';
      if (pid !== x.pid) {
        let d = null;
        try {
          d = await withTimeout(loadOne(dbNs, id, pid), LOAD_WAIT);
        } catch (e) {
          console.warn('cloud load failed', e);
        }
        if (!d || d === TIMEOUT) {
          if (S.mode === 'loading') startLocal('error');
          else if (S.mode === 'local' && S.note === 'timeout') {
            S.note = 'error';
            emitSync();
          }
          return;
        }
        x = { cards: x.cards, pid, d };
      }
      const y = x;
      const done = await serial(() => {
        if (S.mode === 'cloud') return true;
        if (actSeq !== seq) return false;
        takeCloud(dbNs, id, y, plan, want);
        return true;
      });
      if (done) return;
    }
  }

  function takeCloud(dbNs, id, x, plan, want) {
    const late = S.mode === 'local';
    rekey(plan.moves, false);
    const prevPid = S.pid;
    const prevGate = S.gate;
    const pid = want || 'main';
    const swapped = late && prevPid != null && plan.swapped.has(prevPid);
    const same = late && slot === pid && !plan.swapped.has(pid);
    actSeq++;
    let gate;
    if (!late || !want) gate = gateFor(want ? plan.list.length : 0);
    else if (prevGate === 'welcome' || prevPid !== want || swapped) gate = gateFor(plan.list.length);
    else gate = prevGate === 'pick' && plan.list.length < 2 ? null : prevGate;
    if (!same) leave(true);
    forget(plan.gone);
    S.profiles = plan.list;
    inCloud = plan.flags;
    if (!x.cards.cached) putLocalCards();
    S.pid = want;
    S.gate = gate;
    const wasDemo = adopt(dbNs, id, pid, x.d, same, plan.made.has(pid));
    settle();
    if (late) {
      A.bus.emit('profiles');
      if (S.pid !== prevPid || S.gate !== prevGate || swapped) A.bus.emit('profile', { pid: S.pid });
      if (!same || wasDemo !== S.demo) A.bus.emit('demo', S.demo);
      A.bus.emit('vocab', same ? { reload: true } : { reload: true, profile: true });
      A.bus.emit('prefs');
      U.toast('Сохранение в аккаунте Claude подключено');
    }
    pushCards(plan.push);
    emitSync(late);
  }

  function adopt(dbNs, id, pid, d, late, made) {
    saveLocal.flush();
    const keys = new Set([...arr(lsGet(jKey(id, pid), [])), ...arr(lsGet(jKey(null, pid), [])), ...(late ? journal : [])]);
    const local = !keys.size ? null : late ? { vocab: S.demo ? new Map() : S.vocab, days: S.demo ? S.realDays || new Map() : S.days } : readLocal(pid);
    const wasDemo = late && S.demo;
    const sample = { vocab: S.vocab, days: S.days };
    const mine = late ? S.prefs : S.pid || keys.has('p') ? localPrefs(pid) : clone(DEF);
    const kept = {};
    if (late)
      touched.forEach((k) => {
        if (k in mine) kept[k] = mine[k];
      });
    else if (made && keys.has('p') && d.prefs)
      FORM_KEYS.forEach((k) => {
        if (k in mine) kept[k] = mine[k];
      });
    const keepTouched = late ? touched : new Set();
    ns = dbNs;
    uid = id;
    newGen(dbNs, pid);
    touched = keepTouched;
    d.seen.forEach((v, k) => seen.set(k, v));
    loadedAt = d.at;
    S.vocab = d.vocab;
    S.days = d.days;
    S.demo = false;
    S.realDays = null;
    S.mode = 'cloud';
    S.note = undefined;
    S.syncError = null;
    const cloudDlg = d.prefs && d.prefs.dlg;
    const cloudPrefs = d.prefs ? Object.assign(clone(DEF), d.prefs) : null;
    S.prefs = d.prefs ? Object.assign(clone(DEF), d.prefs, kept) : mine;
    S.prefs.dlg = !d.prefs || keys.has('p') || 'dlg' in kept ? maxDlg(cloudDlg, mine.dlg) : maxDlg(cloudDlg);
    const formKept = !late && !!cloudPrefs && Object.keys(kept).some((k) => JSON.stringify(kept[k]) !== JSON.stringify(cloudPrefs[k]));
    const pushPrefs = (late && touched.size > 0) || (d.at > 0 && (JSON.stringify(S.prefs.dlg) !== JSON.stringify(maxDlg(cloudDlg)) || (!d.prefs && keys.has('p')) || formKept));
    if (S.pid) lsSet(pfx(pid) + 'prefs', S.prefs);
    applyPrefs();
    const write = [];
    keys.forEach((k) => {
      const kid = String(k).slice(2);
      if (k[0] === 'w') {
        const l = local.vocab.get(kid);
        const c = S.vocab.get(kid);
        if (l && (!c || l.st.n > c.st.n || (l.st.n === c.st.n && JSON.stringify(l) !== JSON.stringify(c)))) {
          S.vocab.set(kid, l);
          pushOp(kid, { t: 'put', v: clone(l) });
          write.push(k);
        } else if (!l && c) {
          S.vocab.delete(kid);
          write.push(k);
        }
      } else if (k[0] === 'd') {
        const l = local.days.get(kid);
        const c = S.days.get(kid);
        if (l && (!c || l.n > c.n)) {
          snapBase(kid, c);
          S.days.set(kid, l);
          write.push(k);
        }
      }
    });
    if (pushPrefs) write.push('p');
    if (write.length) {
      merging = new Set(write);
      if (lsSet(jKey(id, pid), write)) lsDel(jKey(null, pid));
    } else if (keys.size) clearJournals();
    write.forEach((k) => mark(k));
    if (late && wasDemo && !S.vocab.size) {
      S.realDays = S.days;
      S.vocab = sample.vocab;
      S.days = sample.days;
      S.demo = true;
    }
    emitSync();
    return wasDemo;
  }

  const wordsCol = () => db.doc(vocabPath(uid, slot)).collection('words');
  const daysCol = () => db.doc(logPath(uid, slot)).collection('days');
  const profDoc = () => db.doc(prefsPath(uid, slot));

  let dirty = new Map();
  let gen = { busy: new Set(), inFlight: 0 };
  let failed = new Set();
  let parked = new Map();
  let pumpTimer = null;
  let pauseUntil = 0;
  let flushWaiters = [];
  let quotaWarned = false;
  let nowriteChecked = false;
  const MAXF = 3;
  let seen = new Map();
  let ops = new Map();
  const writing = new Map();
  const hold = (path) => {
    let done;
    const t = new Promise((r) => (done = r));
    writing.set(path, t);
    return () => {
      if (writing.get(path) === t) writing.delete(path);
      done();
    };
  };
  const track = (path, p) => {
    const free = hold(path);
    Promise.resolve(p).then(free, free).then(pump);
    return p;
  };
  const rev = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const refOf = (key) => (key === 'p' ? profDoc() : (key[0] === 'w' ? wordsCol() : daysCol()).doc(key.slice(2)));
  const ownVocab = () => (S.demo ? null : S.vocab);
  const ownDays = () => (S.demo ? S.realDays : S.days);
  const dataOf = (key) => {
    if (key === 'p') return { prefs: S.prefs, v: 1 };
    const m = key[0] === 'w' ? ownVocab() : ownDays();
    return (m && m.get(key.slice(2))) || null;
  };
  const pushOp = (id, op) => {
    if (!db || S.demo) return;
    const l = ops.get(id);
    if (l) l.push(op);
    else ops.set(id, [op]);
  };
  const seenOf = (key) => seen.get(key) || { t: loadedAt, rev: undefined, n: 0, copy: null };
  const snapBase = (k, cur) => {
    if (!db || S.demo) return;
    const key = 'd:' + k;
    const s = seenOf(key);
    if (s.copy) return;
    s.copy = cur ? clone(cur) : fixDay({ date: k });
    seen.set(key, s);
  };
  const taken = (key) => writing.has(keyPath(uid, slot, key));

  function mark(key) {
    if (!db || !S.pid) return;
    const prev = dirty.get(key) || parked.get(key);
    parked.delete(key);
    dirty.set(key, { at: Math.max(Date.now() + 700, prev ? prev.at : 0), tries: prev ? prev.tries : 0 });
    pump();
  }
  const runnable = (now) => {
    if (!db || pauseUntil > now) return false;
    for (const [k, j] of dirty) if (j.at <= now && !gen.busy.has(k) && !taken(k)) return true;
    return false;
  };
  function pump() {
    clearTimeout(pumpTimer);
    pumpTimer = null;
    const now = Date.now();
    if (db && pauseUntil <= now) {
      for (const [key, job] of dirty) {
        if (gen.inFlight >= MAXF) break;
        if (gen.busy.has(key) || job.at > now || taken(key)) continue;
        dirty.delete(key);
        run(key, job);
      }
    }
    if (db && dirty.size) {
      let next = Infinity;
      dirty.forEach((j, k) => {
        if (!gen.busy.has(k) && !taken(k)) next = Math.min(next, Math.max(j.at, pauseUntil));
      });
      if (next < Infinity) pumpTimer = setTimeout(pump, Math.max(60, Math.min(next - now, 1000)));
    }
    if (flushWaiters.length && !gen.inFlight && !runnable(now)) flushWaiters.splice(0).forEach((f) => f());
    emitSync();
  }
  function cardStill(g) {
    if (g.gone) return Promise.resolve(false);
    const c = S.profiles.find((x) => x.id === g.pid);
    if (!c || !g.pid || !inCloud.has(g.pid) || Date.now() - (g.cardAt || 0) < STALE) return Promise.resolve(true);
    if (!g.cardRead) {
      const p = (async () => {
        let snap = null;
        try {
          snap = await withTimeout(cardsCol(ns, uid).doc(g.pid).get(), LOAD_WAIT);
        } catch (e) {
          console.warn('profile card', g.pid, e);
        }
        g.cardAt = Date.now();
        if (!snap || snap === TIMEOUT || (snap.metadata && snap.metadata.fromCache)) return true;
        const x = snap.exists ? snap.data() : null;
        if (isObj(x) && num(x.created, 0) === c.created) return true;
        g.gone = true;
        return false;
      })();
      g.cardRead = p;
      p.then(() => {
        if (g.cardRead === p) g.cardRead = null;
      });
    }
    return g.cardRead;
  }
  async function run(key, job) {
    const g = gen;
    const my = db;
    const free = hold(keyPath(uid, slot, key));
    g.inFlight++;
    g.busy.add(key);
    try {
      if (!(await cardStill(g))) {
        if (db === my) parked.set(key, job);
        lost(g);
        return;
      }
      if (db !== my) return;
      const ref = refOf(key);
      if (key !== 'p' && dataOf(key) != null) await reconcile(key, ref, my);
      if (db !== my) return;
      const data = dataOf(key);
      const nOps = key[0] === 'w' ? (ops.get(key.slice(2)) || []).length : 0;
      let body = null;
      if (data == null) await ref.delete();
      else {
        body = clone(data);
        if (key !== 'p') body._rev = rev();
        await ref.set(body);
      }
      if (db !== my) return;
      saved(key, body, nOps);
    } catch (e) {
      if (db === my) failedWrite(key, job, e);
    } finally {
      g.inFlight--;
      g.busy.delete(key);
      free();
      pump();
    }
  }
  function saved(key, body, nOps) {
    if (key !== 'p') {
      const day = key[0] === 'd';
      seen.set(key, body ? { t: Date.now(), rev: body._rev, n: num(day ? body.n : body.st && body.st.n, 0), copy: day ? body : null } : { t: Date.now(), rev: undefined, n: 0, copy: null });
      const id = key.slice(2);
      const l = ops.get(id);
      if (!day && l) {
        l.splice(0, nOps);
        if (!l.length) ops.delete(id);
      }
      if (!body && parked.size) {
        parked.forEach((j, k) => dirty.set(k, j));
        parked.clear();
      }
    }
    failed.delete(key);
    if (!failed.size) {
      S.syncError = null;
      quotaWarned = false;
    }
    mergedSaved(key);
    S.lastSaved = Date.now();
    wrote();
  }
  function wrote() {
    if (nowriteChecked) return;
    nowriteChecked = true;
    const nw = lsGet('nowrite', null);
    if (isObj(nw) && nw.uid === uid) lsDel('nowrite');
  }
  function failedWrite(key, job, e) {
    const code = errCode(e);
    console.warn('save failed', key, code, e);
    if (NOWRITE.has(code)) {
      toLocal('no-write', NOWRITE_MSG, code === 'invalid_argument');
      return;
    }
    failed.add(key);
    S.syncError = code;
    if (code === 'quota_exceeded') {
      if (!dirty.has(key)) parked.set(key, job);
      if (!quotaWarned) {
        quotaWarned = true;
        U.toast('Облачное хранилище заполнено: часть данных не сохранилась', 'bad');
      }
      return;
    }
    job.tries++;
    const wait = Math.min(60000, 3000 * Math.pow(2, job.tries - 1)) * (0.8 + Math.random() * 0.4);
    const nj = dirty.get(key) || job;
    nj.tries = job.tries;
    nj.at = Math.max(nj.at, Date.now() + wait);
    dirty.set(key, nj);
    if (code === 'resource_exhausted') pauseUntil = Math.max(pauseUntil, Date.now() + wait);
  }

  function toLocal(note, msg, remember) {
    if (!db) return;
    const keys = new Set([...dirty.keys(), ...gen.busy, ...failed, ...parked.keys()]);
    db = null;
    clearTimeout(pumpTimer);
    pumpTimer = null;
    dirty.clear();
    failed.clear();
    parked.clear();
    seen.clear();
    ops.clear();
    gen = { busy: new Set(), inFlight: 0, pid: slot };
    pauseUntil = 0;
    merging = null;
    S.mode = 'local';
    S.note = note;
    S.syncError = null;
    if (remember && uid) lsSet('nowrite', { uid, at: Date.now() });
    journal = new Set(arr(lsGet(jKey(uid, slot), [])));
    journalDirty = false;
    localOk = true;
    keys.forEach(journalAdd);
    if (S.demo) saveJournal();
    else {
      saveLocal();
      saveLocal.flush();
    }
    if (msg) U.toast(msg, 'bad');
    flushWaiters.splice(0).forEach((f) => f());
    emitSync();
  }

  async function reconcile(key, ref, my) {
    const s = seenOf(key);
    if (Date.now() - s.t < STALE) return;
    const snap = await ref.get();
    if (db !== my) return;
    if (snap.metadata && snap.metadata.fromCache) return;
    const c = snap.exists ? clone(snap.data() || {}) : null;
    const id = key.slice(2);
    const day = key[0] === 'd';
    const cr = c ? c._rev : undefined;
    const cn = c ? num(day ? c.n : c.st && c.st.n, 0) : 0;
    if (c) delete c._rev;
    const copy = day ? fixDay(c ? clone(c) : { date: id }) : null;
    if (c && (cr !== s.rev || cn !== s.n)) {
      if (day) mergeDay(id, c, s.copy);
      else mergeWord(id, c);
    }
    seen.set(key, { t: Date.now(), rev: cr, n: cn, copy });
  }
  const errKey = (e) => (isObj(e) ? `${e.ts}|${e.id}|${e.ty}` : '');
  function mergeDay(k, c, base) {
    const days = ownDays();
    const live = days && days.get(k);
    if (!live) return;
    let m;
    if (!base) {
      if (num(c.n, 0) <= num(live.n, 0)) return;
      m = fixDay(c);
    } else {
      const b = fixDay(base);
      m = fixDay(c);
      ['n', 'ok', 'cl', 'bad', 'talk'].forEach((f) => (m[f] = Math.max(0, m[f] + num(live[f], 0) - b[f])));
      ['ty', 'rg', 'w'].forEach((f) => {
        Object.keys(live[f] || {}).forEach((x) => {
          const l = pairOf(live[f][x]);
          const o = pairOf(b[f][x]);
          const t = pairOf(m[f][x]);
          if (l[0] !== o[0] || l[1] !== o[1]) m[f][x] = [Math.max(0, t[0] + l[0] - o[0]), Math.max(0, t[1] + l[1] - o[1])];
        });
      });
      const old = new Set(b.err.map(errKey));
      const have = new Set(m.err.map(errKey));
      arr(live.err).forEach((e) => {
        if (!old.has(errKey(e)) && !have.has(errKey(e))) m.err.push(e);
      });
      m.err.sort((x, y) => num(x && x.ts, 0) - num(y && y.ts, 0));
      if (m.err.length > 80) m.err.splice(0, m.err.length - 80);
    }
    m.date = k;
    replaceIn(live, m);
    merged();
  }
  function mergeWord(id, c) {
    const vocab = ownVocab();
    const live = vocab && vocab.get(id);
    if (!live) return;
    const m = fixWord(c);
    m.id = id;
    (ops.get(id) || []).forEach((op) => applyOp(m, op));
    replaceIn(live, m);
    merged();
  }
  function applyOp(v, op) {
    if (op.t === 'rec') recordWord(v, op.r, op.now);
    else if (op.t === 'patch') Object.assign(v, clone(op.p));
    else if (op.t === 'add') {
      if (Array.isArray(op.x) && op.x.length && !(Array.isArray(v.x) && v.x.length)) v.x = clone(op.x);
    } else if (op.t === 'put' && num(op.v.st && op.v.st.n, 0) > v.st.n) replaceIn(v, fixWord(clone(op.v)));
  }
  let mergedTimer = null;
  const merged = () => {
    if (!mergedTimer) mergedTimer = setTimeout(() => {
      mergedTimer = null;
      A.bus.emit('vocab', { sync: true });
    }, 0);
  };

  S.pending = () => dirty.size + gen.inFlight + parked.size + (saveLocal.pending() ? 1 : 0);
  let syncSig = '';
  function emitSync(force) {
    const sig = `${S.mode}|${S.note}|${S.syncError}|${S.pending() > 0}`;
    if (sig === syncSig && !force) return;
    syncSig = sig;
    A.bus.emit('sync');
  }

  const storeCopy = (pid, vocab, days) => {
    const ok1 = lsSet(pfx(pid) + 'vocab', Array.from(vocab.values()));
    const ok2 = lsSet(pfx(pid) + 'days', Array.from(days.values()).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-400));
    return ok1 && ok2;
  };
  const saveLocal = U.debounce(() => {
    if (db || !S.pid) return;
    if (S.demo) {
      saveJournal();
      emitSync();
      return;
    }
    const ok = storeCopy(slot, S.vocab, S.days);
    localOk = ok;
    saveJournal();
    if (!ok && S.syncError !== 'local-full') U.toast('Браузер не сохраняет прогресс — сделай резервную копию в Настройках', 'bad');
    S.syncError = ok ? null : 'local-full';
    if (ok) S.lastSaved = Date.now();
    emitSync();
  }, 400);

  function save(key) {
    if (S.demo || !S.pid) return;
    if (db) mark(key);
    else {
      journalAdd(key);
      saveLocal();
      emitSync();
    }
  }
  S.saveWord = (id) => save('w:' + id);
  S.saveDay = (k) => save('d:' + k);
  function storePrefs() {
    if (!S.pid) return;
    lsSet(pfx(slot) + 'prefs', S.prefs);
    applyPrefs();
    if (db) mark('p');
    else {
      journalAdd('p');
      saveLocal();
      emitSync();
    }
  }
  S.savePrefs = () => {
    if (!S.pid) return;
    storePrefs();
    A.bus.emit('prefs');
  };
  S.setPref = (k, v) => {
    S.prefs[k] = v;
    touched.add(k);
    S.savePrefs();
  };
  function applyPrefs() {
    document.body.dataset.furi = S.prefs.furi || 'on';
  }

  S.flush = () => {
    saveLocal.flush();
    if (!db) return Promise.resolve();
    dirty.forEach((j) => (j.at = 0));
    pauseUntil = 0;
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(t);
        flushWaiters = flushWaiters.filter((f) => f !== done);
        resolve();
      };
      const t = setTimeout(done, 15000);
      flushWaiters.push(done);
      pump();
    });
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') S.flush();
  });
  window.addEventListener('pagehide', () => {
    S.flush();
  });

  let chain = Promise.resolve();
  const serial = (f) => {
    const p = chain.then(f);
    chain = p.then(
      () => {},
      (e) => console.error('profile', e)
    );
    return p;
  };
  const op = (f, fail) =>
    serial(async () => {
      try {
        return await f();
      } catch (e) {
        console.error('profile', e);
        return fail;
      }
    });
  let actSeq = 0;
  let inCloud = new Set();
  const live = () => (S.mode === 'cloud' ? ns : null);

  function localCards(sp) {
    const list = [];
    const flags = new Set();
    arr(lsGet('profiles:' + sp, [])).forEach((x) => {
      const c = cardOf(x);
      if (!c) return;
      list.push(c);
      if (x.cloud === true) flags.add(c.id);
    });
    const t = tidy(list);
    return { list: t, flags: new Set(t.filter((c) => flags.has(c.id)).map((c) => c.id)) };
  }
  const putLocalCards = () => lsSet('profiles:' + spaceId(), S.profiles.map((c) => (inCloud.has(c.id) ? Object.assign({}, c, { cloud: true }) : c)));
  const browserCards = (id) => (S.mode === 'local' && spaceId() === id ? { list: S.profiles, flags: inCloud } : localCards(id));
  function planCards(cloud, mine) {
    const ok = !cloud.cached;
    const by = new Map(cloud.list.map((c) => [c.id, c]));
    const known = new Map(mine.list.concat(cloud.list).map((c) => [c.id, c]));
    const push = [];
    const moves = new Map();
    const gone = [];
    const swapped = new Set();
    const made = new Set();
    mine.list.forEach((l) => {
      const c = by.get(l.id);
      const flag = mine.flags.has(l.id);
      if (c && c.created !== l.created && !flag) {
        const n = movedPid(l, known);
        moves.set(l.id, n);
        made.add(n);
        const m = Object.assign({}, l, { id: n });
        known.set(n, m);
        const o = by.get(n);
        if (!o || m.upd > o.upd) {
          by.set(n, m);
          if (ok) push.push(m);
        }
      } else if (c && c.created !== l.created) {
        swapped.add(l.id);
        if (ok) gone.push(l.id);
      } else if (c) {
        if (l.upd > c.upd) {
          by.set(l.id, l);
          if (ok) push.push(l);
        }
      } else if (!ok || !flag) {
        by.set(l.id, l);
        if (!flag) made.add(l.id);
        if (ok) push.push(l);
      } else gone.push(l.id);
    });
    const list = tidy(Array.from(by.values()));
    const ids = new Set(list.map((c) => c.id));
    const flags = ok ? cloud.list.map((c) => c.id) : Array.from(mine.flags);
    return { list, flags: new Set(flags.filter((p) => ids.has(p))), push: push.filter((c) => ids.has(c.id)), moves, gone, swapped, made };
  }
  function movedPid(c, known) {
    const p = 'p' + ('00000000' + Math.max(0, Math.floor(c.created)).toString(36)).slice(-8);
    const o = known.get(p);
    return okPid(p) && (!o || o.created === c.created) ? p : newPid(new Set(known.keys()));
  }
  function rekey(moves, anon) {
    if (!moves.size) return;
    saveLocal.flush();
    const sp = spaceId();
    moves.forEach((to, from) => {
      const copied = ['vocab', 'days', 'prefs'].every((k) => {
        const v = lsGet(pfx(from) + k, null);
        return v == null || lsSet(pfx(to) + k, v);
      });
      if (copied && from !== 'main') ['vocab', 'days', 'prefs'].forEach((k) => lsDel(pfx(from) + k));
      (anon && S.pid !== from ? [null] : [uid, null]).forEach((id) => {
        const j = arr(lsGet(jKey(id, from), []));
        if (j.length) lsSet(jKey(id, to), Array.from(new Set(arr(lsGet(jKey(id, to), [])).concat(j))));
        lsDel(jKey(id, from));
      });
      if (!anon && lsGet('active:' + sp, null) === from) lsSet('active:' + sp, to);
      if (S.pid === from) {
        S.pid = to;
        slot = to;
      }
    });
  }
  function forget(pids) {
    pids.forEach((pid) => {
      if (pid !== 'main') ['vocab', 'days', 'prefs'].forEach((k) => lsDel(pfx(pid) + k));
      lsDel(jKey(uid, pid));
      if (pid !== 'main') lsDel(jKey(null, pid));
    });
  }
  function pushCards(list) {
    list.forEach((c) => {
      cardOp(ns, uid, c.id, c, () => S.profiles.some((x) => x.id === c.id))
        .then((code) => {
          if (!code) {
            if (!S.profiles.some((x) => x.id === c.id)) return;
            inCloud.add(c.id);
            putLocalCards();
          } else if (NOWRITE.has(code)) toLocal('no-write', NOWRITE_MSG, code === 'invalid_argument');
        })
        .catch((e) => console.warn('profile card', c.id, e));
    });
  }
  async function cardOp(dbNs, id, pid, card, still) {
    const path = cardPath(id, pid);
    while (writing.has(path)) if ((await withTimeout(writing.get(path), LOAD_WAIT)) === TIMEOUT) return 'timeout';
    const free = hold(path);
    let away = null;
    try {
      for (let attempt = 0; ; attempt++) {
        let code;
        try {
          const ref = cardsCol(dbNs, id).doc(pid);
          const p = card ? ref.set(clone(card)) : ref.delete();
          if ((await withTimeout(p, LOAD_WAIT)) === TIMEOUT) {
            away = p;
            return 'timeout';
          }
          wrote();
          return '';
        } catch (e) {
          code = errCode(e);
          console.warn('profile card', pid, code, e);
        }
        if (attempt || NOWRITE.has(code) || code === 'quota_exceeded') return code;
        await sleep(1000 + Math.random() * 2000);
        if (still && !still()) return 'gone';
      }
    } finally {
      if (away) Promise.resolve(away).then(free, free);
      else free();
    }
  }

  function newGen(dbNs, pid) {
    saveLocal.flush();
    clearTimeout(pumpTimer);
    pumpTimer = null;
    flushWaiters.splice(0).forEach((f) => f());
    db = dbNs ? { doc: (p) => dbNs.doc(p) } : null;
    slot = pid;
    gen = { busy: new Set(), inFlight: 0, pid };
    dirty = new Map();
    failed = new Set();
    parked = new Map();
    seen = new Map();
    ops = new Map();
    merging = null;
    journal = new Set();
    journalDirty = false;
    localOk = true;
    touched = new Set();
    loadedAt = 0;
    quotaWarned = false;
    S.syncError = null;
  }
  function openLocal(pid) {
    newGen(null, pid);
    const l = readLocal(pid);
    S.vocab = l.vocab;
    S.days = l.days;
    S.demo = false;
    S.realDays = null;
    S.prefs = localPrefs(pid);
    journal = new Set(arr(lsGet(jKey(uid, pid), [])));
  }
  function openFresh(pid) {
    newGen(live(), pid);
    loadedAt = Date.now();
    S.vocab = new Map();
    S.days = new Map();
    S.demo = false;
    S.realDays = null;
    S.prefs = clone(DEF);
  }
  function leave(keep) {
    saveLocal.flush();
    if (!db || !keep || !S.pid) return;
    const keys = new Set([...dirty.keys(), ...gen.busy, ...failed, ...parked.keys()]);
    if (!keys.size) return;
    lsSet(pfx(slot) + 'prefs', S.prefs);
    if (storeCopy(slot, ownVocab() || new Map(), ownDays() || new Map())) lsSet(jKey(uid, slot), Array.from(new Set([...arr(lsGet(jKey(uid, slot), [])), ...(merging || []), ...keys])));
    else U.toast('Браузер не сохраняет прогресс — сделай резервную копию в Настройках', 'bad');
  }
  function settle() {
    S.legacy = S.pid ? null : legacyOf();
    if (S.pid && S.gate !== 'pick') lsSet('active:' + spaceId(), S.pid);
    applyPrefs();
    if (S.pid && !S.vocab.size && !S.demo) {
      try {
        S.enterDemo();
      } catch (e) {
        console.error('demo', e);
      }
    }
  }
  function announce() {
    A.bus.emit('profile', { pid: S.pid });
    A.bus.emit('demo', S.demo);
    A.bus.emit('vocab', { reload: true, profile: true });
    A.bus.emit('prefs');
    emitSync(true);
  }

  const newPid = (used) => {
    for (;;) {
      let p = 'p';
      for (let i = 0; i < 8; i++) p += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)];
      if (used ? !used.has(p) : !S.profiles.some((c) => c.id === p)) return p;
    }
  };
  function formPrefs(f, lvl) {
    const L = LVL.get(lvl) || LVL.get('n4');
    const goal = Number(f.goal);
    const regs = Array.isArray(f.regs) ? U.uniq(f.regs.filter((g) => A.JP.REGS.includes(g))) : [];
    return { goal: GOALS.includes(goal) ? goal : DEF.goal, regs: regs.length ? regs : DEF.regs.slice(), furi: L.furi, newPerDay: L.newPerDay };
  }

  let unsure = null;
  async function confirmEmpty(again) {
    const fail = () => {
      U.toast('Не удалось создать профиль — попробуй ещё раз', 'bad');
      return false;
    };
    const my = db;
    let r = null;
    try {
      r = await withTimeout(retried(() => readCards(ns, uid)), LOAD_WAIT);
    } catch (e) {
      console.warn('profile cards', e);
    }
    if (db !== my) return true;
    if (!r || r === TIMEOUT || r.cached) return fail();
    const theirs = r.list.filter((c) => !(again && c.id === again.pid && c.created === again.created));
    if (theirs.length) {
      S.profiles = theirs;
      inCloud = new Set(theirs.map((c) => c.id));
      putLocalCards();
      return true;
    }
    if (loadedAt) return true;
    let d = null;
    try {
      d = await withTimeout(loadOne(ns, uid, 'main'), LOAD_WAIT);
    } catch (e) {
      console.warn('cloud load failed', e);
    }
    if (db !== my) return true;
    if (!d || d === TIMEOUT || !d.at) return fail();
    adopt(ns, uid, 'main', d, false);
    S.legacy = legacyOf();
    return true;
  }

  async function create(f) {
    const name = S.cleanName(f.name);
    if (!name) return null;
    const again = unsure && unsure.space === spaceId() ? unsure : null;
    if (db && !S.profiles.length && !(await confirmEmpty(again))) return null;
    const fail = () => {
      if (!S.pid && S.gate === 'welcome' && S.profiles.length) {
        S.gate = 'pick';
        A.bus.emit('profiles');
        A.bus.emit('profile', { pid: null });
      }
      return null;
    };
    if (S.profiles.length >= S.MAX_PROFILES) {
      U.toast('Можно создать не больше 8 профилей', 'bad');
      return fail();
    }
    actSeq++;
    const first = !S.profiles.length;
    const pid = again && (again.pid === 'main') === first && !S.profiles.some((c) => c.id === again.pid) ? again.pid : first ? 'main' : newPid();
    const now = Date.now();
    const card = cardOf({ id: pid, name, av: f.av, lvl: f.lvl, created: again && again.pid === pid ? again.created : now, upd: now });
    let flagged = false;
    if (db) {
      const code = await cardOp(ns, uid, pid, card);
      unsure = code === 'timeout' ? { space: spaceId(), pid, created: card.created } : null;
      if (!code) flagged = true;
      else if (NOWRITE.has(code)) toLocal('no-write', NOWRITE_MSG, code === 'invalid_argument');
      else {
        U.toast('Не удалось создать профиль — попробуй ещё раз', 'bad');
        return fail();
      }
    }
    S.profiles = tidy(S.profiles.concat(card));
    if (flagged) inCloud.add(pid);
    putLocalCards();
    const over = pid === 'main' && !S.pid && slot === 'main';
    const base = over ? S.prefs : DEF;
    if (over) {
      S.pid = pid;
      if (merging) merging.forEach((k) => mark(k));
    } else {
      await S.flush();
      leave(true);
      S.pid = pid;
      openFresh(pid);
    }
    S.prefs = Object.assign(clone(DEF), base, formPrefs(f, card.lvl));
    S.prefs.dlg = maxDlg(S.prefs.dlg);
    FORM_KEYS.forEach((k) => touched.add(k));
    S.gate = null;
    storePrefs();
    settle();
    A.bus.emit('profiles');
    announce();
    return pid;
  }
  S.createProfile = (form) => op(() => create(isObj(form) ? form : {}), null);

  S.updateProfile = (pid, patch) =>
    op(async () => {
      const card = S.profiles.find((c) => c.id === pid);
      const p = isObj(patch) ? patch : {};
      if (!card) return false;
      const next = clone(card);
      if (p.name != null) {
        next.name = S.cleanName(p.name);
        if (!next.name) return false;
      }
      if (p.av != null) {
        const av = isObj(p.av) ? p.av : {};
        if (!isObj(p.av) || ('k' in av && !AVS.has(av.k)) || ('c' in av && !COLS.has(av.c))) return false;
        next.av = { k: 'k' in av ? av.k : card.av.k, c: 'c' in av ? av.c : card.av.c };
      }
      if (p.lvl != null) {
        if (!LVL.has(p.lvl)) return false;
        next.lvl = p.lvl;
      }
      next.upd = Math.max(Date.now(), card.upd + 1);
      actSeq++;
      if (db) {
        const code = await cardOp(ns, uid, pid, next);
        if (!code) inCloud.add(pid);
        else if (NOWRITE.has(code)) toLocal('no-write', NOWRITE_MSG, code === 'invalid_argument');
        else {
          U.toast('Не удалось сохранить профиль — попробуй ещё раз', 'bad');
          return false;
        }
      }
      S.profiles = tidy(S.profiles.map((c) => (c.id === pid ? next : c)));
      putLocalCards();
      A.bus.emit('profiles');
      return true;
    }, false);

  async function open(pid, keep) {
    await S.flush();
    let d = null;
    if (db) {
      const my = db;
      let r = null;
      try {
        r = await withTimeout(loadOne(ns, uid, pid), LOAD_WAIT);
      } catch (e) {
        console.warn('profile load failed', pid, e);
      }
      if (db === my) {
        if (!r || r === TIMEOUT) {
          U.toast('Не удалось открыть профиль — проверь соединение и попробуй ещё раз', 'bad');
          return false;
        }
        d = r;
      }
    }
    actSeq++;
    leave(keep);
    S.pid = pid;
    S.gate = null;
    if (d) adopt(ns, uid, pid, d, false);
    else openLocal(pid);
    settle();
    announce();
    return true;
  }
  S.switchProfile = (pid) =>
    op(async () => {
      if (pid != null && pid === S.pid) {
        if (S.gate) {
          S.gate = null;
          lsSet('active:' + spaceId(), pid);
          if (!S.vocab.size && !S.demo) {
            settle();
            A.bus.emit('demo', S.demo);
          }
          A.bus.emit('profile', { pid });
        }
        return true;
      }
      if (!S.profiles.some((c) => c.id === pid)) return false;
      return open(pid, true);
    }, false);

  function toEmpty() {
    actSeq++;
    leave(false);
    openFresh('main');
    S.pid = null;
    S.gate = 'welcome';
    S.legacy = null;
    lsDel('active:' + spaceId());
    applyPrefs();
    A.bus.emit('profile', { pid: null });
    emitSync();
  }
  function lost(g) {
    if (g.lost) return;
    g.lost = true;
    serial(async () => {
      if (gen !== g) return;
      const my = db;
      let r = null;
      try {
        r = await withTimeout(readCards(ns, uid), LOAD_WAIT);
      } catch (e) {
        console.warn('profile cards', e);
      }
      if (gen !== g || db !== my) return;
      const sure = !!r && r !== TIMEOUT && !r.cached;
      const card = S.profiles.find((c) => c.id === g.pid);
      if (sure && card && r.list.some((c) => c.id === card.id && c.created === card.created)) {
        g.gone = false;
        g.lost = false;
        parked.forEach((j, k) => dirty.set(k, j));
        parked.clear();
        pump();
        return;
      }
      const here = S.profiles.filter((c) => c.id !== g.pid && !inCloud.has(c.id) && !(sure && r.list.some((x) => x.id === c.id)));
      const list = sure ? tidy(r.list.concat(here)) : S.profiles.filter((c) => c.id !== g.pid);
      actSeq++;
      leave(false);
      forget([g.pid]);
      openFresh('main');
      S.profiles = list;
      inCloud = sure ? new Set(r.list.map((c) => c.id)) : new Set(Array.from(inCloud).filter((p) => p !== g.pid));
      putLocalCards();
      S.pid = null;
      S.gate = list.length ? 'pick' : 'welcome';
      S.legacy = null;
      lsDel('active:' + spaceId());
      applyPrefs();
      U.toast('Этот профиль удалили на другом устройстве', 'bad');
      A.bus.emit('profiles');
      A.bus.emit('profile', { pid: null });
      emitSync(true);
    });
  }
  S.deleteProfile = (pid) =>
    op(async () => {
      if (!S.profiles.some((c) => c.id === pid)) return false;
      if (!db && inCloud.has(pid)) {
        U.toast('Этот профиль хранится в аккаунте Claude — удалить его можно, когда облако снова доступно', 'bad');
        return false;
      }
      if (pid === S.pid) {
        const next = S.profiles.find((c) => c.id !== pid);
        if (next) {
          if (!(await open(next.id, false))) return false;
        } else {
          await S.flush();
          toEmpty();
        }
      }
      actSeq++;
      if (!(await dropProfile(pid))) {
        U.toast('Не удалось удалить профиль — попробуй ещё раз', 'bad');
        if (!S.pid && S.profiles.length && S.gate === 'welcome') {
          S.gate = 'pick';
          A.bus.emit('profile', { pid: null });
        }
        return false;
      }
      S.profiles = S.profiles.filter((c) => c.id !== pid);
      inCloud.delete(pid);
      putLocalCards();
      if (!S.pid && !S.profiles.length && S.gate !== 'welcome') {
        S.gate = 'welcome';
        A.bus.emit('profile', { pid: null });
      }
      A.bus.emit('profiles');
      return true;
    }, false);
  async function dropProfile(pid) {
    if (db) {
      const dbNs = ns;
      const id = uid;
      try {
        await settled(id, pid);
        await wipeProfile(dbNs, id, pid);
        const code = await cardOp(dbNs, id, pid, null);
        if (code) throw { code };
      } catch (e) {
        const code = errCode(e);
        console.warn('profile delete failed', pid, code, e);
        if (!NOWRITE.has(code)) return false;
        toLocal('no-write', NOWRITE_MSG, code === 'invalid_argument');
      }
    }
    ['vocab', 'days', 'prefs'].forEach((k) => lsDel(pfx(pid) + k));
    lsDel(jKey(uid, pid));
    lsDel(jKey(null, pid));
    return true;
  }
  async function settled(id, pid) {
    const pre = [vocabPath(id, pid) + '/', logPath(id, pid) + '/'];
    const own = (p) => p === prefsPath(id, pid) || pre.some((x) => p.startsWith(x));
    const list = Array.from(writing).filter(([p]) => own(p)).map(([, t]) => t);
    if (list.length) await withTimeout(Promise.all(list), 15000);
  }
  async function wipeProfile(dbNs, id, pid) {
    const lists = [
      [dbNs.doc(vocabPath(id, pid)).collection('words'), 'id', vocabPath(id, pid) + '/words/'],
      [dbNs.doc(logPath(id, pid)).collection('days'), 'date', logPath(id, pid) + '/days/'],
    ];
    for (const [col, field, base] of lists) {
      let last = null;
      for (let guard = 0; guard < 100; guard++) {
        const q = last == null ? col.orderBy(field).limit(500) : col.where(field, '>', last).orderBy(field).limit(500);
        const snap = await retried(() => inTime(q.get()));
        const docs = snap.docs.slice();
        await Promise.all(
          [0, 1, 2].map(async () => {
            while (docs.length) {
              const doc = docs.shift();
              try {
                await retried(() => inTime(track(base + doc.id, col.doc(doc.id).delete())));
              } catch (e) {
                docs.length = 0;
                throw e;
              }
            }
          })
        );
        if (snap.size < 500) break;
        last = (snap.docs[snap.docs.length - 1].data() || {})[field];
        if (last == null) break;
      }
    }
    await retried(() => inTime(track(prefsPath(id, pid), dbNs.doc(prefsPath(id, pid)).delete())));
  }

  S.importAsProfile = (obj) => {
    if (!obj || obj.app !== 'kotoba-drill' || !Array.isArray(obj.vocab)) return Promise.reject(new Error('Это не файл резервной копии тренажёра.'));
    return op(async () => {
      const p = isObj(obj.profile) ? obj.profile : {};
      const pid = await create({ name: (typeof p.name === 'string' && S.cleanName(p.name)) || 'Из файла', av: p.av, lvl: p.lvl });
      if (pid) S.importData(obj);
      return pid;
    }, null);
  };

  function joinSpace() {
    if (S.mode !== 'local' || !uid) return;
    actSeq++;
    const sp = spaceId();
    const mine = localCards(sp);
    const own = new Map(mine.list.map((c) => [c.id, c]));
    const known = new Map(S.profiles.concat(mine.list).map((c) => [c.id, c]));
    const moves = new Map();
    const joined = S.profiles.map((c) => {
      const o = own.get(c.id);
      if (!o || o.created === c.created) return c;
      const m = Object.assign({}, c, { id: movedPid(c, known) });
      known.set(m.id, m);
      moves.set(c.id, m.id);
      return m;
    });
    rekey(moves, true);
    const list = tidy(mine.list.concat(joined));
    const ids = new Set(list.map((c) => c.id));
    S.profiles = list;
    inCloud = new Set(Array.from(mine.flags).filter((p) => ids.has(p)));
    putLocalCards();
    A.bus.emit('profiles');
    if (S.pid && ids.has(S.pid)) {
      if (S.gate !== 'pick') lsSet('active:' + sp, S.pid);
      return;
    }
    if (!list.length) return;
    const pid = firstOf(list, sp);
    if (pid !== slot) {
      leave(true);
      openLocal(pid);
    }
    S.pid = pid;
    S.gate = gateFor(list.length);
    settle();
    announce();
  }

  S.has = (id) => S.vocab.has(id);
  S.addWord = (info) => {
    if (S.demo) S.leaveDemo();
    const id = info.id || U.wid(info.w);
    if (S.vocab.has(id)) return { id, existed: true };
    const v = fixWord({
      id,
      w: String(info.w).trim(),
      r: info.r || '',
      m: info.m || '',
      p: info.p || '',
      src: A.D.byId.has(id) ? 'db' : info.src || 'user',
      add: Date.now(),
    });
    if (Array.isArray(info.x) && info.x.length) v.x = info.x;
    S.vocab.set(id, v);
    pushOp(id, { t: 'add', x: v.x });
    S.saveWord(id);
    A.bus.emit('vocab', { add: [id] });
    return { id, existed: false };
  };
  S.addMany = (list) => {
    if (!list.length) return 0;
    if (S.demo) S.leaveDemo();
    const added = [];
    list.forEach((info) => {
      const id = info.id || U.wid(info.w);
      if (S.vocab.has(id)) return;
      const v = fixWord({ id, w: String(info.w).trim(), r: info.r || '', m: info.m || '', p: info.p || '', src: A.D.byId.has(id) ? 'db' : info.src || 'user', add: Date.now() });
      if (Array.isArray(info.x) && info.x.length) v.x = info.x;
      S.vocab.set(id, v);
      pushOp(id, { t: 'add', x: v.x });
      S.saveWord(id);
      added.push(id);
    });
    A.bus.emit('vocab', { add: added });
    return added.length;
  };
  S.removeWord = (id) => {
    if (!S.vocab.has(id)) return;
    S.vocab.delete(id);
    ops.delete(id);
    S.saveWord(id);
    A.bus.emit('vocab', { remove: [id] });
  };
  S.updateWord = (id, patch) => {
    const v = S.vocab.get(id);
    if (!v) return;
    Object.assign(v, patch);
    pushOp(id, { t: 'patch', p: clone(patch) });
    S.saveWord(id);
    A.bus.emit('vocab', { update: [id] });
  };

  S.day = (k) => {
    let d = S.days.get(k);
    if (!d) {
      d = fixDay({ date: k });
      S.days.set(k, d);
    }
    return d;
  };

  function recordWord(v, r, now) {
    const st = fixWord(v).st;
    const act = r.act != null ? r.act : A.SRS.ACTIVE.has(r.ty);
    const gv = r.g === 2 ? 1 : r.g === 1 ? 0.5 : 0;
    st.n++;
    if (r.g === 2) st.ok++;
    else if (r.g === 1) st.cl++;
    else st.bad++;
    const pair = act ? st.a : st.p;
    pair[0] += gv;
    pair[1]++;
    const ty = st.ty[r.ty] || (st.ty[r.ty] = [0, 0]);
    ty[0] += gv;
    ty[1]++;
    if (r.rg) {
      const rg = st.rg[r.rg] || (st.rg[r.rg] = [0, 0]);
      rg[0] += gv;
      rg[1]++;
    }
    st.last = now;
    if (r.g === 2) st.lok = now;
    st.h.push([now, r.g, r.ty]);
    if (st.h.length > 24) st.h.splice(0, st.h.length - 24);
    if (r.sk) {
      st.ls = st.ls.filter((k) => k !== r.sk);
      st.ls.push(r.sk);
      if (st.ls.length > 8) st.ls.shift();
    }
    A.SRS.update(st, r.g, r.ty, now);
  }

  S.record = (r) => {
    if (r.rg && !A.JP.REGS.includes(r.rg)) r = Object.assign({}, r, { rg: '' });
    const now = Date.now();
    const today = U.dayKey(now);
    const gv = r.g === 2 ? 1 : r.g === 1 ? 0.5 : 0;
    const v = r.id ? S.vocab.get(r.id) : null;
    if (v) {
      recordWord(v, r, now);
      pushOp(r.id, { t: 'rec', r: { g: r.g, ty: r.ty, act: r.act, rg: r.rg, sk: r.sk }, now });
      S.saveWord(r.id);
    }
    const d = S.day(today);
    snapBase(today, d);
    d.n++;
    if (r.g === 2) d.ok++;
    else if (r.g === 1) d.cl++;
    else d.bad++;
    const t = d.ty[r.ty] || (d.ty[r.ty] = [0, 0]);
    t[0] += gv;
    t[1]++;
    if (r.rg) {
      const g = d.rg[r.rg] || (d.rg[r.rg] = [0, 0]);
      g[0] += gv;
      g[1]++;
    }
    if (r.id) {
      const w = d.w[r.id] || (d.w[r.id] = [0, 0]);
      w[0] += gv;
      w[1]++;
    }
    if (r.ty === 'chat') d.talk = (d.talk || 0) + 1;
    if (r.g < 2 && (r.q || r.c)) {
      d.err.push({ id: r.id || '', w: r.w || (v && v.w) || '', ty: r.ty, rg: r.rg || '', q: String(r.q || '').slice(0, 90), a: String(r.a || '').slice(0, 60), c: String(r.c || '').slice(0, 90), g: r.g, ts: now });
      if (d.err.length > 80) d.err.splice(0, d.err.length - 80);
    }
    S.saveDay(today);
    A.bus.emit('record', r);
  };

  S.setDialogBest = (id, score) => {
    const dlg = maxDlg(S.prefs.dlg);
    if ((dlg[id] || 0) >= score) return;
    dlg[id] = score;
    S.setPref('dlg', dlg);
  };

  const DEMO = ['食べる', '行く', 'やっぱり', '大丈夫', 'とりあえず', 'お疲れ様です', 'マジ', '確認', '打ち合わせ', '楽しい', '忙しい', '電車', '友達', '約束', '遅れる', '頼む', 'ちょっと', 'すごい', '結局', 'ヤバい', '申し訳ございません', '週末', '忘れる', '片付ける', '眠い', '懐かしい', '締め切り', '飲み会', '面倒くさい', '似合う'];
  S.enterDemo = () => {
    const D = A.D;
    if (S.demo || !S.pid || !D.words.length) return;
    const picked = [];
    DEMO.forEach((w) => {
      const d = D.byW.get(w);
      if (d && d.x.length) picked.push(d);
    });
    const extra = U.shuffle(D.words.filter((w) => w.x.length >= 4 && w.l >= 4 && !picked.includes(w)));
    while (picked.length < 26 && extra.length) picked.push(extra.pop());
    if (!picked.length) return;
    S.realDays = S.days;
    S.vocab = new Map();
    S.days = new Map();
    const now = Date.now();
    const regs = ['tame', 'teinei', 'keigo', 'slang'];
    picked.forEach((d, i) => {
      const v = fixWord({ id: d.id, w: d.w, r: d.r, m: d.m, p: d.p, src: 'db', add: now - (30 - i) * U.DAY });
      if (i % 7 !== 6) {
        const st = v.st;
        const n = 4 + ((i * 7) % 23);
        const acc = [0.92, 0.55, 0.8, 0.7, 0.95, 0.62, 0.86][i % 7];
        st.n = n;
        st.ok = Math.round(n * acc);
        st.cl = Math.round((n - st.ok) / 2);
        st.bad = n - st.ok - st.cl;
        const passiveHeavy = i % 5 === 1;
        st.p = [Math.round(n * 0.6 * Math.min(1, acc + 0.1)), Math.round(n * 0.6)];
        st.a = [Math.round(n * 0.4 * (passiveHeavy ? 0.3 : acc)), Math.round(n * 0.4)];
        regs.forEach((g, k) => {
          const tot = 1 + ((i + k) % 4);
          st.rg[g] = [Math.round(tot * (g === 'keigo' ? acc - 0.25 : acc)), tot];
          if (st.rg[g][0] < 0) st.rg[g][0] = 0;
        });
        st.ty = { choice: [st.p[0], st.p[1]], type: [st.a[0], st.a[1]] };
        const daysAgo = [0, 1, 2, 4, 9, 16, 25][i % 7];
        st.last = now - daysAgo * U.DAY - 3600000;
        st.lok = st.last;
        st.srs = { due: now + ([3, -1, 2, -2, 6, -5, 12][i % 7]) * U.DAY, ivl: [4, 2, 6, 3, 14, 5, 30][i % 7], ease: 2.3 + (i % 3) * 0.2, reps: 2 + (i % 4), lap: i % 3, up: '' };
      }
      S.vocab.set(v.id, v);
    });
    for (let k = 0; k < 42; k++) {
      if (k % 6 === 5 || (k > 20 && k % 4 === 0)) continue;
      const date = U.addDays(U.today(), -k);
      const n = 8 + ((k * 13) % 34);
      const ok = Math.round(n * (0.62 + ((k * 7) % 30) / 100));
      const d = fixDay({ date, n, ok, cl: Math.round((n - ok) / 2), bad: n - ok - Math.round((n - ok) / 2) });
      d.rg = { tame: [Math.round(n * 0.3 * 0.9), Math.round(n * 0.3)], teinei: [Math.round(n * 0.3 * 0.8), Math.round(n * 0.3)], keigo: [Math.round(n * 0.25 * 0.6), Math.round(n * 0.25)], slang: [Math.round(n * 0.15 * 0.85), Math.round(n * 0.15)] };
      d.ty = { choice: [Math.round(n * 0.3 * 0.9), Math.round(n * 0.3)], type: [Math.round(n * 0.3 * 0.7), Math.round(n * 0.3)], scramble: [Math.round(n * 0.2 * 0.8), Math.round(n * 0.2)], style: [Math.round(n * 0.2 * 0.6), Math.round(n * 0.2)] };
      if (k < 10) {
        const v = picked[(k * 3) % picked.length];
        const s = v.x[k % v.x.length];
        if (s) d.err.push({ id: v.id, w: v.w, ty: k % 2 ? 'type' : 'choice', rg: s.g, q: A.JP.plain(s.j), a: k % 2 ? A.JP.toHira(v.r).slice(0, 2) + 'た' : '', c: s.t, g: k % 3 ? 0 : 1, ts: now - k * U.DAY });
      }
      S.days.set(date, d);
    }
    S.demo = true;
  };
  S.leaveDemo = () => {
    if (!S.demo) return;
    S.demo = false;
    S.vocab = new Map();
    S.days = S.realDays || new Map();
    S.realDays = null;
    A.bus.emit('demo', false);
  };

  S.exportData = () => {
    const o = {
      app: 'kotoba-drill',
      v: 1,
      at: Date.now(),
      prefs: S.prefs,
      vocab: S.demo ? [] : Array.from(S.vocab.values()),
      days: S.demo ? [] : Array.from(S.days.values()),
    };
    const c = S.profile();
    if (c) o.profile = { name: c.name, av: { k: c.av.k, c: c.av.c }, lvl: c.lvl };
    return o;
  };
  const okId = (s) => typeof s === 'string' && /^[A-Za-z0-9_.~:@+-]{1,200}$/.test(s) && s !== '.' && s !== '..' && s !== '__proto__' && s !== 'constructor' && s !== 'prototype';
  const okDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const PREF_CHOICES = {
    furi: ['on', 'hover', 'off'],
    voice: ['airy', 'buttery', 'glassy', 'rounded'],
    ai: ['quick', 'default'],
  };
  const cleanPrefs = (p) => {
    const out = {};
    Object.keys(PREF_CHOICES).forEach((k) => {
      if (PREF_CHOICES[k].includes(p[k])) out[k] = p[k];
    });
    ['kana', 'autoplay'].forEach((k) => {
      if (typeof p[k] === 'boolean') out[k] = p[k];
    });
    if (typeof p.rate === 'number' && isFinite(p.rate)) out.rate = U.clamp(p.rate, 0.7, 1.3);
    ['goal', 'size', 'newPerDay'].forEach((k) => {
      if (typeof p[k] === 'number' && isFinite(p[k]) && p[k] > 0) out[k] = p[k];
    });
    if (Array.isArray(p.regs)) {
      const regs = U.uniq(p.regs.filter((g) => A.JP.REGS.includes(g)));
      if (regs.length) out.regs = regs;
    }
    return out;
  };
  S.importData = (obj) => {
    if (!obj || obj.app !== 'kotoba-drill' || !Array.isArray(obj.vocab)) throw new Error('Это не файл резервной копии тренажёра.');
    if (S.demo) S.leaveDemo();
    let nw = 0;
    let nd = 0;
    obj.vocab.forEach((v) => {
      if (!isObj(v) || !okId(v.id) || typeof v.w !== 'string' || !v.w) return;
      const cur = S.vocab.get(v.id);
      if (!cur || ((isObj(v.st) && num(v.st.n, 0)) || 0) > ((cur.st && cur.st.n) || 0)) {
        const nv = fixWord(clone(v));
        delete nv._rev;
        S.vocab.set(v.id, nv);
        pushOp(v.id, { t: 'put', v: clone(nv) });
        S.saveWord(v.id);
        nw++;
      }
    });
    arr(obj.days).forEach((d) => {
      if (!isObj(d) || !okDate(d.date)) return;
      const cur = S.days.get(d.date);
      if (!cur || num(d.n, 0) > (cur.n || 0)) {
        snapBase(d.date, cur);
        const nd2 = fixDay(clone(d));
        delete nd2._rev;
        S.days.set(d.date, nd2);
        S.saveDay(d.date);
        nd++;
      }
    });
    if (isObj(obj.prefs)) {
      const cur = S.prefs;
      const file = cleanPrefs(obj.prefs);
      S.prefs = Object.assign(clone(DEF), cur, file);
      S.prefs.dlg = maxDlg(cur.dlg, obj.prefs.dlg);
      Object.keys(file).concat('dlg').forEach((k) => touched.add(k));
      S.savePrefs();
    }
    A.bus.emit('vocab', { import: true });
    return { words: nw, days: nd };
  };

  async function wipeCloud() {
    const my = db;
    const lists = [
      ['w:', wordsCol, 'id', ownVocab],
      ['d:', daysCol, 'date', ownDays],
    ];
    const get = async (q) => {
      try {
        return await q.get();
      } catch (e) {
        if (NOWRITE.has(errCode(e))) throw e;
        await sleep(2000 + Math.random() * 3000);
        return q.get();
      }
    };
    for (const [pre, col, field, mine] of lists) {
      let last = null;
      for (let guard = 0; guard < 100; guard++) {
        if (db !== my) return;
        const q = last == null ? col().orderBy(field).limit(500) : col().where(field, '>', last).orderBy(field).limit(500);
        const snap = await get(q);
        if (db !== my) return;
        snap.docs.forEach((doc) => {
          const k = pre + doc.id;
          const m = mine();
          if ((m && m.has(doc.id)) || dirty.has(k)) return;
          mark(k);
        });
        if (snap.size < 500) break;
        last = (snap.docs[snap.docs.length - 1].data() || {})[field];
        if (last == null) break;
      }
    }
  }
  S.resetAll = () => {
    if (S.demo || !S.pid) return;
    const keys = new Set([...Array.from(S.vocab.keys(), (id) => 'w:' + id), ...Array.from(S.days.keys(), (k) => 'd:' + k)]);
    S.vocab = new Map();
    S.days = new Map();
    S.realDays = null;
    ops.clear();
    seen.clear();
    lsSet(pfx(slot) + 'vocab', []);
    lsSet(pfx(slot) + 'days', []);
    if (db) {
      [...dirty.keys(), ...gen.busy, ...failed, ...parked.keys()].forEach((k) => k !== 'p' && keys.add(k));
      loadedAt = Infinity;
      keys.forEach(mark);
      wipeCloud().catch((e) => console.warn('reset: listing saved documents failed', e));
    } else {
      journal = new Set();
      journalDirty = false;
      clearJournals();
    }
    S.setPref('dlg', {});
    S.enterDemo();
    A.bus.emit('vocab', { reset: true });
  };
})();
