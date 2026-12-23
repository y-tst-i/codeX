#!/bin/bash
# 奥行きの見本を、あり・なしの2本で書き出す。使い方: bash work/depth/build.sh 出力先
set -e; O=$(mkdir -p "$1" && cd "$1" && pwd); cd "$(dirname "$0")/../.."; W=work/depth/okuyuki.json
python3 -c "import json; j=json.load(open('$W')); [x.update(deep=False) for x in j['scenes']]; json.dump(j,open('$O/なし.json','w'),ensure_ascii=False)"
node skill/scripts/hakudo.mjs check $W
node cli/render.mjs $W $O/okuyuki.mp4 --crf 17 --jobs ${JOBS:-3}; node cli/render.mjs $O/なし.json $O/okuyuki_なし.mp4 --crf 17 --jobs ${JOBS:-3}
