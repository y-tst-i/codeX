#!/bin/bash
# 見本の1本を最初から作る。使い方: bash work/intro/build.sh 作業用フォルダ（先に npm run build && npm run skill）
set -e; O=$(mkdir -p "$1/img" "$1/tpl" && cd "$1" && pwd); cd "$(dirname "$0")/../.."; W=work/intro; export R="node cli/render.mjs" O
# 1. 見本18本から、札の中で動く短い動画36種類。大（近くを通る札）・中・小（遠い札）の3つの大きさ
for n in launch saas award stage tabi reel report trailer shikumi lyrics single comic howto kosaku night recruit sale yado; do node skill/scripts/hakudo.mjs template $n $O/tpl/$n.json >/dev/null; done
python3 $W/cards.py $O/tpl $O
ls $O/[ab]_*.json | xargs -P 4 -I{} sh -c 'b=$(basename {} .json); s=0.6667; case $b in ?_comic|?_howto|?_kosaku|?_night|?_recruit|?_sale|?_yado) s=0.5334;; ?_single) s=0.6;; esac; $R {} $O/img/l$b.mp4 --crf 15 --scale $s --jobs 1 >/dev/null 2>&1 || echo NG $b
ffmpeg -v error -y -i $O/img/l$b.mp4 -vf "scale=trunc(iw*0.75/2)*2:trunc(ih*0.75/2)*2" -crf 16 -pix_fmt yuv420p $O/img/m$b.mp4; ffmpeg -v error -y -i $O/img/l$b.mp4 -vf "scale=trunc(iw*0.375/2)*2:trunc(ih*0.375/2)*2" -crf 16 -pix_fmt yuv420p $O/img/s$b.mp4'
# 2. 画面いっぱいで見せる4本と、粒の元
python3 $W/heroes.py $O; for k in pc_bread:1 pc_steam:1 pc_text:1 pc_small:1 paper:1 pc_sale:0.7 pc_yado:1.5 pc_launch:0.7; do $R $O/${k%:*}.json $O/img/${k%:*}.png --at ${k#*:} --alpha >/dev/null; done
for k in bread h_sale h_yado h_launch; do $R $O/$k.json $O/img/$k.mp4 --crf 13 --jobs 4 >/dev/null 2>&1; done
# 3. 曲の元（内蔵の「朝焼けの発表会」）
echo '{"name":"曲","style":"studio","song":"launch","scenes":[{"recipe":"mood","beats":44,"slots":{"text":"."}}]}' > $O/song_s.json; $R $O/song_s.json $O/song.json >/dev/null
python3 -c "import json; p='$O/song.json'; j=json.load(open(p)); j['audio']['sfx']=[]; json.dump(j,open(p,'w'))"; $R $O/song.json $O/song.wav >/dev/null 2>&1
# 4. 本編を組んで、書き出す
python3 $W/film.py $O $O/song.wav; for k in line line1 line2 line3; do $R $O/pc_$k.json $O/img/pc_$k.png --at 1 --alpha >/dev/null; done; bash $W/render.sh $O film 25.4; python3 $W/strip.py $O/film.mp4 $O/連続コマ "$(cat $W/phases.txt)" 3
