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
p=comp('h_sale',{"style":"pop","bpm":120,"song":None,"scenes":[{"recipe":"title","beats":4,"slots":{"kicker":"3日間だけ","title":"冬の\n大感謝祭","sub":"ぜんぶ、この冬いちばんの値段。","hero":"0","v":"0"}},{"recipe":"words","beats":4,"slots":{"items":["毛布も、\n靴下も。","ぜんぶ、\n特価！"]}}]})
a,b=p['scenes']; a['dur']=1.8
for l in a['layers']:
    if l['type']=='text': l['x']+=78
q=[l for l in a['layers'] if l.get('shape')=='burst'][-1]
a['layers'].append({"id":"bt","type":"text","text":"全品\n特価","x":q['x'],"y":q['y'],"size":q['w']*0.27,"lh":1.02,"align":"center","font":"$head","weight":900,"color":"#ffffff","rot":-8,"stroke":{"color":"$fg","w":q['w']*0.03},"in":{"type":"stamp","dur":0.3,"delay":0.2},"loop":{"type":"beat","amt":1}})
b.pop('trans',None); fills=iter(("$a","$b")); edge=next(l["stroke"] for l in b["layers"] if l["type"]=="text" and l.get("stroke"))
for l in b['layers']:
    if l.get('shape')=='rect': l['fill']=next(fills)
    if l['type']=='text': l['color']='#ffffff'; l['stroke']=edge; l.pop('tin',None); l['scale']=[{"t":0,"v":1.7,"e":"outExpo"},{"t":0.22,"v":1}]   # 1コマ目から言葉がある
save('h_sale',p)
p=comp('h_yado',{"style":"mincho","bpm":120,"song":None,"scenes":[{"recipe":"title","beats":4,"slots":{"kicker":"山あいの、\n小さな宿。","title":"湯けむりの宿","sub":"","hero":"0","v":"0"}},{"recipe":"number","beats":4,"slots":{"label":"一泊二食つき","value":18000,"unit":"円","note":"からご用意しています"}}]}); p['scenes'][0]['dur']=2.3
for l in p['scenes'][0]['layers']:
    if l['type']=='text': l.pop('tout',None); l.pop('out',None)
    if l.get('text')=='湯けむりの宿': l['x']-=70
for l in p['scenes'][1]['layers']:   # 数字と「円」が端で切れない大きさに
    if l['type']=='text' and isinstance(l['x'],(int,float)): l['x']=960+(l['x']-960)*0.92; l['size']*=0.92
def soon(s):   # 数字は、すぐに決まって止まる
    for l in s['layers']:
        if l.get('count'): l['count'].update({'from':round(l['count']['to']*0.8),'dur':0.3,'delay':0})
        elif l['type']=='text' and l.get('tin'): l['tin']={**l['tin'],'delay':min(0.15,l['tin'].get('delay',0)),'dur':0.25}
        if l.get('in'): l['in']={**l['in'],'delay':min(0.2,l['in'].get('delay',0))}
soon(p['scenes'][1]); save('h_yado',p)
p=comp('h_launch',{"style":"studio","bpm":120,"song":None,"scenes":[{"recipe":"title3d","ground":3,"beats":4,"slots":{"kicker":"2027年 春 発売","title":"HIKARI","sub":"光で起こす、目覚まし時計。","mat":"gloss"}},{"recipe":"number","ground":0,"beats":4,"slots":{"label":"明るくなるまで","value":30,"unit":"分","note":"日の出と同じ速さで"}}]}); p['scenes'][0]['dur']=1.35; soon(p['scenes'][1]); save('h_launch',p)
# 駅前のパン屋：題 → 朝7時 → 店の名前。湯気の立つ食パンの同じ1枚が、3つの場面を通して残る
full=comp('bread0',{"style":"riso","bpm":120,"song":None,"scenes":[{"recipe":"title","beats":8,"ground":0,"slots":{"kicker":"4月11日（日）オープン","title":"駅前に、\n*パン屋*ができます。","sub":"改札を出て、歩いて2分。","hero":"none","v":"0"}}]}); sc=full['scenes'][0]
for l in sc['layers']:
    l['y']-=10; l['x']+=44
