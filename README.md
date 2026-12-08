# しりとり完全解析ラボ / 読み切りしりとり

実在の辞書（JMdict 常用名詞 21,681 語）で「しりとり」を**ゲーム理論的に厳密に解いた**実験と、
その解析器を積んだ「絶対に読み負けない AI」と対戦できるブラウザゲーム。

*English summary.* Shiritori (the Japanese word-chain game) solved exactly as a combinatorial game on a real
dictionary (21,681 common JMdict nouns). The player who replies to the opening word しりとり wins, and the only
winning replies end in よ or る; with all words unused, the only kana that lose when you must start a word with them are る, ず and よ. The solver
(with move cancellation, static pruning of trap kana and a shared transposition table) powers a browser game against
an AI that never misreads a position.

- 遊ぶ: `web/dist/index.html` をブラウザで開く（単一ファイル・オフライン可）

## 結果（2026-12-06）

ルール: 使った語は再使用不可／「ん」で終わる語は不可（＝言えば負け）／語尾の「ー」は無視して直前の字、
小書き文字は大きく（でんしゃ→や）、濁点は区別。同音の語は 1 語扱い。言える語が無くなった側が負け。

1. **「しりとり」の次の人（「り」から始める側）が必勝**。勝てる初手は「よ」か「る」で終わる語だけ
   （例: 領収書〈りょうしゅうしょ〉、立方メートル）。
   「り」から言える語は 50 種類の語尾に分かれるが、そのうち 48 種類は負け。**「りんご」は負け**。
2. 全語が残っている状態で「◯から始めなさい」と渡されたら負けになる字は、実在のかなでは **る・ず・よ の 3 つだけ**。
3. 直感に反する例: **「う」**は 始まる語 291 / 終わる語 2,707 と、数の上では最悪の罠に見えるのに、渡された側の**勝ち**。
   単純な「終わる語÷始まる語」の比率では勝敗は決まらない。
4. 勝ち筋の中身は「ず攻め」「よ攻め」「る攻め」。相手の返しに対して ず・よ・る で終わる語を返し続ける
   （`node tools/explain.js` で実際の語による勝ち筋の木を出力）。終盤は「ルール→ルー→ルーブル→ルミノール」のような る の取り合いになる。
5. 辞書の大きさと解きにくさは**単調ではない**（`reports/scaling.md`）。〜3,200 語と 12,800 語以上は一瞬で解けるが、
   4,800〜9,600 語の中規模帯は 120 秒でも解けなかった。大辞書では少数の罠字がゲームを早く決めてしまうため。

## 独自性（先行研究との差）

- しりとりをグラフ上のゲーム（Edge Geography の多重辺版、一般には PSPACE 完全）とみなし、
  逆向きの辺の組を相殺できることは既存研究（東大, 情報処理学会論文誌 IPSJ-JNL4310007）が示している。
  ただし実在の大規模辞書での完全解析結果は見当たらなかった。
- 本プロジェクトで加えた点:
  - **相殺が着手で崩れない**ことに着目（相殺後は各頂点対で片方向しか辺が残らず、着手は辺を減らすだけ）
    → 相殺は根で 1 回だけで済み、探索全体が向き付き多重グラフ上で走る。ループ（同じ字で始まり終わる語）は偶奇だけが残る。
  - **罠の静的枝刈り**: 出口の無い字（シンク）へ入れる字は「入った瞬間負け」で、その性質は終局まで消えない
    → そこへの辺を全部消し、新たに出口を失った字をシンクとして反復。
  - Zobrist ハッシュを「個数 0 ⇒ 0」で正準化し、異なる根の探索間で置換表を共有。
  - 解析器をそのまま Web Worker に載せ、**人間が必勝側を持って、勝ち筋を何手保てるか**を競うゲームにした。

## 検証

- `npm test`: 相殺定理・枝刈りの健全性を、ランダム多重グラフ上の総当たり（4,268 局面）と全一致で確認。
- `tools/selfplay.js`: 「勝ち」と判定した側が負けたら違反として数える自己対戦。全辞書で対ランダム 10 局・対 AI 5 局、違反 0。
- `tools/simulate.js`: 必勝側を完璧に指し続けると必ず勝てる（183〜301 語の対局で確認）。
- `tools/e2e.mjs`, `tools/e2e-full.mjs`（Playwright, 実ブラウザ）: 入力（かな・カタカナ・漢字・同形異音語）、拒否理由、
  ヒント、逆転表示、勝ち／負けの終局表示、ライト／ダーク両テーマ。ヒント通りに 329 手指して勝ち切ることを確認。

## 構成

```
src/shiritori.js   ゲームモデル・相殺・罠枝刈り・厳密ソルバ（Node/ブラウザ共通）
src/game.js        実単語の対局状態と AI（勝ちなら最短で詰め、負けなら人間が間違えやすい手を選ぶ）
src/words.js       頻度順（同順位は読みのハッシュで並べ、五十音の偏りを避ける）
tools/             辞書構築・実験・解説・自己対戦・E2E
web/               UI テンプレートと worker、dist/ にビルド成果物
reports/           scaling.md, kana-table.json, スクリーンショット
```

再現: `python3 -I tools/build_words.py data/raw/JMdict_e.gz data/words.json && npm test && node tools/analysis.js && node tools/build_web.js`
（JMdict_e.gz は http://ftp.edrdg.org/pub/Nihongo/JMdict_e.gz）

## 限界・今後

- 結論は**辞書依存**。JMdict 常用名詞は固有名詞を含まず、漢語の抽象名詞が多い。子ども向け語彙や地名などに変えると答えも変わる。
- 中規模辞書（4,800〜9,600 語）は未解決。証明数探索（df-pn）や、勝敗に効かない部分グラフの分解が次の手。
- 序盤の一部局面で AI の思考が約 3 秒かかる（以降は 0.6〜1.3 秒）。序盤の定跡表を事前計算すれば解消できる。
- 相殺・枝刈りの健全性は証明の概略と総当たりでの一致で確認したもので、形式的証明ではない。

## 作成について
この研究は、Claude Code（Anthropic の Claude）が自律的に設計・実装・検証しました。

## ライセンス
- コード: MIT（`LICENSE`）。
- 辞書から作ったデータ（`data/words.json`、`reports/kana-table.json`、それらを含む `web/dist/`）:
  JMdict（© Electronic Dictionary Research and Development Group）に基づき、
  [EDRDG のライセンス](https://www.edrdg.org/edrdg/licence.html)に従って CC BY-SA 4.0 で配布します。
