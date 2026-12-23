#!/bin/bash
# 見本の1本を最初から作る。使い方: bash work/intro/v1/build.sh 作業用フォルダ（先に npm run build && npm run skill）
set -e; O=$(mkdir -p "$1/img" "$1/tpl" && cd "$1" && pwd); cd "$(dirname "$0")/../../.."; W=work/intro/v1; R="node cli/render.mjs"
python3 $W/clips.py $O
for n in $(awk '{print $1}' $W/wall.txt); do node skill/scripts/hakudo.mjs template $n $O/tpl/$n.json >/dev/null; done
awk '{for(i=2;i<=NF;i++) print $1,$i,i-1}' $W/wall.txt | xargs -P 4 -L 1 sh -c "$R $O/tpl/\$0.json $O/img/w_\$0\$2.png --at \$1 --scale 0.45 >/dev/null"
for k in pc_circle pc_star pc_text pc_small paper; do $R $O/$k.json $O/img/$k.png --at 1 --alpha; done
$R $O/bread.json $O/img/bread.mp4 --crf 12 --jobs 4; for k in sale yado launch; do $R $O/$k.json $O/img/$k.mp4 --crf 12 --scale 0.8 --jobs 4; done
echo '{"name":"曲","style":"studio","song":"launch","scenes":[{"recipe":"mood","beats":44,"slots":{"text":"."}}]}' > $O/song_s.json; $R $O/song_s.json $O/song.json
python3 - $O/song.json <<'P'
import json,sys; j=json.load(open(sys.argv[1])); j['audio']['sfx']=[]; json.dump(j,open(sys.argv[1],'w'))
P
$R $O/song.json $O/song.wav; python3 $W/music.py $O/song.wav $O/img/music.wav
python3 $W/main.py $O dark; $R $O/pc_line.json $O/img/pc_line.png --at 1 --alpha; $R $O/main_dark.json $O/HAKUDO紹介.mp4 --jobs 4; python3 $W/seams.py $O/HAKUDO紹介.mp4 $O/連続コマ
