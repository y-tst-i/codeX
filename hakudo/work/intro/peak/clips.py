# 見せ場の下書き用：札の中で動く短い動画の元を作る。使い方: python3 clips.py 見本(json)のフォルダ 出力先
import json, sys, os, copy
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))+'/..')
T,O=sys.argv[1:3]
# 見本ごとに、よく動く場面を3つ選び、1.5秒ずつで切り替える
PICK=dict(launch=(2,5,0),saas=(4,0,3),award=(1,0,2),stage=(4,2,3),tabi=(2,0,1),reel=(1,2,4),report=(2,1,3),trailer=(6,2,5),shikumi=(1,3,2),lyrics=(1,0,4),single=(0,3,1),comic=(1,4,0),howto=(2,1,5),kosaku=(0,3,1),night=(2,1,4),recruit=(3,1,5),sale=(2,0,1),yado=(1,4,0))
for n,ix in PICK.items():
    p=json.load(open(f'{T}/{n}.json')); ss=[]
    for i in ix:
        s=copy.deepcopy(p['scenes'][i]); s['dur']=min(s['dur'],1.5); s.pop('trans',None); ss.append(s)
    p['scenes']=ss; p['overlays']=[]; p['audio']={"bpm":120,"sfx":[],"voice":[]}; p.pop('captions',None); json.dump(p,open(f'{O}/c_{n}.json','w'),ensure_ascii=False)
