# 札の中で動く短い動画の元を作る。見本18本の場面を2組に分け、36種類にする。使い方: python3 cards.py 見本(json)のフォルダ 出力先
import json, sys, copy
T,O=sys.argv[1:3]
A=dict(launch=(2,5,0),saas=(4,0,3),award=(1,0,2),stage=(4,2,3),tabi=(2,0,1),reel=(1,2,4),report=(2,1,3),trailer=(6,2,5),shikumi=(1,3,2),lyrics=(1,0,4),single=(0,3,1),comic=(1,4,0),howto=(2,1,5),kosaku=(0,3,1),night=(2,1,4),recruit=(3,1,5),sale=(2,0,1),yado=(1,4,0))
B=dict(launch=(1,3,4),saas=(1,2,5),award=(3,4),stage=(0,1,5),tabi=(3,4),reel=(0,3,5),report=(0,4,5),trailer=(0,1,3),shikumi=(0,4),lyrics=(3,2),single=(2,4,5),comic=(2,3,5),howto=(0,3,4),kosaku=(2,4,5),night=(0,3,5),recruit=(0,2,4),sale=(3,4,5),yado=(2,3,5))
for k,P in (('a',A),('b',B)):
    for n,ix in P.items():
        p=json.load(open(f'{T}/{n}.json')); ss=[]
        for i in ix:
            s=copy.deepcopy(p['scenes'][i]); s['dur']=min(s['dur'],1.5); s.pop('trans',None); ss.append(s)
        p['scenes']=ss; p['overlays']=[]; p['audio']={"bpm":120,"sfx":[],"voice":[]}; p.pop('captions',None); json.dump(p,open(f'{O}/{k}_{n}.json','w'),ensure_ascii=False)
