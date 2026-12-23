#!/bin/bash
# 下書きを、短い区間に分けて書き出してつなぐ（動画の札が多く、続けて書き出すとメモリが足りなくなるため）。使い方: bash render.sh 作業フォルダ 番号 長さ(秒) [倍率] [残像の枚数]
O=$1; N=$2; D=$3; SC=${4:-0.6667}; BL=${5:-8}; cd "$(dirname "$0")/../../.."; T=$O/seg$N; rm -rf "$T"; mkdir -p "$T"
python3 -c "
t=0;i=0
while t<$D-1e-6: print(i,t,min($D,round(t+1.5,3))); t=round(t+1.5,3); i+=1" | xargs -P 2 -L 1 sh -c 'for k in 1 2 3; do node cli/render.mjs '$O'/cut'$N'.json '$T'/s$(printf %02d $0).mp4 --scale '$SC' --blur '$BL' --from $1 --to $2 --crf 17 --jobs 2 >'$T'/$0.log 2>&1 && break; done'
node cli/render.mjs $O/cut$N.json $T/a.wav >/dev/null 2>&1; for f in $T/s*.mp4; do echo "file '$f'"; done > $T/l.txt
ffmpeg -v error -y -f concat -safe 0 -i $T/l.txt -i $T/a.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -t $D -movflags +faststart $O/cut$N.mp4 && echo "ok $N $(ffprobe -v error -count_frames -select_streams v -show_entries stream=nb_read_frames -of csv=p=0 $O/cut$N.mp4) コマ"