D1,D2,D3=1.05,1.5,4.0
CR="M15 36 C0 32 -1 8 26 5 C40 3 60 3 74 5 C101 8 100 32 85 36 L85 86 Q85 95 76 95 L24 95 Q15 95 15 86 Z"; CB="M22 33 C7 30 6 13 28 11 C41 9 59 9 72 11 C94 13 93 30 78 33 L78 83 Q78 88 73 88 L27 88 Q22 88 22 83 Z"
CRUST="#ff9d1f"
def toast(ks,S=720,plate=0.03,**o):
    # ks: (時刻, x, y, 大きさの倍率, 向き, 次への動き方)。版が少しずれて重なる印刷のように、赤い版をずらして敷く
    tr=lambda f: [{"t":round(t,3),"v":round(f(x,y,z,r),3),"e":e} for t,x,y,z,r,e in ks]
    def part(dx,dy,**q): return {"type":"shape","x":tr(lambda x,y,z,r:x+dx*S*z),"y":tr(lambda x,y,z,r:y+dy*S*z),"scale":tr(lambda x,y,z,r:z),"rot":tr(lambda x,y,z,r:r),**q,**o}
    P=lambda d,f,dx=0,dy=0,**q: part(dx,dy,shape="path",d=d,vb=[100,100],w=S,h=S,fill=f,**q)
    return [P(CR,"$a",plate,plate*0.8),P(CR,CRUST),P(CB,"#fff3d8"),part(0,0.03,shape="rect",w=S*0.25,h=S*0.21,r=S*0.036,fill="$c"),part(plate*0.35,0.03+plate*0.3,shape="rect",w=S*0.25,h=S*0.21,r=S*0.036,fill=None,stroke={"color":"$a","w":S*0.009})]
def hop(t0,t1,x,y,z,h,r,spin=0,d=0.0):
    # 拍ごとに跳ねる
    o=[]; t=t0+d; n=0
    while t<t1: o+=[(t,x,y,z,spin*n if spin else (r if n%2 else -r),"outQuad"),(t+0.25,x,y-h,z,spin*(n+0.5) if spin else 0,"inQuad")]; t+=0.5; n+=1
    return o+[(t,x,y,z,spin*n if spin else (r if n%2 else -r),"linear")]
TX,TY,TZ=1452,632,0.93; END=D1+D2+D3
# 題の間は右に置き、拍で一度弾む → 青い画面の真ん中へ → 店名の画面では小さくなって3枚の真ん中になる
KEY=[(0,TX,TY,TZ,-6,"hold"),(0.32,TX,TY,TZ,-6,"outQuad"),(0.46,TX,TY-46,TZ*1.06,3,"inQuad"),(0.6,TX,TY,TZ,-6,"hold"),(0.84,TX,TY,TZ,-6,(0.5,0,0.2,1)),(1.3,960,560,1.0,8,"linear")]+hop(1.6,2.35,960,560,1.0,90,8)[:-1]+[(2.42,960,560,1.0,0,(0.5,0,0.2,1)),(2.85,960,720,0.64,0,"linear")]+hop(3.1,END+0.3,960,730,0.64,80,8)
KEY=sorted({round(k[0],3):k for k in KEY}.values(),key=lambda k:k[0])
def side(x,d,spin):   # 同じ1枚の後ろから、左右へ分かれて出る。t は店名の画面の頭から
    return [(0,960,720,0.64,0,"hold"),(0.12,960,720,0.64,0,(0.2,0.8,0.2,1)),(0.5,x,720,0.64,0,"linear")]+hop(0.55,D3+0.3,x,730,0.64,80,8*spin/90,d=d)
