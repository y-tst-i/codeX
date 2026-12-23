# 画面いっぱいで見せる動画の元を作る：パン屋・冬の大感謝祭・山あいの宿・目覚まし時計。粒の元になる部品も。使い方: python3 heroes.py 出力先
import json, sys, subprocess, os, copy
O=sys.argv[1]; HK=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../..')
def comp(name,story):
    json.dump(story,open(f'{O}/{name}_s.json','w'),ensure_ascii=False); subprocess.run(['node','cli/render.mjs',os.path.abspath(f'{O}/{name}_s.json'),os.path.abspath(f'{O}/{name}_p.json')],cwd=HK,check=True,stdout=subprocess.DEVNULL); p=json.load(open(f'{O}/{name}_p.json')); p['audio']={"bpm":120,"sfx":[],"voice":[]}; return p
def save(name,p): json.dump(p,open(f'{O}/{name}.json','w'),ensure_ascii=False)
def still(l):
    l=copy.deepcopy(l)
    for k in ('in','out','tin','tout'): l.pop(k,None)
    return l
# 冬の大感謝祭：題のあと、言葉が拍ごとに変わる。間に空の画面を作らない（切り替えの帯を外し、地の色を毎回変える）
p=comp('h_sale',{"style":"pop","bpm":120,"song":None,"scenes":[{"recipe":"title","beats":4,"slots":{"kicker":"3日間だけ","title":"冬の\n大感謝祭","sub":"ぜんぶ、この冬いちばんの値段。","hero":"0","v":"0"}},{"recipe":"words","beats":4,"slots":{"items":["毛布も","靴下も","湯たんぽも","全部！"]}}]})
a,b=p['scenes']; a['dur']=1.6; q=[l for l in a['layers'] if l.get('shape')=='burst'][-1]
a['layers'].append({"id":"bt","type":"text","text":"全品\n特価","x":q['x'],"y":q['y'],"size":q['w']*0.27,"lh":1.02,"align":"center","font":"$head","weight":900,"color":"#ffffff","rot":-8,"stroke":{"color":"$fg","w":q['w']*0.03},"in":{"type":"stamp","dur":0.3,"delay":0.2},"loop":{"type":"beat","amt":1}})
b.pop('trans',None); fills=iter(("$a","$b","#ff9500","$a")); edge=next(l["stroke"] for l in b["layers"] if l["type"]=="text" and l.get("stroke"))
for l in b['layers']:
    if l.get('shape')=='rect': l['fill']=next(fills)
    if l['type']=='text': l['color']='#ffffff'; l['stroke']=edge; l.pop('tin',None); l['scale']=[{"t":0,"v":1.7,"e":"outExpo"},{"t":0.22,"v":1}]   # 1コマ目から言葉がある
save('h_sale',p)
p=comp('h_yado',{"style":"mincho","bpm":120,"song":None,"scenes":[{"recipe":"title","beats":4,"slots":{"kicker":"山あいの、\n小さな宿。","title":"湯けむりの宿","sub":"","hero":"0","v":"0"}},{"recipe":"number","beats":4,"slots":{"label":"一泊二食つき","value":18000,"unit":"円","note":"からご用意しています"}}]}); p['scenes'][0]['dur']=1.85; save('h_yado',p)
p=comp('h_launch',{"style":"studio","bpm":120,"song":None,"scenes":[{"recipe":"title3d","ground":3,"beats":4,"slots":{"kicker":"2027年 春 発売","title":"HIKARI","sub":"光で起こす、目覚まし時計。","mat":"gloss"}},{"recipe":"number","ground":0,"beats":4,"slots":{"label":"明るくなるまで","value":30,"unit":"分","note":"日の出と同じ速さで"}}]}); p['scenes'][0]['dur']=1.75; save('h_launch',p)
# 駅前のパン屋：題 → 食パン → 店の名前。どの場面も止まらない
full=comp('bread0',{"style":"riso","bpm":120,"song":None,"scenes":[{"recipe":"title","beats":8,"ground":0,"slots":{"kicker":"4月11日（日）オープン","title":"駅前に、\n*パン屋*ができます。","sub":"改札を出て、歩いて2分。","hero":"0","v":"0"}}]}); sc=full['scenes'][0]
for l in sc['layers']:
    l['y']-=10
    if l.get('shape')=='wave': l['repeat']['n']=2
    if l['type']=='text': l['x']+=34
