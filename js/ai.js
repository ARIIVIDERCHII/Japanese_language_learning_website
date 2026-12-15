(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const JP = A.JP;
  const AI = (A.AI = { ok: false, images: false, imageTypes: [], ready: false });
  const TTS = (A.TTS = { ok: false, native: null, speaking: false });
  const MIC = (A.MIC = { ok: false });

  AI.init = async () => {
    TTS.initNative();
    if (!window.claude || typeof window.claude.use !== 'function') {
      AI.ready = true;
      A.bus.emit('caps');
      return;
    }
    const safe = (name) => window.claude.use(name).catch(() => null);
    const [s, t, d] = await Promise.all([safe('sample'), safe('tts'), safe('dictation')]);
    if (s) {
      AI.sample = s;
      AI.ok = true;
      try {
        const lim = await s.limits();
        const types = lim && lim.images && lim.images.mediaTypes;
        AI.images = !!(lim && lim.images);
        AI.imageTypes = Array.isArray(types) ? types.filter((t) => typeof t === 'string') : [];
      } catch (e) {
        AI.images = false;
        AI.imageTypes = [];
      }
    }
    if (t) {
      TTS.t = t;
      TTS.ok = true;
      try {
        t.onState(({ state, reason }) => {
          setSpeaking(state !== 'idle');
          if (state === 'idle' && (reason === 'not_granted' || reason === 'unavailable')) ttsOff();
        });
      } catch (e) {
      }
    }
    if (d) {
      MIC.d = d;
      MIC.ok = true;
    }
    AI.ready = true;
    A.bus.emit('caps');
  };

  AI.tier = () => (A.S.prefs.ai === 'default' ? 'default' : 'quick');

  AI.err = (e) => {
    const c = e && e.code;
    if (c === 'cancelled' || (e && e.name === 'AbortError')) return '';
    if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(c)) {
      AI.ok = false;
      A.bus.emit('caps');
      return 'Claude недоступен в этом окне — функции с ИИ скрыты.';
    }
    if (c === 'images_unavailable') {
      AI.images = false;
      A.bus.emit('caps');
      return 'Отправить фото здесь нельзя.';
    }
    if (c === 'rate_limited') return e.reason === 'usage_limit' ? 'Лимит использования Claude исчерпан — попробуй позже.' : 'Слишком много запросов подряд — подожди немного и попробуй снова.';
    if (c === 'session_expired') return 'Сессия Claude истекла — войди заново.';
    if (c === 'refused') return 'Claude не стал отвечать на этот запрос.';
    if (c === 'invalid_json' || c === 'empty_completion') return 'Ответ пришёл не в том формате — попробуй ещё раз.';
    if (c === 'prompt_too_large') return 'Слишком длинный запрос — сократи текст.';
    if (c === 'image_rejected') return 'Эта картинка не подходит — выбери другую (JPEG, PNG, WebP).';
    return 'Не получилось связаться с Claude — попробуй ещё раз.';
  };

  const MARKUP = 'Japanese text format: put every kanji word in furigana markup {漢字|かな} with okurigana outside the braces, e.g. {昨日|きのう}は{何|なに}してた？ Readings in hiragana; never put kana-only text inside braces.';
  const REGDESC = {
    tame: 'casual タメ口 between friends (plain forms, contractions like 〜てる/〜ちゃう/〜じゃん, particles dropped where natives drop them)',
    teinei: 'ordinary polite です・ます speech (natural, not stiff)',
    keigo: 'business keigo (尊敬語 for the other side, 謙譲語 for yourself, real workplace phrases such as お疲れ様です, 恐れ入りますが, 承知いたしました)',
    slang: 'very casual young people\'s speech with current slang (マジ, ヤバい, ガチ, 〜っす to a senior), but still natural',
  };
  AI.regDesc = (g) => REGDESC[g] || REGDESC.tame;
  const wordList = (ws) => ws.map((x) => `${x.w}${x.r && x.r !== x.w ? ` (${x.r})` : ''} — «${x.m}»`).join('; ');
  const learnerLine = (s, sep) => (typeof s === 'string' && s ? `${sep}${s}` : '');

  AI.cleanSentences = (arr) =>
    (Array.isArray(arr) ? arr : [])
      .filter((s) => s && typeof s.j === 'string' && typeof s.t === 'string' && s.t && JP.plain(s.j).includes(s.t) && JP.targetReading(s.j, s.t) != null)
      .map((s) => ({ j: s.j, t: s.t, ru: String(s.ru || ''), g: JP.REGS.includes(s.g) ? s.g : 'tame', c: String(s.c || '').slice(0, 40) }));

  const ask = (json, input, o, signal) => {
    if (!AI.sample) return Promise.reject({ code: 'capability_disabled', message: 'sample is not available' });
    if (signal) o.signal = signal;
    const p = json ? AI.sample.json(input, o) : AI.sample(input, o);
    return signal ? p.then((r) => (signal.aborted ? Promise.reject({ code: 'cancelled', message: 'aborted' }) : r)) : p;
  };
  const askJson = (input, o, signal) => ask(true, input, o, signal);

  AI.chatRules = ({ persona, reg, scene, targets, learner }) => `You are the conversation partner in a Japanese speaking-practice app. The learner is a Russian speaker.${learnerLine(learner, '\n')}
CHARACTER: ${persona.jp} — ${persona.desc}
SCENE: ${scene}
REGISTER the learner should use: ${AI.regDesc(reg)}. Your character speaks the way such a person really would talk to the learner in this situation.
LEARNER'S TARGET WORDS (create natural chances to use them, one or two at a time; never list them or quiz openly): ${targets.length ? wordList(targets) : 'none'}

Each time, reply with ONLY one JSON object:
{"reply": "...", "ru": "...", "ok": 2, "fix": "", "note": "", "used": [], "hint": ""}
- "reply": your character's next line: natural contemporary Japanese, not textbook; 1–3 short sentences, usually ending with a question or a hook so the conversation continues. ${MARKUP}
- "ru": Russian translation of "reply".
- Judge ONLY the learner's latest message: "ok": 2 = natural and correct for the register; 1 = understandable but with a mistake, unnatural phrasing or wrong register; 0 = wrong or not understandable; null for your opening line.
- If ok < 2: "fix" = how a native would say what the learner meant, in the right register (same furigana markup); "note" = 1–2 short sentences in Russian about the main problem. If ok = 2: "fix" = "" and "note" = "" or a short tip with an even more natural variant.
- "used": the target words the learner's latest message uses (in any form), each {"w": "<the headword only, exactly as written before the parentheses in the list, dictionary form>", "ok": true|false} (false = used wrongly).
- "hint": one natural sentence (markup) the learner could say next, using an unused target word if possible.
If the learner writes in Russian or romaji, stay in Japanese and put the Japanese they probably meant in "fix".`;

  AI.chatTurn = (turns, signal) => askJson(turns, { modelTier: AI.tier(), cache: false }, signal);

  AI.grade = ({ ru, word, reg, model, answer }, signal) =>
    askJson(
      `You check a Russian-speaking learner's Japanese.
Task given to the learner: translate the Russian sentence into natural Japanese — ${AI.regDesc(reg)} — using the word ${word.w} (${word.r}, «${word.m}») in any suitable form.
Russian: ${ru}
One good answer (others can be fine too): ${model}
Learner's answer: ${answer}

Grade: 2 = natural, grammatical, right meaning and register (wording may differ from the reference); 1 = understandable but with a grammar mistake, unnatural phrasing, wrong register, or the word missing/misused; 0 = wrong meaning or not Japanese.
Reply with ONLY JSON: {"grade": 2, "fix": "the learner's sentence minimally corrected into natural Japanese, or \\"\\" if already good", "note": "1–2 short sentences in Russian: the main problem, or what was good", "used": true}
${MARKUP}`,
      { modelTier: AI.tier() },
      signal
    );

  AI.sentences = ({ w, r, m }, signal) =>
    askJson(
      `Write 6 example sentences for a Japanese vocabulary trainer for a Russian speaker. Word: ${w}${r ? ` (${r})` : ''}, meaning: «${m || '?'}».
Natural contemporary Japanese as people really talk, not textbook: three casual (タメ口; drop particles and contract where natives do), two polite です・ます, and one business keigo sentence if the word is used at work (otherwise another casual one). Vary the word's forms and the situations. 8–30 characters each.
Markup: every kanji inside {漢字|かな} (okurigana outside), and "/" between phrase chunks, e.g. "{昨日|きのう}、/{友達|ともだち}と/ラーメン/{食|た}べに/{行|い}った。"
Reply with ONLY a JSON array of objects: {"j": "<marked-up sentence>", "t": "<the word exactly as it appears in the plain sentence, inflected, no particles, no markup>", "ru": "<natural Russian translation>", "g": "tame|teinei|keigo|slang", "c": "<who/where in Russian, max 25 characters>"}`,
      { modelTier: 'default', cache: false },
      signal
    );

  AI.sentencesMany = (words, signal) =>
    askJson(
      `Write example sentences for a Japanese vocabulary trainer for a Russian speaker, 4 for each of these words: ${wordList(words)}.
Natural contemporary Japanese as people really talk, not textbook: two casual (タメ口), one polite です・ます, and one business keigo sentence if the word is used at work (otherwise another casual one). Vary the word's forms and the situations. 8–30 characters each.
Markup: every kanji inside {漢字|かな} (okurigana outside), and "/" between phrase chunks, e.g. "{昨日|きのう}、/{友達|ともだち}と/ラーメン/{食|た}べに/{行|い}った。"
Reply with ONLY a JSON array, one object per word in the same order: {"w": "<the word exactly as listed>", "r": "<its reading in hiragana>", "x": [{"j": "<marked-up sentence>", "t": "<the word exactly as it appears in the plain sentence, inflected, no particles, no markup>", "ru": "<natural Russian translation>", "g": "tame|teinei|keigo|slang", "c": "<who/where in Russian, max 25 characters>"}]}`,
      { modelTier: 'default', cache: false },
      signal
    );

  AI.lookup = (q, signal) =>
    askJson(
      `A Russian-speaking learner of Japanese wants to add a word to their vocabulary list. They typed: "${q}" (it may be kanji, kana, romaji or a Russian meaning).
Identify the Japanese word they most likely mean. Reply with ONLY JSON: {"w": "most common written form", "r": "reading in hiragana (katakana for loanwords)", "m": "concise Russian meaning", "p": "one of v5 v1 virr vs ai an n adv exp int ono pron ctr conj part gram", "note": "one short Russian usage note"}`,
      { modelTier: 'quick' },
      signal
    );

  AI.lookupMany = (items, signal) =>
    askJson(
      `A Russian-speaking learner of Japanese pasted a vocabulary list. For each numbered entry identify the Japanese word they most likely mean; an entry may be kanji, kana, romaji or a Russian meaning, and the learner's own meaning (after "—") tells homonyms apart.
${items.map((x, i) => `${i + 1}. ${x.q}${x.m ? ` — ${x.m}` : ''}`).join('\n')}
Reply with ONLY a JSON array with one object per entry, in the same order: {"q": "<the entry exactly as given, without the meaning>", "w": "<most common written form, or empty if it is not a Japanese word>", "r": "<reading in hiragana (katakana for loanwords)>", "m": "<concise Russian meaning>", "p": "<one of v5 v1 virr vs ai an n adv exp int ono pron ctr conj part gram>"}`,
      { modelTier: 'quick' },
      signal
    );

  const KIND = { line: 'messenger chat between two friends', story: 'short story told by one person', email: 'short work email', diary: 'diary entry', sns: 'social media post' };
  AI.text = ({ words, reg, kind }, signal) =>
    askJson(
      `Write a short natural Japanese ${KIND[kind] || KIND.story} for a Russian-speaking learner's fill-in-the-blank exercise. Register: ${AI.regDesc(reg)}.
Use ALL of these words (any natural form): ${wordList(words)}.
4–8 lines, natural contemporary Japanese (not textbook), coherent and a little fun. ${MARKUP}
Reply with ONLY JSON: {"title": "short Russian title", "lines": [{"s": "speaker name or \\"\\"", "j": "<marked-up Japanese>", "ru": "<Russian translation>"}], "keys": [{"t": "<the word exactly as it appears in the plain text of a line, inflected, no particles>", "w": "<the word as in my list>"}]}`,
      { modelTier: 'default', cache: false },
      signal
    );

  AI.checkWriting = ({ words, reg, answer, task, learner }, signal) =>
    askJson(
      `A Russian-speaking learner wrote a short Japanese text. Task: ${task}. Register: ${AI.regDesc(reg)}. Words they had to use: ${wordList(words)}.${learnerLine(learner, '\n')}
Learner's text:
${answer}

Check grammar, naturalness, register and how each word is used. Reply with ONLY JSON: {"grade": 2, "fix": "the whole text corrected into natural Japanese (keep their ideas)", "note": "2–3 short sentences in Russian: main problems and what was good", "used": [{"w": "<headword from the list, exactly as written before the parentheses>", "ok": true}]}
grade: 2 = natural and correct, 1 = understandable with mistakes, 0 = mostly wrong. ${MARKUP}`,
      { modelTier: AI.tier() },
      signal
    );

  AI.explain = (plain, ru, onText, signal) =>
    ask(
      false,
      `Explain this Japanese sentence to a Russian-speaking learner, in Russian, briefly (at most about 120 words): 1) the key words and grammar, 2) register and nuance — who would say it to whom, 3) one or two natural alternatives. Quote Japanese in 「」. No headings, plain short paragraphs.
Sentence: ${plain}
Translation: ${ru || '—'}`,
      { onText, modelTier: 'quick', cache: { gcTime: 86400000 } },
      signal
    );

  AI.photoWords = (x, signal) => {
    const o = x instanceof Blob ? { blob: x } : x || {};
    return askJson(
      `Look at the image. Suggest 6 useful everyday Japanese words for describing it to a friend.${learnerLine(o.learner, ' ')} Reply with ONLY a JSON array: [{"w": "word", "r": "reading in hiragana", "m": "Russian meaning"}]`,
      { images: [o.blob], modelTier: 'quick' },
      signal
    );
  };
  AI.photoCheck = ({ blob, words, answer, reg, learner }, signal) =>
    askJson(
      `The image is a photo chosen by a Russian-speaking learner of Japanese. They described it in Japanese (${AI.regDesc(reg)}), trying to use: ${wordList(words) || 'any words'}.${learnerLine(learner, '\n')}
Learner's description: ${answer}
Check it against the image (meaning, grammar, naturalness). Reply with ONLY JSON: {"grade": 2, "fix": "their description corrected into natural Japanese", "note": "1–3 short sentences in Russian", "used": [{"w": "<headword from the list, exactly as written before the parentheses>", "ok": true}], "better": "one more natural sentence about this image"}
grade: 2 = natural and matches the image, 1 = understandable with mistakes, 0 = wrong. ${MARKUP}`,
      { images: [blob], modelTier: 'default' },
      signal
    );

  let stopBtn = null;
  let held = false;
  let utter = null;

  const passFocus = (b, to) => {
    if (!b || document.activeElement !== b) return;
    const t = to && to.isConnected && !to.disabled ? to : (b.closest && b.closest('.modal')) || document.getElementById('main');
    if (t) t.focus({ preventScroll: true });
  };

  const setSpeaking = (v) => {
    v = !!v;
    if (TTS.speaking === v) return;
    TTS.speaking = v;
    if (v && !stopBtn) {
      stopBtn = U.el(`<button type="button" class="btn ghost sm tts-stop" hidden aria-label="Стоп — остановить озвучку" title="Остановить озвучку">${U.icon('stop')}<span>Стоп</span></button>`);
      stopBtn.addEventListener('click', () => userStop());
      const sync = document.getElementById('sync');
      if (sync && sync.parentNode) sync.parentNode.insertBefore(stopBtn, sync);
      else document.body.appendChild(stopBtn);
    }
    if (stopBtn) {
      if (!v) passFocus(stopBtn);
      stopBtn.hidden = !v;
    }
    A.bus.emit('tts', { speaking: v });
  };
  const ttsOff = () => {
    if (!TTS.ok) return;
    TTS.ok = false;
    U.$$('[data-say]').forEach((b) => {
      passFocus(b);
      b.hidden = true;
    });
    A.bus.emit('caps');
  };

  TTS.initNative = () => {
    if (!('speechSynthesis' in window)) return;
    const pick = () => {
      const was = TTS.available();
      try {
        const vs = window.speechSynthesis.getVoices() || [];
        TTS.native = vs.find((v) => /^ja(-|_|$)/i.test(v.lang)) || null;
      } catch (e) {
        TTS.native = null;
      }
      if (TTS.available() !== was) A.bus.emit('caps');
    };
    pick();
    try {
      window.speechSynthesis.addEventListener('voiceschanged', pick);
    } catch (e) {
    }
  };
  TTS.available = () => TTS.ok || (!TTS.t && !!TTS.native);

  const nativeEnd = () => {
    const cur = utter;
    if (!cur) return;
    utter = null;
    setSpeaking(false);
    cur.done(false);
  };
  const speakNative = (text, rate) =>
    new Promise((res) => {
      nativeEnd();
      const cur = {
        done: (ok) => {
          if (utter === cur) {
            utter = null;
            setSpeaking(false);
          }
          res(ok);
        },
      };
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'ja-JP';
        u.voice = TTS.native;
        u.rate = rate;
        u.onend = () => cur.done(true);
        u.onerror = () => cur.done(false);
        cur.u = u;
        utter = cur;
        setSpeaking(true);
        window.speechSynthesis.speak(u);
      } catch (e) {
        cur.done(false);
      }
    });

  TTS.speak = async (text, o) => {
    o = o || {};
    text = String(text || '').slice(0, 1900);
    if (!text || held) return false;
    const rate = o.rate || A.S.prefs.rate || 1;
    if (!TTS.t) return TTS.native ? speakNative(text, rate) : false;
    if (!TTS.ok) return false;
    try {
      await TTS.t.speak(text, { language: 'ja', voice: o.voice || A.S.prefs.voice, rate });
      return true;
    } catch (e) {
      const c = e && e.code;
      if (c === 'not_granted' || c === 'unavailable') ttsOff();
      else if (c === 'rate_limited') U.toast('Озвучка: слишком много запросов, подожди немного');
      return false;
    }
  };
  TTS.stop = () => {
    try {
      if (TTS.t) Promise.resolve(TTS.t.stop()).catch(() => {});
    } catch (e) {
    }
    nativeEnd();
    try {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (e) {
    }
  };
  const userStop = () => {
    held = true;
    TTS.stop();
  };
  ['pointerdown', 'keydown', 'click'].forEach((ev) =>
    document.addEventListener(
      ev,
      () => {
        held = false;
      },
      true
    )
  );

  TTS.button = (plain, voice, label) =>
    TTS.available()
      ? `<button type="button" class="btn ghost sm say" data-say="${U.esc(plain)}"${voice ? ` data-voice="${U.esc(voice)}"` : ''} aria-label="${U.esc(label || 'Прослушать')}" title="${U.esc(label || 'Прослушать')}">${U.icon('speaker')}</button>`
      : '';
  const sayOn = (b, on) => {
    if (on && !b.dataset.label) b.dataset.label = b.getAttribute('aria-label') || 'Прослушать';
    const label = on ? 'Остановить' : b.dataset.label || 'Прослушать';
    b.classList.toggle('on', on);
    b.setAttribute('aria-label', label);
    b.title = label;
    const use = b.querySelector('use');
    if (use) use.setAttribute('href', on ? '#i-stop' : '#i-speaker');
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-say]');
    if (!b) return;
    e.preventDefault();
    if (b.classList.contains('on')) {
      userStop();
      return;
    }
    sayOn(b, true);
    TTS.speak(b.dataset.say, { voice: b.dataset.voice }).finally(() => sayOn(b, false));
  });

  let live = null;
  const micState = (b, on) => {
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  };
  const release = (s) => {
    if (!s || s.done) return;
    s.done = true;
    if (live === s) live = null;
    while (s.offs.length) {
      const f = s.offs.pop();
      try {
        if (typeof f === 'function') f();
      } catch (e) {
      }
    }
    micState(s.btn, false);
    if (s.input.isConnected) s.input.dispatchEvent(new Event('input'));
  };
  const MIC_QUIET = ['stopped', 'viewer_stopped', 'hidden', 'time_limit', 'dismissed', 'no_gesture', 'invalid_argument'];
  const micErr = (s, c) => {
    if (c === 'not_granted' || c === 'unavailable') {
      passFocus(s.btn, s.input);
      s.btn.hidden = true;
      if (!MIC.ok) return;
      MIC.ok = false;
      U.toast(c === 'unavailable' ? 'Японская диктовка здесь недоступна — можно печатать' : 'Диктовка выключена для этой страницы — можно печатать');
    } else if (c === 'rate_limited') U.toast('Микрофон сейчас занят — попробуй чуть позже');
    else if (c && !MIC_QUIET.includes(c)) U.toast('Диктовка не сработала — попробуй ещё раз');
  };
  const micActive = () => {
    try {
      return !!(MIC.d && MIC.d.active());
    } catch (e) {
      return false;
    }
  };

  MIC.stop = () => {
    const s = live;
    if (s) s.stopping = true;
    let p = null;
    try {
      if (MIC.d && (s || MIC.d.active())) p = MIC.d.stop();
    } catch (e) {
      p = null;
    }
    return Promise.resolve(p)
      .catch(() => {})
      .then(() => release(s));
  };

  MIC.attach = (btn, input) => {
    if (!btn) return;
    if (!MIC.ok || !input) {
      btn.hidden = true;
      return;
    }
    btn.hidden = false;
    btn.addEventListener('click', () => {
      if (live && live.btn === btn) {
        MIC.stop();
        return;
      }
      if (!MIC.ok) {
        passFocus(btn, input);
        btn.hidden = true;
        return;
      }
      const prev = live;
      const stale = !!(prev && (prev.stopping || !prev.own));
      if (prev && !prev.stopping) release(prev);
      const s = { btn, input, base: input.value, last: input.value, offs: [], own: !stale, started: false, failed: false, stopping: false, done: false };
      let p;
      try {
        p = MIC.d.start({ language: 'ja' });
      } catch (e) {
        p = Promise.reject(e);
      }
      live = s;
      micState(btn, true);
      const add = (text) => (s.base ? s.base + text : text.replace(/^\s+/, ''));
      const put = (v) => {
        input.value = v;
        s.last = v;
      };
      const takes = () => s.own && !s.done && !(s.stopping && input.value !== s.last);
      s.offs.push(
        MIC.d.onPartial(({ text }) => {
          if (takes()) put(add(String(text || '')));
        })
      );
      s.offs.push(
        MIC.d.onFinal(({ text }) => {
          if (!takes()) return;
          s.base = add(String(text || ''));
          put(s.base);
        })
      );
      s.offs.push(
        MIC.d.onState(({ state, reason }) => {
          if (state === 'starting') s.own = true;
          if (state === 'finishing' && s.started) s.stopping = true;
          if (state !== 'idle' || !(s.started || s.failed)) return;
          if (s.started) micErr(s, reason);
          release(s);
        })
      );
      Promise.resolve(p).then(
        () => {
          s.started = true;
          s.own = true;
          if (s.done) {
            if (!live) MIC.stop();
          } else if (!micActive()) release(s);
        },
        (e) => {
          s.failed = true;
          micErr(s, e && e.code);
          if (!micActive()) release(s);
        }
      );
    });
  };
})();
