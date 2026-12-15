(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const JP = A.JP;
  const D = (A.D = {
    ready: false,
    words: [], dialogs: [], styles: [], texts: [], scenes: [],
    byId: new Map(), byW: new Map(), byR: new Map(), altW: new Map(),
    link: { styles: new Map(), texts: new Map(), scenes: new Map(), dialogs: new Map() },
  });

  D.TAGS = {
    basic: 'Базовые', food: 'Еда', drink: 'Напитки', home: 'Дом и быт', family: 'Семья', friends: 'Друзья', love: 'Отношения',
    work: 'Работа', business: 'Бизнес', keigo: 'Кэйго', school: 'Учёба', money: 'Деньги', shopping: 'Покупки', travel: 'Путешествия',
    transport: 'Транспорт', health: 'Здоровье', body: 'Тело', weather: 'Погода', nature: 'Природа', time: 'Время', emotions: 'Эмоции',
    character: 'Характер', hobbies: 'Хобби', media: 'Кино и медиа', tech: 'Техника', sns: 'Соцсети', city: 'Город', sports: 'Спорт',
    clothes: 'Одежда', communication: 'Общение', opinion: 'Мнения', grammar: 'Грамматика', slang: 'Сленг', people: 'Люди',
    places: 'Места', animals: 'Животные', events: 'События',
  };
  D.LEVELS = { 5: 'N5', 4: 'N4', 3: 'N3', 2: 'N2', 1: 'N1', 0: 'вне JLPT' };

  async function fetchJSON(url, onBytes) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    if (!res.body || !res.body.getReader) {
      const t = await res.text();
      onBytes(t.length);
      return JSON.parse(t);
    }
    const reader = res.body.getReader();
    const parts = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      n += value.length;
      onBytes(value.length);
    }
    const all = new Uint8Array(n);
    let o = 0;
    for (const p of parts) {
      all.set(p, o);
      o += p.length;
    }
    return JSON.parse(new TextDecoder().decode(all));
  }

  D.load = async (onProgress) => {
    const files = ['words', 'dialogs', 'styles', 'texts', 'scenes'];
    let bytes = 0;
    const errors = [];
    const res = await Promise.all(
      files.map((f) =>
        fetchJSON(`data/${f}.json`, (n) => {
          bytes += n;
          if (onProgress) onProgress(bytes);
        }).catch((e) => {
          console.warn(e);
          errors.push(f);
          return [];
        })
      )
    );
    D.words = Array.isArray(res[0]) ? res[0] : [];
    D.dialogs = Array.isArray(res[1]) ? res[1] : [];
    D.styles = Array.isArray(res[2]) ? res[2] : [];
    D.texts = Array.isArray(res[3]) ? res[3] : [];
    D.scenes = Array.isArray(res[4]) ? res[4] : [];
    D.errors = errors;
    index();
    D.ready = true;
  };

  const pushMap = (map, k, v) => {
    if (k == null || k === '') return;
    const a = map.get(k);
    if (a) a.push(v);
    else map.set(k, [v]);
  };

  const ruNorm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е');
  const ROW = {};
  [
    ['a', 'あかさたなはまやらわがざだばぱぁゃゎ'],
    ['i', 'いきしちにひみりぎじぢびぴぃ'],
    ['u', 'うくすつぬふむゆるぐずづぶぷぅゅゔ'],
    ['e', 'えけせてねへめれげぜでべぺぇ'],
    ['o', 'おこそとのほもよろをごぞどぼぽぉょ'],
  ].forEach(([v, s]) => {
    for (const ch of s) ROW[ch] = v;
  });
  const VOWEL = { あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o' };
  const looseKana = (s) => {
    let out = '';
    let prev = '';
    for (const ch of String(s || '')) {
      if (ch === 'ー') continue;
      const v = VOWEL[ch];
      const pv = ROW[prev];
      if (v && pv && (v === pv || (v === 'u' && pv === 'o') || (v === 'i' && pv === 'e'))) continue;
      out += ch;
      prev = ch;
    }
    return out;
  };

  function index() {
    D.byId.clear();
    D.byW.clear();
    D.byR.clear();
    D.altW.clear();
    D.words.forEach((w) => {
      if (!w.id) w.id = U.wid(w.w);
      D.byId.set(w.id, w);
      D.byW.set(w.w, w);
      pushMap(D.byR, JP.toHira(w.r || ''), w);
      (w.alt || []).forEach((a) => {
        if (!D.altW.has(a)) D.altW.set(a, w);
      });
      w._m = ruNorm(w.m);
      w._r = looseKana(JP.toHira(w.r || '').replace(/^〜/, ''));
      w.x = Array.isArray(w.x) ? w.x : [];
    });
    Object.values(D.link).forEach((m) => m.clear());
    D.styles.forEach((s) => (s.w || []).forEach((w) => pushMap(D.link.styles, w, s)));
    D.scenes.forEach((s) => (s.w || []).forEach((w) => pushMap(D.link.scenes, w, s)));
    D.dialogs.forEach((d) => (d.words || []).forEach((w) => pushMap(D.link.dialogs, w, d)));
    D.texts.forEach((t) => U.uniq((t.keys || []).map((k) => k.w)).forEach((w) => pushMap(D.link.texts, w, t)));
    D.sentenceCount = U.sum(D.words, (w) => w.x.length);
  }

  D.info = (id) => {
    const v = A.S && A.S.vocab.get(id);
    const d = D.byId.get(id);
    if (!v && !d) return null;
    return {
      id,
      w: (v && v.w) || (d && d.w) || '',
      r: (v && v.r) || (d && d.r) || '',
      m: (v && v.mm) || (d && d.m) || (v && v.m) || '',
      p: (d && d.p) || (v && v.p) || 'n',
      l: d ? d.l : v && v.l != null ? v.l : 3,
      e: (d && d.e) || (v && v.e) || '',
      n: (d && d.n) || '',
      alt: (d && d.alt) || [],
      tags: (d && d.tags) || [],
      inDb: !!d,
    };
  };

  D.sentences = (id) => {
    const out = [];
    const d = D.byId.get(id);
    const v = A.S && A.S.vocab.get(id);
    if (d) d.x.forEach((s, i) => out.push(Object.assign({ k: `${id}:${i}` }, s)));
    if (v && Array.isArray(v.x)) v.x.forEach((s, i) => out.push(Object.assign({ k: `${id}:u${i}`, own: true }, s)));
    return out.filter((s) => s && s.j && s.t && JP.plain(s.j).includes(s.t));
  };

  D.search = (q, limit) => {
    q = String(q || '').trim();
    limit = limit || 30;
    if (!q) return [];
    const res = [];
    const seen = new Set();
    const push = (w, score) => {
      if (!w || seen.has(w.id)) return;
      seen.add(w.id);
      res.push({ w, score });
    };
    if (/[а-яё]/i.test(q)) {
      const ql = ruNorm(q);
      for (const w of D.words) {
        const i = w._m.indexOf(ql);
        if (i < 0) continue;
        const boundary = i === 0 || /[\s,;(«/-]/.test(w._m[i - 1]);
        push(w, (i === 0 ? 0 : boundary ? 1 : 3) + w._m.length / 200 - (w.l || 0) / 50);
      }
    } else {
      const latin = /[a-z]/i.test(q);
      let kana = JP.toHira(q);
      let part = kana;
      let rest = '';
      if (latin) {
        const ql = q.toLowerCase();
        kana = JP.toHira(JP.roma(ql, true));
        const typed = JP.toHira(JP.roma(ql, false));
        part = typed.replace(/[a-z']+$/, '');
        rest = typed.slice(part.length);
      }
      push(D.byW.get(q), -3);
      if (!/[a-z]/i.test(kana)) (D.byR.get(kana) || []).forEach((w) => push(w, -2));
      push(D.altW.get(q), -1);
      const qs = q.replace(/^〜/, '');
      const kanaOnly = !/[a-z]/i.test(part);
      const qr = kanaOnly ? looseKana(part.replace(/^〜/, '')) : '';
      const next =
        kanaOnly && /^[a-z]+$/.test(rest)
          ? ['a', 'i', 'u', 'e', 'o']
              .map((v) => JP.toHira(JP.roma(rest + v, true)))
              .concat(rest === 'n' || rest === 'nn' ? ['ん'] : [])
              .filter((k) => !/[a-z]/.test(k))
              .map((k) => looseKana(qr + k))
          : [];
      const typing = (w) => next.some((k) => w._r.startsWith(k));
      for (const w of D.words) {
        const ww = w.w.replace(/^〜/, '');
        if (ww.startsWith(qs)) push(w, 1 + ww.length / 20);
        else if (qr && w._r.startsWith(qr)) push(w, (typing(w) ? 1.5 : 2) + (w.r || '').length / 20);
        else if (!qr && typing(w)) push(w, 2 + (w.r || '').length / 20);
        else if ((w.alt || []).some((a) => a.startsWith(qs))) push(w, 3);
        else if (JP.hasJa(qs) && ww.includes(qs)) push(w, 4);
      }
    }
    return res.sort((a, b) => a.score - b.score).slice(0, limit).map((x) => x.w);
  };

  D.packs = () => {
    const tags = new Map();
    const levels = new Map();
    D.words.forEach((w) => {
      (w.tags || []).forEach((t) => pushMap(tags, t, w));
      pushMap(levels, w.l == null ? 3 : w.l, w);
    });
    return {
      tags: Array.from(tags.entries())
        .filter(([t]) => D.TAGS[t])
        .map(([t, list]) => ({ key: 'tag:' + t, label: D.TAGS[t], list }))
        .sort((a, b) => b.list.length - a.list.length),
      levels: [5, 4, 3, 2, 1, 0]
        .filter((l) => levels.has(l))
        .map((l) => ({ key: 'lvl:' + l, label: l ? `JLPT ${D.LEVELS[l]}` : 'Сленг и вне JLPT', list: levels.get(l) })),
    };
  };

  D.distractors = (id, n, poolIds) => {
    const me = D.info(id);
    if (!me) return [];
    const grp = JP.posGroup(me.p);
    const used = new Set([me.w]);
    const take = (list) => {
      const out = [];
      for (const x of U.shuffle(list)) {
        if (out.length >= n) break;
        if (!x || !x.w || used.has(x.w)) continue;
        used.add(x.w);
        out.push(x);
      }
      return out;
    };
    const mine = (poolIds || []).filter((x) => x !== id).map(D.info).filter(Boolean);
    let out = take(mine.filter((x) => JP.posGroup(x.p) === grp));
    if (out.length < n) {
      const lvl = me.l == null ? 3 : me.l;
      const near = D.words.filter((w) => w.id !== id && JP.posGroup(w.p) === grp && Math.abs((w.l == null ? 3 : w.l) - lvl) <= 1);
      out = out.concat(take(near.slice(0, 400).map((w) => D.info(w.id))));
    }
    if (out.length < n) out = out.concat(take(mine));
    if (out.length < n) out = out.concat(take(D.words.slice(0, 300).map((w) => D.info(w.id))));
    return out.slice(0, n);
  };

  D.linked = (kind, wordsSet) => {
    const map = D.link[kind];
    const score = new Map();
    wordsSet.forEach((w) => (map.get(w) || []).forEach((item) => score.set(item, (score.get(item) || 0) + 1)));
    return Array.from(score.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([item, n]) => ({ item, n }));
  };
})();
