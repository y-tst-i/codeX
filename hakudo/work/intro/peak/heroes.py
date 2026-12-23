# 見せ場の下書き用：画面いっぱいで見せる主役の動画4本の元を作る。使い方: python3 heroes.py 出力先
import json, sys, subprocess, os
O=sys.argv[1]; HK=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..')
def comp(name,story):
    json.dump(story,open(f'{O}/{name}_s.json','w'),ensure_ascii=False); subprocess.run(['node','cli/render.mjs',os.path.abspath(f'{O}/{name}_s.json'),os.path.abspath(f'{O}/{name}_p.json')],cwd=HK,check=True,stdout=subprocess.DEVNULL); p=json.load(open(f'{O}/{name}_p.json')); p['audio']={"bpm":120,"sfx":[],"voice":[]}; return p
def save(name,p): json.dump(p,open(f'{O}/{name}.json','w'),ensure_ascii=False)
p=comp('h_sale',{"style":"pop","bpm":120,"song":None,"scenes":[{"recipe":"title","beats":4,"slots":{"kicker":"3日間だけ","title":"冬の\n大感謝祭","sub":"ぜんぶ、この冬いちばんの値段。","hero":"0","v":"0"}},{"recipe":"words","beats":4,"slots":{"items":["毛布も","靴下も","湯たんぽも","全部！"]}}]})
p['scenes'][0]['dur']=1.4
b=[l for l in p['scenes'][0]['layers'] if l.get('shape')=='burst']
if b: b=b[-1]; p['scenes'][0]['layers'].append({"id":"bt","type":"text","text":"全品\n特価","x":b['x'],"y":b['y'],"size":b['w']*0.27,"lh":1.02,"align":"center","font":"$head","weight":900,"color":"#ffffff","rot":-8,"stroke":{"color":"$fg","w":b['w']*0.03},"in":{"type":"stamp","dur":0.3,"delay":0.25},"loop":{"type":"beat","amt":1}})
save('h_sale',p)
y=comp('h_yado',{"style":"mincho","bpm":120,"song":None,"scenes":[{"recipe":"title","beats":4,"slots":{"kicker":"山あいの、\n小さな宿。","title":"湯けむりの宿","sub":"","hero":"0","v":"0"}},{"recipe":"number","beats":4,"slots":{"label":"一泊二食つき","value":18000,"unit":"円","note":"からご用意しています"}}]}); y['scenes'][0]['dur']=1.3; save('h_yado',y)
l=comp('h_launch',{"style":"studio","bpm":120,"song":None,"scenes":[{"recipe":"title3d","ground":3,"beats":4,"slots":{"kicker":"2027年 春 発売","title":"HIKARI","sub":"光で起こす、目覚まし時計。","mat":"gloss"}},{"recipe":"number","ground":0,"beats":4,"slots":{"label":"明るくなるまで","value":30,"unit":"分","note":"日の出と同じ速さで"}}]}); l['scenes'][0]['dur']=1.35; save('h_launch',l)
# パン屋：拍ごとに食パンが跳ね、地の色が変わる。止まる瞬間を作らない
base=json.load(open(f'{O}/bread_base.json')); base={k:base[k] for k in ('hakudo','w','h','fps','palette','fonts','finish')}
CR="M15 36 C0 32 -1 8 26 5 C40 3 60 3 74 5 C101 8 100 32 85 36 L85 86 Q85 95 76 95 L24 95 Q15 95 15 86 Z"; CB="M22 33 C7 30 6 13 28 11 C41 9 59 9 72 11 C94 13 93 30 78 33 L78 83 Q78 88 73 88 L27 88 Q22 88 22 83 Z"
def toast(x,y,s,d=0.0,spin=0,hop=170):
    ys=[]; rs=[]; q=d
    while q<1.2: ys+=[{"t":round(q,3),"v":y,"e":"outQuad"},{"t":round(q+0.25,3),"v":y-hop,"e":"inQuad"}]; q+=0.5
    ys.append({"t":round(q,3),"v":y}); rot=[{"t":0,"v":-9 if spin==0 else 0,"e":"inOut"},{"t":0.5,"v":9 if spin==0 else spin,"e":"inOut"},{"t":1.0,"v":-9 if spin==0 else spin*2}]
    mk=lambda dd,f,dx=0,dy=0: {"type":"shape","shape":"path","d":dd,"vb":[100,100],"x":x+dx,"y":[{**k,"v":k["v"]+dy} for k in ys],"w":s,"h":s,"fill":f,"rot":rot}
    return [mk(CR,"$a",14,12),mk(CR,"$c"),mk(CB,"#fff3d8"),{"type":"shape","shape":"rect","x":x,"y":[{**k,"v":k["v"]+s*0.02} for k in ys],"w":s*0.24,"h":s*0.2,"r":s*0.035,"rot":rot,"fill":"$c"}]
def rays(a,b): return {"type":"gen","gen":"rays","colors":[a,b],"depth":0}
def sc(i,bg,layers): return {"id":f"h{i}","dur":1.0,"bg":bg,"layers":layers,**({"trans":{"type":"print","dur":0.25,"lead":0.5,"dir":"lurd"[i%4],"ease":"inOut"}} if i else {})}
T=lambda s,x,y,z,c,**o: {"type":"text","text":s,"x":x,"y":y,"size":z,"font":"$head","color":c,"tin":{"type":"pop","by":"char","dur":0.3,"gap":0.04},**o}
save('h_bread',{**base,"name":"パン屋","scenes":[
 sc(0,"$b",[{"type":"gen","gen":"dots","colors":["$b","#1b38a6"],"depth":0,"opacity":0.7},*toast(960,600,720)]),
 sc(1,"$c",[*toast(480,640,470,0.0,180),*toast(960,640,470,0.12,-180),*toast(1440,640,470,0.24,180),T("駅前ベーカリー",960,170,170,"$b")]),
 sc(2,"$a",[*toast(1400,600,700),T("朝7時、\n焼きたて。",560,540,190,"#f5f0e4")]),
 sc(3,"#f5f0e4",[*toast(330,300,330,0,180,90),*toast(1590,300,330,0.12,-180,90),*toast(330,840,330,0.12,-180,90),*toast(1590,840,330,0,180,90),T("*OPEN*",960,540,330,"$b",em={"color":"$a"},loop={"type":"beat","amt":1})])],"audio":{"bpm":120,"sfx":[],"voice":[]}})
