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
a['layers'].append({"id":"bt","type":"text","text":"全品\n特価","x":q['x'],"y":q['y'],"size":q['w']*0.27,"lh":1.02,"align":"center","font":"$head","weight":900,"color":"#ffffff","tag":"hero","rot":-8,"stroke":{"color":"$fg","w":q['w']*0.03},"in":{"type":"stamp","dur":0.3,"delay":0.2},"loop":{"type":"beat","amt":1}})
b.pop('trans',None); fills=iter(("$a","$b")); edge=next(l["stroke"] for l in b["layers"] if l["type"]=="text" and l.get("stroke"))
for l in b['layers']:
    if l.get('shape')=='rect': l['fill']=next(fills)
    if l['type']=='text': l['color']='#ffffff'; l['stroke']=edge; l.pop('tin',None); l['scale']=[{"t":0,"v":1.7,"e":"outExpo"},{"t":0.22,"v":1}]   # 1コマ目から言葉がある
b['bg']='$a'; b['link']=[{"from":"hero","to":"bg","dur":0.55,"lead":0.75}]   # 赤い札が広がって、そのまま次の赤い地になる
save('h_sale',p)
p=comp('h_yado',{"style":"mincho","bpm":120,"song":None,"scenes":[{"recipe":"title","beats":4,"slots":{"kicker":"山あいの、\n小さな宿。","title":"湯けむりの宿","sub":"","hero":"0","v":"0"}},{"recipe":"number","beats":4,"slots":{"label":"一泊二食つき","value":18000,"unit":"円","note":"からご用意しています"}}]}); p['scenes'][0]['dur']=2.3
for l in p['scenes'][0]['layers']:
    if l['type']=='text': l.pop('tout',None); l.pop('out',None)
    if l.get('text')=='湯けむりの宿': l['x']-=70
    if l.get('text','').startswith('山あいの'): l['tin'].update(delay=0.1,dur=0.4,gap=0.03)   # 検査で「読めるのが0.5秒だけ」と出た字。早く出す
for l in p['scenes'][1]['layers']:   # 数字と「円」が端で切れない大きさに
    if l['type']=='text' and isinstance(l['x'],(int,float)): l['x']=960+(l['x']-960)*0.92; l['size']*=0.92
def soon(s):   # 数字は、すぐに決まって止まる
    for l in s['layers']:
        if l.get('count'): l['count'].update({'from':round(l['count']['to']*0.8),'dur':0.3,'delay':0})
        elif l['type']=='text' and l.get('tin'): l['tin']={**l['tin'],'delay':min(0.15,l['tin'].get('delay',0)),'dur':0.25}
        if l.get('in'): l['in']={**l['in'],'delay':min(0.2,l['in'].get('delay',0))}
soon(p['scenes'][1])
# 赤い日は残り、紺の画面のまん中で、値段の後ろの丸になる
a,b=p['scenes']; sun=next(l for l in a['layers'] if l.get('shape')=='ellipse'); sun['tag']='hi'; b['trans'].update(dur=0.8,lead=0.5); at=next(i for i,l in enumerate(b['layers']) if l['type']=='text')
b['layers'].insert(at,{"id":"hi2","tag":"hi","type":"shape","shape":"ellipse","x":960,"y":545,"w":800,"h":800,"haze":0,"fill":sun['fill']}); b['link']=[{"from":"hi","to":"hi","dur":0.75,"lead":0.5}]
for l in b['layers']:
    if l['type']=='text' and l.get('count'): l['color']='#fff3e6'; l['shadow']={"color":"#5a120c/0.5","blur":26}
save('h_yado',p)
p=comp('h_launch',{"style":"studio","bpm":120,"song":None,"scenes":[{"recipe":"title3d","ground":3,"beats":4,"slots":{"kicker":"","title":"HIKARI","sub":"光で起こす、目覚まし。","mat":"gloss"}},{"recipe":"number","ground":1,"beats":4,"slots":{"label":"明るくなるまで","value":30,"unit":"分","note":"日の出と同じ速さで"},"link":[{"from":"solid","to":"mei","at":{"x":960,"y":146,"scale":0.34},"dur":0.6,"lead":0.45}]}]}); p['scenes'][0]['dur']=1.35; soon(p['scenes'][1])
for l in p['scenes'][0]['layers']:   # 検査で「読めるのが0.2秒だけ」と出た字。短くして、1コマ目から出し始める
    if l.get('text')=='光で起こす、目覚まし。': l['tin']={"type":"rise","by":"line","dur":0.25}
