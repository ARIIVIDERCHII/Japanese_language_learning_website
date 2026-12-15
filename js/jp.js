(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const JP = (A.JP = {});

  const memo = new Map();
  JP.parse = (j) => {
    j = String(j == null ? '' : j);
    const hit = memo.get(j);
    if (hit) return hit;
    const segs = [];
    let chunk = 0;
    let plain = '';
    let reading = '';
    let buf = '';
    const flush = () => {
      if (!buf) return;
      segs.push({ b: buf, r: '', c: chunk, s: plain.length, e: plain.length + buf.length });
      plain += buf;
      reading += buf;
      buf = '';
    };
    for (let i = 0; i < j.length; ) {
      const ch = j[i];
      if (ch === '{') {
        const close = j.indexOf('}', i);
        const bar = j.indexOf('|', i);
        if (close > i && bar > i && bar < close) {
          flush();
          const b = j.slice(i + 1, bar);
          const r = j.slice(bar + 1, close);
          segs.push({ b, r, c: chunk, s: plain.length, e: plain.length + b.length });
          plain += b;
          reading += r;
          i = close + 1;
          continue;
        }
      }
      if (ch === '/') {
        flush();
        chunk++;
        i++;
        continue;
      }
      buf += ch;
      i++;
    }
    flush();
    const byChunk = [];
    segs.forEach((s) => (byChunk[s.c] = byChunk[s.c] || []).push(s));
    const chunks = byChunk.filter(Boolean).map((list) => ({
      segs: list,
      plain: list.map((s) => s.b).join(''),
    }));
    const out = { segs, plain, reading, chunks };
    if (memo.size > 4000) memo.clear();
    memo.set(j, out);
    return out;
  };
  JP.plain = (j) => JP.parse(j).plain;
  JP.reading = (j) => JP.parse(j).reading;

  JP.targetReading = (j, t) => {
    const p = JP.parse(j);
    const idx = p.plain.indexOf(t);
    if (idx < 0) return null;
    const end = idx + t.length;
    let r = '';
    for (const s of p.segs) {
      if (s.e <= idx || s.s >= end) continue;
      if (s.r) {
        if (s.s < idx || s.e > end) return null;
        r += s.r;
      } else {
        r += s.b.slice(Math.max(0, idx - s.s), Math.min(s.b.length, end - s.s));
      }
    }
    return r;
  };

  JP.alignedAt = (j, s, e) => !JP.parse(j).segs.some((g) => g.r && g.s < e && g.e > s && (g.s < s || g.e > e));

  const rubyHtml = (b, r) => (r ? `<ruby>${U.esc(b)}<rt>${U.esc(r)}</rt></ruby>` : U.esc(b));

  JP.html = (j, o) => {
    o = o || {};
    const p = JP.parse(j);
    let ts = -1;
    let te = -1;
    if (o.t) {
      ts = p.plain.indexOf(o.t);
      if (ts >= 0) te = ts + o.t.length;
    }
    let out = '';
    let inMark = false;
    let blankDone = false;
    const emit = (b, r, inside) => {
      if (inside && o.mode === 'blank') {
        if (!blankDone) out += o.blank || '<span class="blank"><span class="sr">пропуск</span></span>';
        blankDone = true;
        return;
      }
      if (o.mode === 'mark') {
        if (inside && !inMark) {
          out += '<mark class="tg">';
          inMark = true;
        } else if (!inside && inMark) {
          out += '</mark>';
          inMark = false;
        }
      }
      out += rubyHtml(b, r);
    };
    for (const s of p.segs) {
      if (ts < 0 || s.e <= ts || s.s >= te) {
        emit(s.b, s.r, false);
      } else if (s.r) {
        emit(s.b, s.r, true);
      } else {
        const a = Math.max(ts, s.s) - s.s;
        const b = Math.min(te, s.e) - s.s;
        if (a > 0) emit(s.b.slice(0, a), '', false);
        emit(s.b.slice(a, b), '', true);
        if (b < s.b.length) emit(s.b.slice(b), '', false);
      }
    }
    if (inMark) out += '</mark>';
    return out;
  };
  JP.chunkHtml = (chunk) => chunk.segs.map((s) => rubyHtml(s.b, s.r)).join('');

  JP.htmlRanges = (j, ranges) => {
    const p = JP.parse(j);
    const rs = ranges.slice().sort((a, b) => a.s - b.s);
    const inRange = (a, b) => rs.find((r) => a < r.e && b > r.s);
    const done = new Set();
    let out = '';
    for (const s of p.segs) {
      if (!inRange(s.s, s.e)) {
        out += rubyHtml(s.b, s.r);
        continue;
      }
      if (s.r) {
        const r = inRange(s.s, s.e);
        if (!done.has(r)) {
          out += r.html;
          done.add(r);
        }
        continue;
      }
      for (let k = 0; k < s.b.length; k++) {
        const pos = s.s + k;
        const r = rs.find((x) => pos >= x.s && pos < x.e);
        if (!r) out += U.esc(s.b[k]);
        else if (!done.has(r)) {
          out += r.html;
          done.add(r);
        }
      }
    }
    return out;
  };

  JP.toHira = (s) => String(s || '').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  JP.toKata = (s) => String(s || '').replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  JP.hasKanji = (s) => /[㐀-鿿々]/.test(s || '');
  JP.isKana = (s) => /^[ぁ-ゟ゠-ヿー〜]+$/.test(s || '');
  JP.hasJa = (s) => /[぀-ヿ㐀-鿿々]/.test(s || '');

  const R2K = {
    a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
    ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ', ca: 'か', cu: 'く', co: 'こ', qa: 'くぁ',
    ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
    sa: 'さ', si: 'し', shi: 'し', su: 'す', se: 'せ', so: 'そ',
    za: 'ざ', zi: 'じ', ji: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
    ta: 'た', ti: 'ち', chi: 'ち', tu: 'つ', tsu: 'つ', te: 'て', to: 'と',
    da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
    na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の',
    ha: 'は', hi: 'ひ', hu: 'ふ', fu: 'ふ', he: 'へ', ho: 'ほ',
    ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ',
    pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
    ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
    ya: 'や', yu: 'ゆ', yo: 'よ', ye: 'いぇ',
    ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ',
    wa: 'わ', wi: 'うぃ', we: 'うぇ', wo: 'を', wu: 'う',
    kya: 'きゃ', kyi: 'きぃ', kyu: 'きゅ', kye: 'きぇ', kyo: 'きょ',
    gya: 'ぎゃ', gyu: 'ぎゅ', gye: 'ぎぇ', gyo: 'ぎょ',
    sha: 'しゃ', shu: 'しゅ', she: 'しぇ', sho: 'しょ', sya: 'しゃ', syu: 'しゅ', sye: 'しぇ', syo: 'しょ',
    ja: 'じゃ', ju: 'じゅ', je: 'じぇ', jo: 'じょ', jya: 'じゃ', jyu: 'じゅ', jye: 'じぇ', jyo: 'じょ', zya: 'じゃ', zyu: 'じゅ', zye: 'じぇ', zyo: 'じょ',
    cha: 'ちゃ', chu: 'ちゅ', che: 'ちぇ', cho: 'ちょ', tya: 'ちゃ', tyu: 'ちゅ', tye: 'ちぇ', tyo: 'ちょ', cya: 'ちゃ', cyu: 'ちゅ', cye: 'ちぇ', cyo: 'ちょ',
    dya: 'ぢゃ', dyu: 'ぢゅ', dyo: 'ぢょ',
    nya: 'にゃ', nyu: 'にゅ', nye: 'にぇ', nyo: 'にょ',
    hya: 'ひゃ', hyu: 'ひゅ', hye: 'ひぇ', hyo: 'ひょ',
    bya: 'びゃ', byu: 'びゅ', bye: 'びぇ', byo: 'びょ',
    pya: 'ぴゃ', pyu: 'ぴゅ', pye: 'ぴぇ', pyo: 'ぴょ',
    mya: 'みゃ', myu: 'みゅ', mye: 'みぇ', myo: 'みょ',
    rya: 'りゃ', ryu: 'りゅ', rye: 'りぇ', ryo: 'りょ',
    fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ', fyu: 'ふゅ',
    va: 'ゔぁ', vi: 'ゔぃ', vu: 'ゔ', ve: 'ゔぇ', vo: 'ゔぉ',
    thi: 'てぃ', thu: 'てゅ', dhi: 'でぃ', dhu: 'でゅ', twu: 'とぅ', dwu: 'どぅ', tsa: 'つぁ', tsi: 'つぃ', tse: 'つぇ', tso: 'つぉ',
    xa: 'ぁ', xi: 'ぃ', xu: 'ぅ', xe: 'ぇ', xo: 'ぉ', la: 'ぁ', li: 'ぃ', lu: 'ぅ', le: 'ぇ', lo: 'ぉ',
    xya: 'ゃ', xyu: 'ゅ', xyo: 'ょ', lya: 'ゃ', lyu: 'ゅ', lyo: 'ょ',
    xtu: 'っ', xtsu: 'っ', ltu: 'っ', ltsu: 'っ', xwa: 'ゎ', lwa: 'ゎ', xka: 'ゕ', xke: 'ゖ',
    '-': 'ー', ',': '、', '.': '。', '?': '？', '!': '！', '[': '「', ']': '」', '~': '〜',
  };
  const PREFIX = new Set();
  Object.keys(R2K).forEach((k) => {
    for (let i = 1; i < k.length; i++) PREFIX.add(k.slice(0, i));
  });
  PREFIX.add('n');
  const VOW = 'aiueoy';
  const CONS = 'bcdfghjklmpqrstvwxz';

  JP.roma = (s, final) => {
    s = String(s || '');
    let out = '';
    let i = 0;
    const put = (kana, upper) => {
      out += upper ? JP.toKata(kana) : kana;
    };
    while (i < s.length) {
      const ch = s[i];
      const lo = ch.toLowerCase();
      const up = ch !== lo;
      if (!/[a-z\-,.?!\[\]~']/.test(lo)) {
        out += ch;
        i++;
        continue;
      }
      const nx = (s[i + 1] || '').toLowerCase();
      if (CONS.includes(lo) && lo === nx && lo !== 'n') {
        put('っ', up);
        i++;
        continue;
      }
      if (lo === 't' && nx === 'c' && (s[i + 2] || '').toLowerCase() === 'h') {
        put('っ', up);
        i++;
        continue;
      }
      if (lo === 'n') {
        const nx2 = (s[i + 2] || '').toLowerCase();
        if (nx === "'") {
          put('ん', up);
          i += 2;
          continue;
        }
        if (nx === 'n') {
          if (!nx2 && !final) {
            out += s.slice(i);
            break;
          }
          put('ん', up);
          i += VOW.includes(nx2) && nx2 ? 1 : 2;
          continue;
        }
        if (nx && !/[aiueoyn']/.test(nx)) {
          put('ん', up);
          i++;
          continue;
        }
        if (!nx) {
          if (final) {
            put('ん', up);
            i++;
            continue;
          }
          out += ch;
          i++;
          continue;
        }
      }
      let matched = false;
      for (let L = 4; L >= 1; L--) {
        const k = s.substr(i, L).toLowerCase();
        if (k.length === L && R2K[k]) {
          put(R2K[k], up);
          i += L;
          matched = true;
          break;
        }
      }
      if (matched) continue;
      const rest = s.slice(i).toLowerCase();
      if (!final && PREFIX.has(rest)) {
        out += s.slice(i);
        break;
      }
      out += ch === "'" ? '' : ch;
      i++;
    }
    return out;
  };

  JP.submitKana = (x) => (A.S.prefs.kana ? JP.roma(x, true) : x);

  JP.bindKana = (input, isOn) => {
    let composing = false;
    const convert = () => {
      if (composing || (isOn && !isOn())) return;
      const v = input.value;
      if (!/[A-Za-z\-,.?!\[\]~']/.test(v)) return;
      const pos = input.selectionStart == null ? v.length : input.selectionStart;
      const head = JP.roma(v.slice(0, pos), false);
      const tail = v.slice(pos);
      const nv = head + JP.roma(tail, true);
      if (nv !== v) {
        input.value = nv;
        try {
          input.setSelectionRange(head.length, head.length);
        } catch (err) {
        }
      }
    };
    input.addEventListener('compositionstart', () => (composing = true));
    input.addEventListener('compositionend', () => {
      composing = false;
      setTimeout(convert, 0);
    });
    input.addEventListener('input', (e) => {
      if (!e.isComposing) convert();
    });
  };

  JP.norm = (s) =>
    JP.toHira(
      String(s || '')
        .normalize('NFKC')
        .replace(/[\s　]/g, '')
        .replace(/[。．.、,！!？?…「」『』"'“”]+/g, '')
    ).toLowerCase();

  const kanjiOf = (s) => (s.match(/[㐀-鿿々]/g) || []).join('');
  const shared = (x, t) => {
    let k = 0;
    while (k < x.length && k < t.length && x[k] === t[k]) k++;
    return k;
  };
  const respelled = (a, targets, spellings) =>
    targets.some((t) => {
      if (!t) return false;
      const best = Math.max(...spellings.map((x) => shared(x, t)));
      return spellings.some((x) => {
        const k = shared(x, t);
        const rest = x.slice(k);
        const end = t.slice(k);
        if (!(k > 0 && end && rest.length <= 2 && rest.length <= k && (k === best || JP.hasKanji(rest + end)))) return false;
        return spellings.some((y) => y !== x && y.length > rest.length && y.endsWith(rest) && a === y.slice(0, y.length - rest.length) + end);
      });
    });
  const checkOne = (a, ex) => {
    const T = JP.norm(ex.t);
    const TR = JP.norm(ex.tr || '');
    if (a === T || (TR && a === TR)) return { g: 2 };
    const w = JP.norm(ex.w || '');
    const r = JP.norm(ex.r || '');
    const alts = (ex.alt || []).map(JP.norm);
    if ((w && a === w) || (r && a === r)) return { g: 1, why: 'lemma' };
    if (alts.includes(a)) return { g: T === w ? 2 : 1, why: 'alt' };
    if (ex.p !== 'virr' && respelled(a, [T, TR], U.uniq([w, r].concat(alts)).filter(Boolean))) return { g: 2, why: 'alt' };
    const grp = JP.posGroup(ex.p);
    if (grp === 'v' || grp === 'a') {
      const whole = ex.p === 'vs' || ex.p === 'an';
      const stemR = whole ? r : r.slice(0, -1);
      const stemW = whole ? w : w.slice(0, -1);
      if (stemR.length >= 2 && a.startsWith(stemR)) return { g: 1, why: 'form' };
      if (JP.hasKanji(stemW) && a.startsWith(stemW) && !JP.hasKanji(a.charAt(stemW.length))) return { g: 1, why: 'form' };
    }
    const kanji = JP.hasKanji(a);
    const cmp = kanji ? T : TR || T;
    const n = Array.from(cmp).length;
    const lim = n <= 2 ? 0 : n <= 4 ? 1 : n <= 8 ? 2 : 3;
    if (U.lev(a, cmp) <= lim && (!kanji || kanjiOf(a) === kanjiOf(T))) return { g: 1, why: 'typo' };
    return { g: 0 };
  };

  JP.check = (ans, ex) => {
    const cands = U.uniq([JP.norm(ans), JP.norm(JP.roma(ans, true))]).filter(Boolean);
    if (!cands.length) return { g: 0, why: 'empty' };
    return cands.map((a) => checkOne(a, ex)).reduce((best, x) => (x.g > best.g ? x : best));
  };

  JP.REG = {
    tame: { ru: 'тамэгути', jp: 'タメ口', hint: 'с друзьями' },
    teinei: { ru: 'вежливо', jp: 'です・ます', hint: 'нейтрально-вежливо' },
    keigo: { ru: 'кэйго', jp: '敬語', hint: 'работа и клиенты' },
    slang: { ru: 'сленг', jp: 'スラング', hint: 'молодёжное, интернет' },
  };
  JP.REGS = ['tame', 'teinei', 'keigo', 'slang'];
  JP.regBadge = (g, extra) =>
    `<span class="reg reg-${U.esc(g)}">${U.esc((JP.REG[g] || { ru: g }).ru)}${extra ? ' · ' + U.esc(extra) : ''}</span>`;
  JP.POS = {
    v5: 'глагол (godan)', v1: 'глагол (ichidan)', virr: 'неправильный глагол', vs: 'сущ. + する', ai: 'い-прилагательное',
    an: 'な-прилагательное', n: 'существительное', adv: 'наречие', exp: 'выражение', int: 'междометие', ono: 'звукоподражание',
    pron: 'местоимение', ctr: 'счётный суффикс', conj: 'союз', part: 'частица', gram: 'грамматика', pref: 'префикс', suf: 'суффикс', num: 'число',
  };
  JP.posGroup = (p) => (['v5', 'v1', 'virr', 'vs'].includes(p) ? 'v' : ['ai', 'an'].includes(p) ? 'a' : ['adv', 'conj', 'ono'].includes(p) ? 'adv' : ['exp', 'int', 'gram', 'part'].includes(p) ? 'exp' : 'n');
})();
