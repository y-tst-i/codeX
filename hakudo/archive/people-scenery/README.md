# 保管：人物と景色（本体には入っていません）

人物8人・動き60種・景色61種と、それを組み合わせる「物語の一場面」の型。文字・図形・数字の動画に集中するため、本体から外して保管しています。HAKUDO.html にも、書き方の説明にも入りません。

- `engine/` 人物（actor・people・cast-list）と景色（art・art2）を描くプログラム
- `kit/` 場所・画角・カメラの組み立て（stage）と「物語の一場面」の型（drama）
- `public/people.bin` 人の形と動きのデータ、`scripts/people/` それを作るプログラム
- `restore.patch` 本体へつなぎ直すための差分

元のデータはすべて CC0（MakeHuman / MPFB の基本の体と服、Quaternius の Universal Animation Library 1・2）です。

## 戻し方

1. `engine/` を `src/engine/`、`kit/` を `src/kit/`、`public/people.bin` を `public/`、`scripts/people/` を `scripts/` へ戻す。
2. リポジトリの一番上で次を行う（本体がその後変わっていると、一部は手で直す）。

```bash
git apply --3way hakudo/archive/people-scenery/restore.patch
```