D1,D2,D3=1.05,1.5,4.0
CR="M15 36 C0 32 -1 8 26 5 C40 3 60 3 74 5 C101 8 100 32 85 36 L85 86 Q85 95 76 95 L24 95 Q15 95 15 86 Z"; CB="M22 33 C7 30 6 13 28 11 C41 9 59 9 72 11 C94 13 93 30 78 33 L78 83 Q78 88 73 88 L27 88 Q22 88 22 83 Z"
def toast(x,y,s,rise=0,d=0.0,spin=0,hop=150,dur=4.2):
    # 拍ごとに跳ねる。rise があれば、最初に下から飛び出す
    ys=[{"t":0,"v":y+rise,"e":"outExpo"},{"t":0.42,"v":y-40,"e":"inOut"},{"t":0.5+d,"v":y,"e":"outQuad"}] if rise else [{"t":0,"v":y,"e":"hold"}]; t=(0.5 if rise else 0)+d; n=0; rs=[{"t":0,"v":-8,"e":"inOut"}]
    while t<dur: ys+=[{"t":round(t,3),"v":y,"e":"outQuad"},{"t":round(t+0.25,3),"v":y-hop,"e":"inQuad"}]; rs.append({"t":round(t,3),"v":spin*n if spin else (8 if n%2 else -8),"e":"inOut"}); t+=0.5; n+=1
    ys.append({"t":round(t,3),"v":y}); ys=sorted({k["t"]:k for k in ys}.values(),key=lambda k:k["t"])
    mk=lambda dd,f,dx=0,dy=0: {"type":"shape","shape":"path","d":dd,"vb":[100,100],"x":x+dx,"y":[{**k,"v":k["v"]+dy} for k in ys],"w":s,"h":s,"fill":f,"rot":rs}
    return [mk(CR,"$a",s*0.02,s*0.017),mk(CR,"$c" if rise else "#ff9d1f"),mk(CB,"#fff3d8"),{"type":"shape","shape":"rect","x":x,"y":[{**k,"v":k["v"]+s*0.02} for k in ys],"w":s*0.24,"h":s*0.2,"r":s*0.035,"rot":rs,"fill":"$c"}]
T=lambda s,x,y,z,c,d=0,**o: {"type":"text","text":s,"x":x,"y":y,"size":z,"font":"$head","color":c,"tin":{"type":"pop","by":"char","dur":0.3,"gap":0.035,"delay":d},**o}
b1=[still(l) for l in sc['layers']]
for l in b1:   # 粒が形になった後は、止めずに拍で弾ませる（始まりは粒と同じ形・同じ位置）
    if l.get('shape') in ('ellipse','burst'): l['scale']=[{"t":0,"v":1,"e":"hold"},{"t":0.32,"v":1,"e":"inQuad"},{"t":0.6,"v":1.16 if l['shape']=='ellipse' else 1.45,"e":"outQuad"},{"t":0.98,"v":1}]
    if l.get('shape')=='burst': l['rot']=[{"t":0,"v":0,"e":"hold"},{"t":0.32,"v":0,"e":"inOut"},{"t":1.4,"v":140}]
    if l.get('shape')=='wave': l['x']=[{"t":0,"v":l['x'],"e":"hold"},{"t":0.32,"v":l['x'],"e":"inQuad"},{"t":1.4,"v":l['x']-150}]
s1={"id":"b1","dur":D1,"bg":"$bg","cam":{"zoom":[{"t":0,"v":1,"e":"inOut"},{"t":D1+0.3,"v":1.03}]},"layers":b1}
s2={"id":"b2","dur":D2,"bg":"$b","trans":{"type":"print","dur":0.35,"lead":0.5,"dir":"l","ease":"inOut"},"layers":[{"type":"gen","gen":"dots","colors":["$b","#1b38a6"],"depth":0,"opacity":0.7},*toast(960,560,720,rise=700,hop=90),T("朝7時、",140,540,132,"#f5f0e4",0.05,ax=0,ay=0.5,align="left"),T("*焼きたて。*",1800,540,124,"#f5f0e4",0.3,ax=1,ay=0.5,align="right",em={"color":"$c"})]}
s3={"id":"b3","dur":D3,"bg":"$c","trans":{"type":"print","dur":0.35,"lead":0.5,"dir":"u","ease":"inOut"},"layers":[*toast(420,720,460,d=0.0,spin=90),*toast(960,720,460,d=0.12,spin=-90),*toast(1500,720,460,d=0.24,spin=90),T("駅前ベーカリー",960,250,190,"$b",0.05)]}
base={k:full[k] for k in ('hakudo','w','h','fps','palette','fonts','finish')}
save('bread',{**base,"name":"駅前ベーカリー","scenes":[s1,s2,s3],"audio":{"bpm":120,"sfx":[],"voice":[]}})
# 粒の元：1つ目の場面の部品を、背景を抜いて分ける。紙の地も1枚
tx=[l for l in sc['layers'] if l['type']=='text']
for n,w in dict(pc_circle=('ellipse',),pc_star=('wave','burst'),pc_text=(1,),pc_small=(0,2)).items():
    ls=[still(l) for l in sc['layers'] if l.get('shape') in w] if isinstance(w[0],str) else [still(tx[i]) for i in w]
    for l in ls: l.pop('loop',None)
    save(n,{**{**base,"finish":[]},"name":n,"scenes":[{"id":"s","dur":2,"bg":"#00000000","cam":{"zoom":1.04},"layers":ls}]})
save('paper',{**base,"name":"paper","scenes":[{"id":"s","dur":2,"bg":"$bg","layers":[]}]})
