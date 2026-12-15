(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const SRS = (A.SRS = {});

  SRS.ACTIVE = new Set(['type', 'scramble', 'listen', 'translate', 'chat', 'photo', 'write']);
  const FACTOR = { choice: 0.6, picture: 0.6, text: 0.75, style: 0.7, scene: 0.7, dialog: 0.7, scramble: 0.9, listen: 1, type: 1, translate: 1.15, chat: 1.2, photo: 1.2, write: 1.2 };

  SRS.blank = () => ({ due: 0, ivl: 0, ease: 2.5, reps: 0, lap: 0, up: '' });

  SRS.update = (st, g, ty, now) => {
    const s = st.srs || (st.srs = SRS.blank());
    const today = U.dayKey(now);
    const f = FACTOR[ty] || 1;
    if (g === 0) {
      s.lap++;
      s.reps = 0;
      s.ease = Math.max(1.3, s.ease - 0.2);
      s.ivl = s.ivl * 0.35;
      s.due = now + 10 * 60 * 1000;
      s.up = today;
      return;
    }
    if (g === 1) {
      s.ease = Math.max(1.3, s.ease - 0.08);
      if (s.up !== today) s.ivl = Math.max(1, s.ivl * 1.1);
      s.due = now + Math.max(0.5, s.ivl * 0.7) * U.DAY;
      s.up = today;
      return;
    }
    if (s.up === today && s.reps > 0) {
      s.ease = Math.min(3, s.ease + 0.01);
      if (s.due < now) s.due = now + Math.max(0.5, s.ivl) * U.DAY;
      return;
    }
    if (s.reps === 0) s.ivl = Math.max(0.6, Math.max(1, s.ivl) * f);
    else if (s.reps === 1) s.ivl = Math.max(s.ivl + 1, 3 * f);
    else s.ivl = Math.min(365, s.ivl * Math.max(1.1, s.ease * f));
    s.reps++;
    s.ease = Math.min(3, s.ease + 0.03);
    s.due = now + s.ivl * U.DAY;
    s.up = today;
  };

  SRS.R = (v, now) => {
    const st = v && v.st;
    if (!st || !st.n) return null;
    const ref = st.lok || (st.ok ? st.last : 0);
    if (!ref) return 0;
    const el = Math.max(0, ((now || Date.now()) - ref) / U.DAY);
    const S = Math.max(0.6, (st.srs && st.srs.ivl) || 0.6);
    return Math.pow(0.9, el / S);
  };

  SRS.strength = (v, now) => {
    const st = v && v.st;
    if (!st || !st.n) return 0;
    const acc = (st.ok + st.cl * 0.5) / st.n;
    const act = st.a[1] ? st.a[0] / st.a[1] : 0;
    const ivl = Math.min(1, Math.log2(1 + ((st.srs && st.srs.ivl) || 0)) / Math.log2(61));
    const R = SRS.R(v, now) || 0;
    const base = 0.4 * ivl + 0.25 * acc + 0.35 * act * Math.min(1, st.a[1] / 3);
    return Math.round(100 * base * (0.55 + 0.45 * R));
  };

  SRS.LEVELS = [
    { k: 'l0', ru: 'новое' },
    { k: 'l1', ru: 'знакомлюсь' },
    { k: 'l2', ru: 'узнаю' },
    { k: 'l3', ru: 'использую' },
    { k: 'l4', ru: 'свободно' },
  ];
  SRS.level = (v, now) => {
    if (!v || !v.st || !v.st.n) return 0;
    const s = SRS.strength(v, now);
    return s < 25 ? 1 : s < 50 ? 2 : s < 75 ? 3 : 4;
  };
  SRS.FRESH = { new: 'не начато', fresh: 'свежее', cool: 'остывает', cold: 'забывается' };
  SRS.fresh = (v, now) => {
    const R = SRS.R(v, now);
    if (R == null) return 'new';
    return R >= 0.85 ? 'fresh' : R >= 0.6 ? 'cool' : 'cold';
  };
  SRS.isNew = (v) => !v.st || !v.st.n;
  SRS.isDue = (v, now) => !!(v.st && v.st.n && v.st.srs && v.st.srs.due <= (now || Date.now()));
  SRS.errRate = (v) => (v.st && v.st.n ? (v.st.bad + v.st.cl * 0.5) / v.st.n : 0);
  SRS.acc = (pair) => (pair && pair[1] ? pair[0] / pair[1] : null);
  SRS.passive = (v) => {
    const st = v.st;
    if (!st || !st.p || !st.a) return false;
    return st.p[1] >= 3 && st.p[0] / st.p[1] >= 0.75 && (st.a[1] < 2 || st.a[0] / st.a[1] < 0.6);
  };
  SRS.weakReg = (v) => {
    const rg = (v.st && v.st.rg) || {};
    let worst = null;
    Object.keys(rg).forEach((k) => {
      const [ok, tot] = rg[k];
      if (tot < 2) return;
      const a = ok / tot;
      if (!worst || a < worst.a) worst = { k, a, tot };
    });
    return worst && worst.a < 0.75 ? worst : null;
  };

  SRS.lists = (vocab, days, now) => {
    now = now || Date.now();
    const all = Array.from(vocab.values());
    const recentErr = new Map();
    const since = U.addDays(U.today(), -14);
    days.forEach((d) => {
      if (d.date < since) return;
      (d.err || []).forEach((e) => {
        if (e.id) recentErr.set(e.id, (recentErr.get(e.id) || 0) + 1);
      });
    });
    const started = all.filter((v) => v.st && v.st.n);
    const due = all.filter((v) => SRS.isDue(v, now));
    const fresh = new Map(all.map((v) => [v.id, SRS.fresh(v, now)]));
    return {
      all,
      started,
      due,
      newW: all.filter((v) => SRS.isNew(v)),
      errors: started
        .filter((v) => recentErr.has(v.id) || SRS.errRate(v) >= 0.34)
        .sort((a, b) => (recentErr.get(b.id) || 0) - (recentErr.get(a.id) || 0) || SRS.errRate(b) - SRS.errRate(a)),
      passive: started.filter(SRS.passive).sort((a, b) => b.st.p[1] - a.st.p[1]),
      cold: started.filter((v) => fresh.get(v.id) === 'cold').sort((a, b) => (SRS.R(a, now) || 0) - (SRS.R(b, now) || 0)),
      cool: started.filter((v) => fresh.get(v.id) === 'cool'),
      best: started
        .filter((v) => v.st.n >= 4)
        .sort((a, b) => SRS.strength(b, now) - SRS.strength(a, now) || b.st.n - a.st.n),
      worst: started
        .filter((v) => v.st.bad + v.st.cl > 0)
        .sort((a, b) => b.st.bad + b.st.cl * 0.5 - (a.st.bad + a.st.cl * 0.5) || SRS.errRate(b) - SRS.errRate(a)),
      fresh,
      recentErr,
    };
  };
})();
