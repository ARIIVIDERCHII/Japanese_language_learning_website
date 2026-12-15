<div align="center">

# 語 生きた日本語

### 実際に使われている日本語で覚える単語トレーナー

[English](README.md) · **日本語** · [Русский](README.ru.md)

![Vanilla JS](https://img.shields.io/badge/vanilla-JS-f7df1e?style=flat-square&logo=javascript&logoColor=black)
![ビルド不要](https://img.shields.io/badge/ビルド-不要-2b3a8f?style=flat-square)
![単語](https://img.shields.io/badge/単語-1%2C591語-c8321e?style=flat-square)
![例文](https://img.shields.io/badge/例文-9%2C493文-c8321e?style=flat-square)
![会話](https://img.shields.io/badge/会話シーン-48-2b3a8f?style=flat-square)

<img src="docs/screenshots/today.png" alt="「今日」画面：今日の目標、単語マップ、おすすめ" width="900">

</div>

---

教科書で習うのは「これはペンです」。でも実際には、友だちには「マジで？」、同僚には「お疲れ様です」、お客様には「恐れ入りますが…」と言いますよね。

**「生きた日本語」** は、*あなた* が覚えた単語を、自然なフレーズの中で練習するアプリです。友だち同士の **タメ口**、丁寧な **です・ます**、仕事で使う **敬語**、そして **スラング**。単語の意味だけでなく、「誰に、どう言うか」まで身につきます。

> 🇷🇺 画面はロシア語です。ロシア語話者の日本語学習者のために作られました。

## ✨ 主な機能

### 📚 自分だけの単語帳
- **1,591語** の内蔵データベースを、漢字・かな・ローマ字・ロシア語訳で検索できます。
- 単語は1つずつ追加しても、リストでまとめて貼り付けても、用意されたセットから選んでもOK。
- データベースにない単語も自分で追加できます。
- どの単語にも、4つの話し方それぞれの生きた例文が付いています。

### 🎯 9種類の練習問題
| 練習 | 内容 |
|---|---|
| **穴埋め（選択）** | フレーズの空欄に入る単語を選ぶ |
| **穴埋め（入力）** | 空欄の単語を正しい形で書く（ローマ字入力もOK：`tabeta` → たべた） |
| **並べ替え** | フレーズのかたまりを自然な順番に並べる |
| **聞き取り** | 音声を聞いて、聞こえた単語を書く |
| **イラスト** | 絵を見て単語を当てる・書く |
| **話し方** | 同じ内容を友だち・同僚・お客様に言うなら？ 場面に合うものを選ぶ |
| **何て言う？** | 絵で示された場面で、日本人が言いそうなセリフを選ぶ |
| **長文の穴埋め** | メッセージ、メール、短い話に自分の単語を入れる |
| **翻訳** | ロシア語の文を、その単語を使って日本語に訳す（Claude が添削） |

**オートミックス** は単語ごとに問題を選びます。復習のタイミングが来た単語、間違えた単語、「分かるけど自分では使えない」単語を優先します。単語に慣れるにつれて、選択問題から自由な翻訳へと難しくなっていきます。

### 💬 会話シーン
**48の分岐する会話**：友だちと居酒屋、遅刻しそうなときの LINE、コンビニ、上司との会話、お客様への電話など。自分の番では、ネイティブが言いそうなセリフを選びます。ほかの選択肢がなぜ不自然なのかも解説されます。

### 🧠 かしこい復習
- 単語ごとの間隔反復（SRS）。
- **単語マップ** で、覚えたての単語、忘れかけの単語、そして **「化石化」した単語**（見れば分かるのに自分では使えない単語）がひと目で分かります。
- 今日の目標、連続日数、次に練習すべきことの提案。

### 📊 統計
正答率の推移、半年分のアクティビティヒートマップ、苦手な話し方と問題タイプ、単語ごとの成績、まちがいの記録。

### 👥 プロフィール
- 1つのブラウザで最大8人まで。漢字アバター、色、JLPT レベル（N5〜N1）を設定できます。
- バッジは13種類。
- 学習データはファイルで書き出し・読み込みができます。
- 友だちにサイトを共有すれば、友だちは自分のプロフィールを作れます。進み具合は別々に保存されます。

### 🔊 そのほか
ゆっくり再生もできる音声読み上げ、ふりがな（常に表示／マウスを乗せたとき／非表示）、ライト・ダークテーマ、下部タブ付きのスマホ表示。

## 📸 スクリーンショット

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/train.png" alt="聞き取り問題"><br><sub><b>練習：</b>音声を聞いて空欄の単語を書く</sub></td>
    <td width="50%"><img src="docs/screenshots/dialog.png" alt="居酒屋での会話"><br><sub><b>会話：</b>友だちなら実際に何て言う？</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/words.png" alt="単語帳"><br><sub><b>単語帳：</b>データベース検索と単語ごとの進み具合</sub></td>
    <td><img src="docs/screenshots/practice.png" alt="練習の設定"><br><sub><b>練習：</b>オートミックスか、自分で組み合わせる</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/stats.png" alt="統計"><br><sub><b>統計：</b>何を練習すべきか、どこでつまずいているか</sub></td>
    <td><img src="docs/screenshots/profile.png" alt="プロフィール"><br><sub><b>プロフィール：</b>進み具合、バッジ、切り替え</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/today-dark.png" alt="ダークテーマ"><br><sub><b>ダークテーマ</b></sub></td>
    <td><img src="docs/screenshots/welcome.png" alt="プロフィール作成"><br><sub><b>初回起動：</b>プロフィールを作る</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/m-today.png" alt="スマホ：今日" width="250">
  &nbsp;
  <img src="docs/screenshots/m-practice.png" alt="スマホ：練習" width="250">
  &nbsp;
  <img src="docs/screenshots/m-dialogs.png" alt="スマホ：会話" width="250">
</p>

## 🚀 起動方法

依存ライブラリもビルドも不要な静的サイトです。データは `fetch` で読み込むので、ファイルを直接開くのではなく、ローカルサーバー経由で開いてください。

```bash
git clone https://github.com/ARIIVIDERCHII/Japanese_language_learning_website.git
cd Japanese_language_learning_website
python -m http.server 8000
# http://localhost:8000 を開く
```

公開するには、リポジトリの設定で **GitHub Pages** を有効にしてください（Settings → Pages → Deploy from a branch → `main` / root）。ほかの静的ホスティングでも動きます。

### 2つのモード

| | 普通のブラウザ | Claude のアーティファクトとして開いた場合 |
|---|---|---|
| 練習問題・会話・統計・プロフィール | ✅ | ✅ |
| 学習データの保存先 | ブラウザの `localStorage` | Claude アカウント（端末間で同期） |
| 音声 | ブラウザの音声合成 | Claude の音声 |
| 自由会話、AI による例文生成、翻訳の添削 | — | ✅ |

## 🗂 ファイル構成

```
index.html          ページの骨組み、ヘッダー、ナビゲーション
css/                スタイル（app.css, profile.css）、ライト・ダークテーマ
js/
  util.js  jp.js    ユーティリティ、かな・ローマ字、ふりがな、話し方
  data.js           data/ からデータを読み込む
  srs.js            間隔反復
  store.js          プロフィール、単語、履歴、ローカル・クラウド保存
  ex.js             練習問題の生成
  ai.js             Claude：生成、添削、音声
  ui.js  app.js     共通コンポーネント、ルーティング、起動
  views/            各画面：今日、練習、単語、会話、フリートーク、統計、設定、プロフィール
data/
  words.json        1,591語と9,493の例文
  dialogs.json      48の分岐会話
  texts.json        120の穴埋め長文
  scenes.json       150のイラスト場面
  styles.json       「同じ内容を別の話し方で」400セット
```

話し方ごとの例文数：

| タメ口 | です・ます | 敬語 | スラング |
|:-:|:-:|:-:|:-:|
| 4,389 | 2,488 | 1,747 | 869 |

---

<div align="center">

頑張って！ · 日本語の勉強、応援しています！

</div>
