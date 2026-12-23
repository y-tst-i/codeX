#!/bin/bash
# つなぎ3種類の短い見本を作る。使い方: bash work/links/build.sh 出力先（先に npm run build）
# 1つの台本から、つなぎ有り（名前.mp4）と、つなぎ無し（名前_なし.mp4。残る物が毎回あらためて出てくる版）を作る
set -e; O=$(mkdir -p "$1" && cd "$1" && pwd); cd "$(dirname "$0")/../.."
for n in 1_hakobu 2_kawaru 3_hirogaru; do
  node cli/render.mjs work/links/$n.json $O/$n.json >/dev/null
  python3 - $O/$n.json $O/${n}_なし.json <<'P'
import json,sys
p=json.load(open(sys.argv[1]))
for s in p['scenes']:
    for n in s.pop('link',[]):
        for l in s['layers']:
            if l.get('tag')==n['to'] or l['id']==n['to']: l['in']={"type":"pop","dur":0.5,"delay":0.15}
json.dump(p,open(sys.argv[2],'w'),ensure_ascii=False)
P
  for v in $n ${n}_なし; do node cli/render.mjs $O/$v.json $O/$v.mp4 --blur 8 --crf 17 --jobs 2 >/dev/null 2>&1; done; echo "ok $n"
done
