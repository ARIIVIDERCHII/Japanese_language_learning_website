<div align="center">

# 語 Living Japanese

### A vocabulary trainer for the Japanese people actually speak

**English** · [日本語](README.ja.md) · [Русский](README.ru.md)

![Vanilla JS](https://img.shields.io/badge/vanilla-JS-f7df1e?style=flat-square&logo=javascript&logoColor=black)
![No build step](https://img.shields.io/badge/build-none-2b3a8f?style=flat-square)
![Words](https://img.shields.io/badge/words-1%2C591-c8321e?style=flat-square)
![Sentences](https://img.shields.io/badge/example%20sentences-9%2C493-c8321e?style=flat-square)
![Dialogues](https://img.shields.io/badge/dialogues-48-2b3a8f?style=flat-square)

<img src="docs/screenshots/today.png" alt="Today screen: daily goal, word map and suggestions" width="900">

</div>

---

Textbooks teach you 「これはペンです」. Real people say 「マジで？」 to a friend, 「お疲れ様です」 to a colleague and 「恐れ入りますが…」 to a client.

**Living Japanese** takes the words *you* have learned and drills them inside natural phrases in every register of the language: casual **tameguchi**, polite **です／ます**, workplace **keigo** and **slang**. You learn not just what a word means, but how to say it to the right person.

> 🇷🇺 The interface is in Russian: the app was built for Russian-speaking learners.

## ✨ Features

### 📚 Your own vocabulary
- Search a built-in base of **1,591 words** by kanji, kana, romaji or a Russian translation.
- Add words one at a time, paste a whole list, or pick a ready-made pack.
- Add your own words that are not in the base.
- Every word comes with real example sentences across all four registers.

### 🎯 9 kinds of exercises
| Exercise | What you do |
|---|---|
| **Fill the gap** | Pick which of your words belongs in a phrase |
| **Type the word** | Write the missing word in the right form (romaji works too: `tabeta` → たべた) |
| **Build the phrase** | Put the chunks of a live phrase in natural order |
| **Listening** | Hear a phrase and type the word you heard |
| **Pictures** | Recognise or write a word from a picture |
| **Speech style** | One idea said to a friend, a colleague and a client: pick the fitting one |
| **What would you say?** | A situation in a picture: choose the line a Japanese person would say |
| **Gapped texts** | Chats, emails and stories with your words missing |
| **Translation** | Translate from Russian using the word (checked by Claude) |

**Auto-mix** picks the exercise for each word: what is due, where you made mistakes, and what you recognise but never use yourself. Difficulty grows with the word, from multiple choice up to free translation.

### 💬 Dialogues
**48 branching scenes**: an izakaya with a friend, LINE messages when you're late, the konbini, a talk with your boss, client calls. On your turn you choose the line a native speaker would say, and get an explanation of why the other options sound off.

### 🧠 Smart repetition
- A spaced-repetition scheduler (SRS) for every word.
- A **word map** shows which words are fresh, cooling down, being forgotten, or **"fossilised"** (you recognise them but never produce them).
- Daily goal, streaks, and a "what to practise next" panel.

### 📊 Statistics
Accuracy over time, a six-month activity heatmap, weak registers and exercise types, a word-by-word breakdown, and a log of mistakes.

### 👥 Profiles
- Up to 8 profiles per browser, each with a kanji avatar, a colour and a JLPT level (N5–N1).
- 13 badges.
- Export and import progress as a file.
- Share the site with a friend: they create their own profile, and progress stays separate.

### 🔊 And also
Speech synthesis with a slow mode, furigana (always / on hover / off), light and dark themes, and a mobile layout with a bottom tab bar.

## 📸 Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/train.png" alt="Listening exercise"><br><sub><b>Exercise:</b> listen and type the missing word</sub></td>
    <td width="50%"><img src="docs/screenshots/dialog.png" alt="Dialogue at an izakaya"><br><sub><b>Dialogue:</b> pick what a friend would really say</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/words.png" alt="My words"><br><sub><b>My words:</b> search the base and track every word</sub></td>
    <td><img src="docs/screenshots/practice.png" alt="Practice settings"><br><sub><b>Practice:</b> auto-mix or your own selection</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/stats.png" alt="Statistics"><br><sub><b>Statistics:</b> what to practise and where you slip</sub></td>
    <td><img src="docs/screenshots/profile.png" alt="Profile"><br><sub><b>Profile:</b> progress, badges, switching profiles</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/today-dark.png" alt="Dark theme"><br><sub><b>Dark theme</b></sub></td>
    <td><img src="docs/screenshots/welcome.png" alt="Profile creation"><br><sub><b>First launch:</b> create a profile</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/m-today.png" alt="Mobile: today" width="250">
  &nbsp;
  <img src="docs/screenshots/m-practice.png" alt="Mobile: practice" width="250">
  &nbsp;
  <img src="docs/screenshots/m-dialogs.png" alt="Mobile: dialogues" width="250">
</p>

## 🚀 Running it

It is a static site with no dependencies and no build step. The data is loaded with `fetch`, so open it through any local server rather than as a file:

```bash
git clone https://github.com/ARIIVIDERCHII/Japanese_language_learning_website.git
cd Japanese_language_learning_website
python -m http.server 8000
# open http://localhost:8000
```

To put it online, enable **GitHub Pages** in the repository settings (Settings → Pages → Deploy from a branch → `main` / root). Any other static host works too.

### Two modes

| | In a regular browser | Opened as a Claude artifact |
|---|---|---|
| Exercises, dialogues, statistics, profiles | ✅ | ✅ |
| Where progress is saved | browser `localStorage` | your Claude account, synced across devices |
| Voice | browser speech synthesis | Claude voices |
| Free conversation, AI-generated sentences, translation checking | — | ✅ |

## 🗂 Project structure

```
index.html          the page shell, header and navigation
css/                styles (app.css, profile.css), light and dark themes
js/
  util.js  jp.js    helpers, kana/romaji, furigana, registers
  data.js           loads the corpus from data/
  srs.js            spaced repetition
  store.js          profiles, words, history, local and cloud storage
  ex.js             exercise generator
  ai.js             Claude: generation, checking, voice
  ui.js  app.js     shared components, routing, start-up
  views/            screens: today, practice, train, words, dialogs, talk, stats, prefs, profile
data/
  words.json        1,591 words with 9,493 example sentences
  dialogs.json      48 branching dialogues
  texts.json        120 gapped texts
  scenes.json       150 picture situations
  styles.json       400 "same idea, different register" sets
```

The corpus of example sentences by register:

| Tameguchi (casual) | です／ます (polite) | Keigo (business) | Slang |
|:-:|:-:|:-:|:-:|
| 4,389 | 2,488 | 1,747 | 869 |

---

<div align="center">

頑張って！ · Good luck with your Japanese!

</div>