for l in p['scenes'][1]['layers']:   # 商品の名前が上に残るので、文字を下げる
    if l['type']=='text': l['y']+=90 if l['text']!='日の出と同じ速さで' else 62
    if l.get('text')=='明るくなるまで': l['tin']['delay']=0.28
save('h_launch',p)
# 駅前のパン屋：題 → 朝7時 → 店の名前。湯気の立つ食パンの同じ1枚が、3つの場面を通して残る。
# 残る所は、場面に link と書くだけ。時刻や位置のキーは打たない（最後の場面では、同じ1枚が3枚に分かれる）
CR="M15 36 C0 32 -1 8 26 5 C40 3 60 3 74 5 C101 8 100 32 85 36 L85 86 Q85 95 76 95 L24 95 Q15 95 15 86 Z"; CB="M22 33 C7 30 6 13 28 11 C41 9 59 9 72 11 C94 13 93 30 78 33 L78 83 Q78 88 73 88 L27 88 Q22 88 22 83 Z"
TX,TY,S=1452,632,670; D1,D2,D3=1.05,1.5,4.0
def toast(x,y,s,rot):   # 版が少しずれて重なる印刷のように、赤い版をずらして敷く
    P=lambda i,d,f,dx=0,dy=0: {"id":i,"tag":"pan","type":"shape","shape":"path","d":d,"vb":[100,100],"x":x+dx,"y":y+dy,"w":s,"h":s,"rot":rot,"fill":f}
    B=lambda i,dx,dy,**q: {"id":i,"tag":"pan","type":"shape","shape":"rect","x":x+dx*s,"y":y+dy*s,"w":s*0.25,"h":s*0.21,"r":s*0.036,"rot":rot,**q}
    return [P("pan1",CR,"$a",s*0.03,s*0.024),P("pan2",CR,"#ff9d1f"),P("pan3",CB,"#fff3d8"),B("pan4",0.006,0.052,fill="#e88a12"),B("pan5",0,0.024,fill="#ffc414"),B("pan6",-0.022,-0.012,fill="#fff0a6",w=s*0.15,h=s*0.05,r=s*0.025)]
ST="M50 100 C22 84 78 66 50 48 C24 32 76 16 50 0"
def steam(x,y,h,d,**o): return {"type":"shape","shape":"path","d":ST,"vb":[100,100],"x":x,"y":y,"w":h*0.62,"h":h,"fill":None,"stroke":{"color":"$b","w":27},**o}
SM=[(TX-128,232,150,0.0),(TX,206,176,0.1),(TX+128,232,150,0.2)]
T=lambda s,x,y,z,c,d=0,**o: {"type":"text","text":s,"x":x,"y":y,"size":z,"font":"$head","color":c,"tin":{"type":"pop","by":"char","dur":0.3,"gap":0.035,"delay":d},**o}
def rise(l,d):   # 湯気は、粒が形になった後から、ゆれながら上がって消えていく
    y=l['y']; return {**l,"y":[{"t":0,"v":y,"e":"hold"},{"t":0.32,"v":y,"e":"inQuad"},{"t":1.3,"v":y-70}],"sx":[{"t":0,"v":1,"e":"hold"},{"t":0.32,"v":1,"e":"inOut"},{"t":0.62,"v":0.62,"e":"inOut"},{"t":0.95,"v":1.1}]}
