# 作品ブランチの索引(2026-12-21 時点)

試験で作った作品のソース・確認画像・記録は、**`main` に入れずにブランチに残している**。動画・音声・確認画像が多く、全部を `main` に入れると合計で約 700MB 増えるため。手順書(`SKILL.md`・`references/`)と道具(`tools/`・`sound-kit/`)だけを `main` に入れる。

## 使い方
```bash
git fetch origin <ブランチ名>
git show origin/<ブランチ名>:<パス>                      # 1ファイルだけ読む
git checkout origin/<ブランチ名> -- <フォルダ>            # フォルダだけ取り出す(コミットしない)
```
読むのは、同じ種類の作品を作る時の手本、または道具(下の表の「道具」)が要る時だけ。

## 作品ブランチ
大きさは、`main` に無いファイルの合計(概算)。

| ブランチ | 日付 | 中身 | 大きさ | 状態 |
|---|---|---|---|---|
| `claude/mv-art-direction-first` | 11/10〜11/12 | MV『夜明けの回路』の作り直し。**「ポリゴンくさい」への対策の試験**(美術を先に決める: 木版画風 + 2.5D のカメラ)。`claude-video-skill/examples/mv-yoake/art-direction/`。下の `mv-yoake-no-kairo` の内容も含む | 196MB | **途中**。区間ごとの書き出しまで(53秒の通しは未)。美術は利用者の判断待ち(`TECH_PASS_ART_PENDING`)。最新の報告は `art-direction/MOTION_PART2_REVIEW.md`(§7 が利用者に見てほしい点、§8 が次の計画)。確認用の動画は当時の作業フォルダにあり消えている。作り直すには曲 `MV_segment_A_122-175.mp3` が要る(リポジトリに無い) |
| `claude/mv-yoake-no-kairo` | 11/09〜11/10 | MV『夜明けの回路』の初稿 v1(2D タイポグラフィ、53秒)と道具 | 39MB | 完了。**道具**: `examples/mv-yoake/src/tools/`(vocal_probe・vocal_isolate・pitch_map・whisper_check・lyric_check_video・cue_check) |
| `claude/skill-2d-trial2` | 11/09 | LUMIWAKE 30秒(2D ゲームティザー)。Opus/high と Sonnet/medium の比較 | 21MB | 完了(`lessons-2026-11.md` §1) |
| `claude/skill-2d-trial` | 10/30 | LUMIWAKE 15秒 v1 と所見 | 1MB | 完了 |
| `claude/crystal-sky` | 10/29〜10/30 | 3D 20秒「水晶の空」(three.js、島の作り直し v2、音の差し替え W/R) | 45MB | 完了(`3d-quality/` の実例) |
| `claude/crystal-sky-midi` | 10/29 | 「水晶の空」の MIDI 曲の候補 M1/M2 | 9MB | 完了 |
| `pc/crystal-sky-audio` | 10/29 | 利用者の PC の Audio Studio で作った曲の候補 E1〜E3 | 16MB | 完了 |
| `claude/neon-alley-reference` | 10/29 | 3D「NEON ALLEY」(スキルなしで作り、利用者が承認した版) | 6MB | 完了 |
| `claude/motion2d-hitotsuzutsu` | 10/28 | 2D 15秒「ひとつずつ」(2D 側の検証。利用者が「基本満足」) | 6MB | 完了 |
| `claude/anime-ad` | 10/01〜10/08 | 30秒 CM、第1話ショート版、比較試験の材料 | 281MB | 完了。手順書の部分は `main` のほうが新しい |
| `claude/tiktok-viral-motion-graphics-a0vp3s` | 09/29 | ISLAND 7 の動画(オープニング・解説・統合版、BGM 切り替え) | 23MB | 完了 |
| `claude/tiktok-motion-graphics-audio-j5u65w` | 09/29 | ISLAND 7 の TikTok ティーザー(音声・セリフつき) | 20MB | 完了 |

## `main` に取り込み済み(ブランチは残っているが、読まなくてよい)
`claude/skill-windows-compat`(2026-12-21 に取り込み)/`claude/tiktok-motion-graphics-tool-20kv97`(TikTok Studio の修正。2026-12-21 に取り込み)/`claude/skill-3d-quality`/`claude/cleanup-pycache`/`claude/skill-tool-fixes`/`claude/skill-lessons-2026-11`/`claude/sound-upgrade`/`claude/video-skill`(手順書の部分は `main` のほうが新しい)。