ST="M50 100 C22 84 78 66 50 48 C24 32 76 16 50 0"
def steam(x,y,h,d,**o): return {"type":"shape","shape":"path","d":ST,"vb":[100,100],"x":x,"y":y,"w":h*0.62,"h":h,"fill":None,"stroke":{"color":"$b","w":27},**o}
SM=[(TX-128,232,150,0.0),(TX,206,176,0.1),(TX+128,232,150,0.2)]
T=lambda s,x,y,z,c,d=0,**o: {"type":"text","text":s,"x":x,"y":y,"size":z,"font":"$head","color":c,"tin":{"type":"pop","by":"char","dur":0.3,"gap":0.035,"delay":d},**o}
def rise(l,d):   # 湯気は、粒が形になった後から、ゆれながら上がって消えていく
    y=l['y']; return {**l,"y":[{"t":0,"v":y,"e":"hold"},{"t":0.32,"v":y,"e":"inQuad"},{"t":1.3,"v":y-70}],"sx":[{"t":0,"v":1,"e":"hold"},{"t":0.32,"v":1,"e":"inOut"},{"t":0.62,"v":0.62,"e":"inOut"},{"t":0.95,"v":1.1}]}
s1={"id":"b1","dur":D1,"bg":"$bg","layers":[*[rise(steam(*q),q[3]) for q in SM],*[still(l) for l in sc['layers']]]}
s2={"id":"b2","dur":D2,"bg":"$b","trans":{"type":"print","dur":0.35,"lead":0.5,"dir":"l","ease":"inOut"},"layers":[{"type":"gen","gen":"dots","colors":["$b","#1b38a6"],"depth":0,"opacity":0.7},T("朝7時、",140,540,132,"#f5f0e4",0.12,ax=0,ay=0.5,align="left"),T("*焼きたて。*",1800,540,124,"#f5f0e4",0.35,ax=1,ay=0.5,align="right",em={"color":"$c"})]}
s3={"id":"b3","dur":D3,"bg":"$c","trans":{"type":"print","dur":0.35,"lead":0.5,"dir":"u","ease":"inOut"},"layers":[*toast(side(420,0.0,90),start=0),*toast(side(1500,0.24,90),start=0),T("駅前ベーカリー",960,250,190,"$b",0.05)]}
base={k:full[k] for k in ('hakudo','w','h','fps','palette','fonts','finish')}
save('bread',{**base,"name":"駅前ベーカリー","scenes":[s1,s2,s3],"overlays":[{"id":f"pan{i}",**l} for i,l in enumerate(toast(KEY))],"audio":{"bpm":120,"sfx":[],"voice":[]}})
# 粒の元：1つ目の場面の部品を、背景を抜いて分ける。紙の地も1枚
tx=[l for l in sc['layers'] if l['type']=='text']
for n,ls in dict(pc_bread=toast([(0,TX,TY,TZ,-6,"hold")]),pc_steam=[steam(*q) for q in SM],pc_text=[still(tx[1])],pc_small=[still(tx[0]),still(tx[2])]).items():
    for l in ls: l.pop('loop',None)
    save(n,{**{**base,"finish":[]},"name":n,"overlays":[],"scenes":[{"id":"s","dur":2,"bg":"#00000000","layers":ls}]})
# 3つの例も、頼んだ言葉の粒から組み上がる。出そろった所の絵から、地を抜いた物を粒の行き先にする
for h in ('h_sale','h_yado','h_launch'):
    p=json.load(open(f'{O}/{h}.json')); s=p['scenes'][0]; s['bg']='#00000000'; s['fx']=[]; s['layers']=[l for l in s['layers'] if l['type'] not in ('gen','adjust','particles') and not (l['type']=='shape' and isinstance(l.get('w'),(int,float)) and l['w']>1800)]; save('pc_'+h[2:],{**p,'finish':[],'scenes':[s]})
save('paper',{**base,"name":"paper","scenes":[{"id":"s","dur":2,"bg":"$bg","layers":[]}]})