hop=lambda ph: {"type":"hop","amt":0.6,"speed":2.35,"phase":ph}
full=comp('bread0',{"style":"riso","bpm":120,"song":None,"scenes":[
 {"recipe":"title","deep":False,"dur":D1,"ground":0,"slots":{"kicker":"4月11日（日）オープン","title":"駅前に、\n*パン屋*ができます。","sub":"改札を出て、歩いて2分。","hero":"none","v":"0"},"tune":{"add":toast(TX,TY,S,-6)}},
 {"dur":D2,"bg":"$b","trans":{"type":"print","dur":0.35,"lead":0.5,"dir":"l"},"layers":[T("朝7時、",120,540,126,"#f5f0e4",0.12,ax=0,ay=0.5,align="left"),T("焼きたて。",1836,540,108,"$c",0.35,ax=1,ay=0.5,align="right")],"link":[{"from":"pan","at":{"x":960,"y":560,"scale":1.07,"rot":8},"loop":{"type":"beat"},"dur":0.75}]},
 {"dur":D3,"bg":"$c","trans":{"type":"print","dur":0.35,"lead":0.5,"dir":"u"},"layers":[T("駅前ベーカリー",960,250,190,"$b",0.05)],"link":[{"from":"pan","at":{"x":960,"y":740,"scale":0.64,"rot":0},"loop":hop(0)},{"from":"pan","to":"pan_l","at":{"x":430,"y":740,"scale":0.64,"rot":-6},"loop":hop(0.1)},{"from":"pan","to":"pan_r","at":{"x":1490,"y":740,"scale":0.64,"rot":6},"loop":hop(0.2)}]}]})
sc,s2,s3=full['scenes']; pan=[l for l in sc['layers'] if l.get('tag')=='pan']
for l in sc['layers']:
    if l.get('tag')!='pan': l['y']-=10; l['x']+=44
sc['layers']=[*[rise(steam(*q),q[3]) for q in SM],*[still(l) for l in sc['layers']]]
s2['layers']=[{"type":"gen","gen":"dots","colors":["$b","#1b38a6"],"depth":0,"opacity":0.7},*[l for l in s2['layers'] if l['type']!='gen']]; s3['layers']=[l for l in s3['layers'] if l['type']!='gen']
sc['cam']={}
# 青い画面と黄色い画面は、奥行きのカメラで回り込む。パンは手前、字は少し奥、網点は奥の壁
K3=lambda *k: [{"t":t,"v":v,"e":e} for t,v,e in k]
s2['layers'][0].pop('depth'); s2['layers'][0].update(z=900,w=1920*2.6,h=1080*2.6,scale0=1/2.6)
s2['cam']={"zoom":1,"dof":0.35,"yaw":K3((0,16,"outCubic"),(0.9,3,"linear"),(1.6,-2,"linear")),"pitch":K3((0,5,"outCubic"),(0.9,0,"linear"))}
s3['cam']={"zoom":1,"yaw":K3((0,-18,"outCubic"),(1.0,-4,"linear"),(3.0,4,"linear")),"pitch":K3((0,6,"outCubic"),(1.0,1,"linear"))}
for x,za,zt in ((s2,-190,140),(s3,-150,170)):
    ids={l['id'] for l in x['layers'] if l.get('tag','').startswith('pan')}
    for l in x['layers']:
        if l['type']=='text': l['z']=zt
        elif l.get('id') in ids and l.get('parent') not in ids: l['z']=za+(70 if l.get('tag') in ('pan_l','pan_r') else 0)
base={k:full[k] for k in ('hakudo','w','h','fps','palette','fonts','finish')}
save('bread',{**base,"name":"駅前ベーカリー","scenes":full['scenes'],"overlays":[],"audio":{"bpm":120,"sfx":[],"voice":[]}})
# 粒の元：1つ目の場面の部品を、背景を抜いて分ける。紙の地も1枚
tx=[l for l in sc['layers'] if l['type']=='text']
for n,ls in dict(pc_bread=[still(l) for l in pan],pc_steam=[steam(*q) for q in SM],pc_text=[still(tx[1])],pc_small=[still(tx[0]),still(tx[2])]).items():
    for l in ls: l.pop('loop',None)
    save(n,{**{**base,"finish":[]},"name":n,"overlays":[],"scenes":[{"id":"s","dur":2,"bg":"#00000000","layers":ls}]})
# 3つの例も、頼んだ言葉の粒から組み上がる。出そろった所の絵から、地を抜いた物を粒の行き先にする
for h in ('h_sale','h_yado','h_launch'):
    p=json.load(open(f'{O}/{h}.json')); s=p['scenes'][0]; s['bg']='#00000000'; s['fx']=[]; s['layers']=[l for l in s['layers'] if l['type'] not in ('gen','adjust','particles') and not (l['type']=='shape' and isinstance(l.get('w'),(int,float)) and l['w']>1800)]; save('pc_'+h[2:],{**p,'finish':[],'scenes':[s]})
save('paper',{**base,"name":"paper","scenes":[{"id":"s","dur":2,"bg":"$bg","layers":[]}]})
