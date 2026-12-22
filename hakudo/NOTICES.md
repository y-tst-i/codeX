# 使っている物と、その条件

HAKUDO で作った動画は、仕事にも自由に使えます。内蔵の素材は、商用利用でき、動画への表記がいらない物だけです。自分で読み込んだ写真・曲・書体は、それぞれの条件を確かめてください。

## 音

| 物 | 出どころ | 条件 |
|---|---|---|
| 効果音（録音した物） | [Kenney](https://kenney.nl) の効果音集から選び、長さ・音量・当たりの位置を整えた物 | CC0 1.0。表記不要 |
| 効果音（合成した物） | [earshot](https://github.com/Leonxlnx/earshot) v0.4.0 で計算して作った物。木・金属・扉・布の4つは、Kenney の録音と重ねてある | earshot は MIT License © 2026 Leon Lin。できた音は用途を問わず使える |
| 内蔵の9曲 | [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) で作り、小節の頭で切って音量をそろえた物 | モデルは MIT License。できた曲は商用利用できる |

画面から案内している ACE Music（acemusic.ai）は別のサービスです。v1.5 系で作った曲は無料プランでも商用利用でき表記不要、というのは 2026年12月に[規約](https://acemusic.ai/terms)で確かめた内容です。使う前に、最新の規約を見てください。

## 声

声は入っていません。吹き込みは、お使いのパソコンの [AivisSpeech](https://github.com/Aivis-Project/AivisSpeech-Engine) に文を渡して作ります。使える範囲とクレジットの決まりは声のモデルごとに違うので、その声のページで確かめてください。

## 参考にした物

動きの呼び名と番号は、参考例集 [Motion Prompt](https://showheyohtaki.github.io/motion-prompt/)（MIT License © 2026 Shohei Ohtaki）に合わせています。動き・図解・作風のプログラムは、このツールのために書いた物です。

## 書体

- 内蔵：Noto Sans JP（Google Inc.）を、よく使う約3,500字に絞った物。SIL Open Font License 1.1。画面の中では「Hakudo Sans」と呼びます。
- 使う時に Google Fonts から読み込む書体：すべて SIL Open Font License 1.1。

## プログラム

| 物 | 条件 |
|---|---|
| React、React DOM | MIT License © Meta Platforms, Inc. and affiliates |
| three.js | MIT License © three.js authors |
| Immer | MIT License © Michel Weststrate |
| fflate | MIT License © Arjun Barrett |
| Anthropic SDK for TypeScript（@anthropic-ai/sdk） | Apache License 2.0。変更せずに使用 |
| [Mediabunny](https://github.com/Vanilagy/mediabunny) | Mozilla Public License 2.0。変更せずに使用。元のソースは左のリンクから入手できます |

それぞれの全文は、アプリの「使い方 → 素材とライセンス → 全文を見る」と、HAKUDO.html の中（`hk-licenses`）に入っています。
