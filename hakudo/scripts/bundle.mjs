// 手元のパソコンで使う一式（dist/HAKUDO.zip）を作る。使い方: npm run build && npm run zip
import { zipSync } from "fflate";
import { readFileSync, writeFileSync } from "node:fs";
const at = (p) => new URL("../" + p, import.meta.url), D = "HAKUDO/";
const note = `HAKUDO（拍動） ― 文字・図形・立体・音で動画を作る道具

■ 開き方
・Windows：「HAKUDO起動.bat」をダブルクリックする。ブラウザーに編集画面が開きます。
  使っている間は、一緒に出る黒い窓を閉じないでください。終わる時は、その窓を閉じます。
・Mac や、起動ファイルを使わない時：「HAKUDO.html」を Chrome か Edge で開く。
  この開き方では、AivisSpeech の声は音声ファイルにして読み込みます。

「WindowsによってPCが保護されました」と出た時は、「詳細情報」→「実行」で進めます。
この起動ファイルは、同じ場所の HAKUDO.html を、このパソコンの中だけに見せる小さなプログラムです。
メモ帳で開くと、中身を全部読めます。

■ セリフや語りを入れる（AivisSpeech）
1. AivisSpeech のアプリを開いておく
2. HAKUDO起動.bat から HAKUDO を開き、作品を開く
3. 左の「音」→「吹き込み」を開く（自動でつながります）
4. 場面ごとに読む文を書く（「母：おはよう」のように書くと、人物ごとに声を変えられます）
5. 「まとめて吹き込む」を押す。声の長さに合わせて、場面と曲がそろいます
声ごとに利用の決まりが違います。使う声のページで、商用利用とクレジットの決まりを確かめてください。

■ 覚えておくこと
・作品はブラウザーの中に自動で保存されます。控えは Ctrl+S でファイルに保存してください。
・起動ファイルで開いた時と、HAKUDO.html を直接開いた時では、「続きから」に出る作品が別々です。
  移す時は、Ctrl+S で保存したファイルを、もう一方で開いてください。
・Claude のチャットで受け取った動画の HTML も、最初の画面に放り込めば開けます。
・使っている素材とその条件は、NOTICES.md と、画面の「使い方 → 素材とライセンス」にあります。
`;
const f = { [D + "HAKUDO.html"]: [readFileSync(at("dist/HAKUDO.html")), { level: 9 }], [D + "HAKUDO起動.bat"]: readFileSync(at("win/HAKUDO起動.bat")), [D + "はじめに.txt"]: new TextEncoder().encode("\ufeff" + note.replace(/\n/g, "\r\n")), [D + "NOTICES.md"]: readFileSync(at("NOTICES.md")) };
const z = zipSync(f); writeFileSync(at("dist/HAKUDO.zip"), z); console.log(`dist/HAKUDO.zip  ${(z.length / 1048576).toFixed(1)} MB（${Object.keys(f).length} ファイル）`);
