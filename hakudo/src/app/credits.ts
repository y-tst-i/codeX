export const CREDITS: { name: string; what: string; license: string }[] = [
  { name: "効果音（録音）", what: "Kenney のゲーム用効果音から選び、長さ・音量・当たりの位置を整えた物", license: "CC0 1.0（著作権の放棄。表記不要）" },
  { name: "効果音（合成）", what: "earshot で計算して作った物。木・金属・扉・布の4つは、Kenney の録音と重ねてある", license: "MIT License（earshot）。できた音は用途を問わず利用可" },
  { name: "内蔵の曲", what: "ACE-Step 1.5 で作った9曲。小節の頭で切り、音量をそろえた", license: "ACE-Step 1.5：MIT License。できた曲は商用利用可" },
  { name: "声（AivisSpeech）", what: "お使いのパソコンの AivisSpeech で作った声。声そのものはこのツールに入っていない", license: "声ごとに決まりが違う。使う声のページ（AivisHub）で、商用利用と表記の決まりを確かめてください" },
  { name: "書体", what: "内蔵の Noto Sans JP（約3,500字）と、使う時に読み込む Google Fonts の書体", license: "SIL Open Font License 1.1（動画・商用での利用可）" },
  { name: "three.js", what: "立体の計算", license: "MIT License" },
  { name: "Mediabunny", what: "MP4・WebM のファイル作り（変更せずに使用）", license: "Mozilla Public License 2.0　https://github.com/Vanilagy/mediabunny" },
  { name: "動きの呼び名と番号", what: "参考例集 Motion Prompt（© 2026 Shohei Ohtaki）の番号で頼めるようにした対応表。動きは自作", license: "MIT License　https://showheyohtaki.github.io/motion-prompt/" },
  { name: "React・Immer・fflate", what: "画面・取り消し・圧縮", license: "MIT License" },
  { name: "Anthropic SDK", what: "API キーで Claude と直接やり取りする時に使用", license: "Apache License 2.0" }
];
