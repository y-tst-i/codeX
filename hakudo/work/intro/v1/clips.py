# 札の中で動く、短い作品を書き出す元を作る。使い方: python3 clips.py 出力先
import json, sys, subprocess, os, copy
O=sys.argv[1]; HK=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..')
def run(*a): subprocess.run(['node',*a],cwd=HK,check=True,stdout=subprocess.DEVNULL)
def comp(name,story):
    json.dump(story,open(f'{O}/{name}_s.json','w'),ensure_ascii=False); run('cli/render.mjs',f'{O}/{name}_s.json',f'{O}/{name}_p.json'); return json.load(open(f'{O}/{name}_p.json'))
def save(name,p): json.dump(p,open(f'{O}/{name}.json','w'),ensure_ascii=False)
def still(l):
    l=copy.deepcopy(l)
    for k in ('in','out','tin','tout'): l.pop(k,None)
    return l
# 1 冬の大感謝祭（空だったギザギザに言葉を入れる）
p=comp('sale',{"style":"pop","bpm":120,"song":None,"w":1080,"h":1920,"scenes":[{"recipe":"title","beats":8,"slots":{"kicker":"3日間だけ","title":"冬の\n大感謝祭","sub":"ぜんぶ、この冬いちばんの値段。","hero":"0","v":"0"}}]})
L=p['scenes'][0]['layers']; b=[l for l in L if l.get('shape')=='burst'][-1]
L.append({"id":"bt","type":"text","text":"全品\n特価","x":b['x'],"y":b['y'],"size":b['w']*0.27,"lh":1.02,"align":"center","font":"$head","weight":900,"color":"#ffffff","rot":-8,"stroke":{"color":"$fg","w":b['w']*0.03},"in":{"type":"stamp","dur":0.35,"delay":0.35},"loop":{"type":"beat","amt":0.8}})
p['audio']['sfx']=[]; save('sale',p)
# 2 山あいの宿
p=comp('yado',{"style":"mincho","bpm":120,"song":None,"w":1080,"h":1920,"scenes":[{"recipe":"title","beats":8,"slots":{"kicker":"山あいの、\n小さな宿。","title":"湯けむりの宿","sub":"","hero":"0","v":"0"}}]}); p['audio']['sfx']=[]; save('yado',p)
# 3 新しい目覚まし時計
p=comp('launch',{"style":"studio","bpm":120,"song":None,"scenes":[{"recipe":"title3d","ground":3,"beats":8,"slots":{"kicker":"2027年 春 発売","title":"HIKARI","sub":"光で起こす、目覚まし時計。","mat":"gloss"}}]}); p['audio']['sfx']=[]; save('launch',p)
# 0 駅前のパン屋（導入でしっかり見せる1本）
full=comp('bread0',{"style":"riso","bpm":120,"song":None,"scenes":[{"recipe":"title","beats":8,"ground":0,"slots":{"kicker":"4月11日（日）オープン","title":"駅前に、\n*パン屋*ができます。","sub":"改札を出て、歩いて2分。","hero":"0","v":"0"}}]})
sc=full['scenes'][0]; UP=-34
for l in sc['layers']:
    l['y']+=UP
    if l.get('shape')=='wave': l['repeat']['n']=2
    if l['type']=='text': l['x']+=34
D1,D2,D3=2.0,2.25,4.35
s1={"id":"b1","dur":D1,"bg":"$bg","cam":{"zoom":[{"t":0,"v":1,"e":"inOut"},{"t":D1+0.3,"v":1.035}]},"layers":[still(l) for l in sc['layers']]}
CR="M15 36 C0 32 -1 8 26 5 C40 3 60 3 74 5 C101 8 100 32 85 36 L85 86 Q85 95 76 95 L24 95 Q15 95 15 86 Z"; CB="M22 33 C7 30 6 13 28 11 C41 9 59 9 72 11 C94 13 93 30 78 33 L78 83 Q78 88 73 88 L27 88 Q22 88 22 83 Z"
def P(d,fill,**o): return {"type":"shape","shape":"path","d":d,"vb":[100,100],"x":960,"y":480,"w":620,"h":620,"fill":fill,**o}
j=[{"t":0,"v":620,"e":"hold"},{"t":0.12,"v":620,"e":"outExpo"},{"t":0.5,"v":-46,"e":"inOut"},{"t":0.82,"v":10,"e":"outBack"},{"t":1.05,"v":0}]  # 飛び出して落ち着く
dy=lambda: [{**k,"v":k["v"]+470} for k in j]
steam="M50 95 C30 75 70 60 50 40 C30 20 70 15 50 2"
s2={"id":"b2","dur":D2,"bg":"$b","trans":{"type":"print","dur":0.45,"lead":0.5,"dir":"l","ease":"inOut"},"layers":[
 {"type":"gen","gen":"dots","colors":["$b","#1b38a6"],"depth":0,"opacity":0.7},
 *[{"type":"shape","shape":"path","d":steam,"vb":[100,100],"x":960+dx,"y":118,"w":90,"h":150,"fill":None,"stroke":{"color":"#f5f0e4/0.85","w":11},"start":0.75+i*0.1,"trim":{"from":[{"t":0.5,"v":0,"e":"inOut"},{"t":1.7,"v":0.9}],"to":[{"t":0,"v":0,"e":"outCubic"},{"t":0.6,"v":1}]}} for i,dx in enumerate((-120,0,120))],
 {**P(CR,"$a"),"x":972,"y":[{**k,"v":k["v"]+10} for k in dy()]},{**P(CR,"$c"),"y":dy()},{**P(CB,"#fff3d8"),"y":dy()},
 {"type":"shape","shape":"rect","x":965,"y":[{**k,"v":k["v"]+10} for k in dy()],"w":150,"h":126,"r":22,"rot":-9,"fill":"$c"},
 {"type":"shape","shape":"rect","x":945,"y":[{**k,"v":k["v"]-14} for k in dy()],"w":70,"h":18,"r":9,"rot":-9,"fill":"#ffffff/0.85"},
 {"type":"text","text":"朝7時、","x":150,"y":470,"ax":0,"ay":0.5,"align":"left","size":118,"font":"$head","color":"#f5f0e4","tin":{"type":"pop","by":"char","dur":0.4,"gap":0.05,"delay":0.3}},
 {"type":"text","text":"*焼きたて。*","x":1795,"y":470,"ax":1,"ay":0.5,"align":"right","size":110,"font":"$head","color":"#f5f0e4","em":{"color":"$c"},"tin":{"type":"pop","by":"char","dur":0.4,"gap":0.05,"delay":0.75}}]}
hero=[l for l in sc['layers'] if l.get('shape')=='ellipse']
cc=[]
for l in hero:
    q=still(l); q['x']=960+(l['x']-1440)*0.62; q['y']=300+(l['y']-500)*0.62; q['w']=l['w']*0.62; q['h']=l['h']*0.62; q['in']={"type":"pop","dur":0.5}; q.pop('loop',None); cc.append(q)
for q in cc: q['y']=[{"t":0,"v":q['y'],"e":"hold"},{"t":2.25,"v":q['y'],"e":"inOut"},{"t":3.0,"v":q['y']+150}]
s3={"id":"b3","dur":D3,"bg":"$c","trans":{"type":"print","dur":0.45,"lead":0.5,"dir":"u","ease":"inOut"},"layers":[*cc,
 {"type":"text","text":"駅前ベーカリー","x":960,"y":590,"size":150,"font":"$head","color":"$fg","tin":{"type":"pop","by":"char","dur":0.4,"gap":0.04,"delay":0.2},"tout":{"type":"fade","by":"line","dur":0.4},"end":2.3},
 {"type":"text","text":"4月11日（日）オープン","x":960,"y":735,"size":50,"font":"$body","weight":900,"color":"$fg","tin":{"type":"fade","by":"line","dur":0.4,"delay":0.5},"tout":{"type":"fade","by":"line","dur":0.4},"end":2.3}]}
base={k:full[k] for k in ('hakudo','w','h','fps','palette','fonts','finish')}
save('bread',{**base,"name":"駅前ベーカリー","scenes":[s1,s2,s3],"audio":{"bpm":120,"sfx":[],"voice":[]}})
# 粒の元：1つ目の場面の部品を、背景を抜いて分ける。紙の地も1枚
g=dict(pc_circle=('ellipse',),pc_star=('wave','burst'),pc_text=(1,),pc_small=(0,2)); tx=[l for l in sc['layers'] if l['type']=='text']
for n,w in g.items():
    ls=[still(l) for l in sc['layers'] if l.get('shape') in w] if isinstance(w[0],str) else [still(tx[i]) for i in w]
    for l in ls: l.pop('loop',None)
    save(n,{**{**base,"finish":[]},"name":n,"scenes":[{"id":"s","dur":2,"bg":"#00000000","cam":{"zoom":1.04},"layers":ls}]})
save('paper',{**base,"name":"paper","scenes":[{"id":"s","dur":2,"bg":"$bg","layers":[]}]})
