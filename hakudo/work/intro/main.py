# 本編。使い方: python3 main.py 素材と出力のフォルダ [dark|light]
import json, sys, math, random, glob, os
O=sys.argv[1]; MODE=sys.argv[2] if len(sys.argv)>2 else 'dark'; DARK=MODE=='dark'
BG='#0c0a0a' if DARK else '#ebe6dc'
PAL=dict(bg=BG,fg='#ffffff' if DARK else '#16120f',a='#f0432c',b='#2548c4',c='#ffce2b',d='#8a857c'); FT=dict(head='Zen Kaku Gothic New',body='Zen Kaku Gothic New',num='Manrope',headWeight=900,bodyWeight=700)
SEND,FILM,REV,L,END,NAME,TOTAL=2.5,4.0,12.5,(15.0,17.5,20.0),22.5,23.5,26.2
A={}
def asset(k,f): A[k]=f; return k
k=lambda *a:[{"t":round(t,3),"v":v,"e":e} for t,v,e in ((*q,"linear")[:3] for q in a)]
# ---------- 入力欄（最初から最後まで同じ形） ----------
BW,BH,BX=1080,132,960; TX0=BX-BW/2+70; SZ=50
YK=k((0,540,'hold'),(SEND,540,'inOutQuint'),(SEND+0.8,960,'hold'),(END,960,'inOutQuint'),(END+0.8,640,'hold'))
def tr(y): return [{**q,"v":q["v"]+y} for q in YK]
asks=[("駅前のパン屋の開店を、動画にして",0.5,0.098,SEND),("冬の感謝祭を、にぎやかに告知して",L[0]-1.25,0.036,L[1]-1.32),("山あいの宿を、しずかに紹介して",L[1]-1.25,0.036,L[2]-1.32),("新しい目覚まし時計を、発表したい",L[2]-1.25,0.036,END+0.1),("一言で、動画になる。",END+0.45,0.052,TOTAL)]
sends=[SEND,L[0]-0.55,L[1]-0.55,L[2]-0.55]
bar=[{"id":"bar","type":"shape","shape":"rect","x":BX,"y":tr(0),"w":BW,"h":BH,"r":BH/2,"fill":"#ffffff","fx":[{"type":"shadow","blur":60,"y":22,"color":"#000000","amt":0.5 if DARK else 0.32}]}]
cx=[(0,TX0,'hold')]
for i,(s,t0,g,t1) in enumerate(asks):
    bar.append({"id":f"ask{i}","type":"text","text":s,"x":TX0,"y":tr(0) if i in (0,4) else 960,"ax":0,"ay":0.5,"align":"left","size":SZ,"font":"$head","weight":900,"color":"#141211","tsume":0,"start":t0,"end":t1,"tin":{"type":"type","by":"char","dur":0.01,"gap":g}})
    if i in (0,4): bar[-1]["y"]=[{**q,"t":round(q["t"]-t0,3)} for q in tr(0) if q["t"]>=t0-3] if i==4 else 540
    cx+=[(t0+g*n,TX0+SZ*(n+1)+4,'hold') for n in range(len(s))]+[(t1,TX0,'hold')]
blink=[]; t=0
while t<TOTAL: blink+=[(t,1,'hold'),(t+0.5,0 if not any(a[1]-0.1<t+0.5<a[1]+a[2]*len(a[0])+0.2 for a in asks) else 1,'hold')]; t+=1.0
bar.append({"id":"caret","type":"shape","shape":"rect","x":k(*cx),"y":tr(0),"ax":0,"w":4,"h":56,"r":2,"fill":"$a","opacity":k(*blink)})
press=[(0,1,'hold')]
for s in sends: press+=[(s-0.12,1,'outCubic'),(s,0.82,'outBack'),(s+0.3,1,'hold')]
bar+= [{"id":"btn","type":"shape","shape":"ellipse","x":BX+BW/2-BH/2,"y":tr(0),"w":96,"h":96,"fill":"$a","scale":k(*press)},{"id":"arw","type":"shape","shape":"path","d":"M12 20V5M5.5 11 12 4.5 18.5 11","vb":[24,24],"x":BX+BW/2-BH/2,"y":tr(0),"w":46,"h":46,"fill":None,"stroke":{"color":"#ffffff","w":7},"scale":k(*press)}]
for i,s in enumerate(sends): bar.append({"id":f"rip{i}","type":"shape","shape":"ellipse","x":BX+BW/2-BH/2,"y":540 if i==0 else 960,"w":96,"h":96,"fill":None,"stroke":{"color":"$a","w":5},"start":s,"end":s+0.5,"scale":k((0,1,'outCubic'),(0.5,2.1)) if False else [{"t":0,"v":1,"e":"outCubic"},{"t":0.5,"v":2.1}],"opacity":[{"t":0,"v":0.9,"e":"linear"},{"t":0.5,"v":0}]})
# ---------- 主役の札（言葉に合う1枚だけが手前へ来る） ----------
hero=[]
for i,(n,w,h,fx,fy,fr,out) in enumerate((("sale",444,790,1500,300,0.05,L[1]-0.42),("yado",444,790,400,330,0.65,L[2]-0.42),("launch",1296,729,1480,640,0.0,END-0.02))):
    s=L[i]-0.5; o=out-s; asset(n,f"img/{n}.mp4"); m=0.17 if h>w else 0.2
    hero.append({"id":f"hero{i}","type":"image","src":n,"from":fr,"loopVideo":False,"x":[{"t":0,"v":fx,"e":"outExpo"},{"t":0.62,"v":960,"e":"hold"},{"t":o,"v":960,"e":"in"},{"t":o+0.36,"v":1920-fx}],"y":[{"t":0,"v":fy,"e":"outExpo"},{"t":0.62,"v":446,"e":"hold"},{"t":o,"v":446,"e":"in"},{"t":o+0.36,"v":fy+60}],"w":w,"h":h,"r":20,"scale":[{"t":0,"v":m,"e":"outExpo"},{"t":0.62,"v":1,"e":"linear"},{"t":o,"v":1.025,"e":"in"},{"t":o+0.36,"v":m}],"ry":[{"t":0,"v":-38 if fx>960 else 38,"e":"outExpo"},{"t":0.7,"v":0,"e":"hold"},{"t":o,"v":0,"e":"in"},{"t":o+0.36,"v":30 if fx>960 else -30}],"rot":[{"t":0,"v":8 if fx>960 else -8,"e":"outExpo"},{"t":0.7,"v":0}],"opacity":[{"t":0,"v":0,"e":"linear"},{"t":0.05,"v":1,"e":"hold"},{"t":o+0.2,"v":1,"e":"linear"},{"t":o+0.36,"v":0}],"start":s,"end":out+0.36,"fx":[{"type":"shadow","blur":90,"y":36,"color":"#000000","amt":0.7 if DARK else 0.4}]})
# ---------- 1 頼む：言葉が粒になって組み上がる ----------
FW,FH=1920*1.04,1080*1.04; asset("bread","img/bread.mp4"); asset("line","img/pc_line.png")
film=lambda **o:{"type":"image","src":"bread","loopVideo":False,"x":960,"y":540,"w":FW,"h":FH,**o}
sw=[]
D=1.75; H=SEND-1.2
for n,sd,m in (("pc_circle",3,6000),("pc_circle",13,5200),("pc_star",5,5200),("pc_text",7,6000),("pc_small",9,4200)):
    asset(n,f"img/{n}.png"); sw.append({"id":f"sw{sd}","type":"swarm","to":[{"src":"line","ink":True,"color":"#141211"},{"src":n}],"x":960,"y":540,"w":1920,"h":1080,"n":m,"colors":["#141211"],"at":0,"dur":D,"hold":round(SEND-D,3),"seed":sd,"sweep":False,"start":0,"end":FILM+0.45,"opacity":k((0,0,'hold'),(SEND-0.01,1,'hold'),(FILM+0.15,1,'inOut'),(FILM+0.42,0))})
asset("paper","img/paper.png")
s1={"id":"s1","name":"頼む","dur":FILM+0.5,"bg":"#f5f0e4","layers":[{"type":"image","src":"paper","x":960,"y":540,"w":1920,"h":1080},film(id="f1",start=FILM,**{"from":0},opacity=[{"t":0,"v":0,"e":"inOut"},{"t":0.4,"v":1}])]}
s2={"id":"s2","name":"パン屋の動画","dur":REV-FILM-0.5,"bg":"#f5f0e4","trans":None,"layers":[film(id="f2",**{"from":0.5})]}
# ---------- 3 見せ場：引くと、無数の札の1枚だった ----------
R=random.Random(11); names=sorted(os.path.basename(f)[:-4] for f in glob.glob(O+'/img/w_*.png')); vert={'sale','yado','howto','night','comic','kosaku','recruit'}; sq={'single'}
R.shuffle(names); [asset(n,f"img/{n}.png") for n in names]; pick=iter(names*4)
def size(n):
    b=n[2:].rstrip('0123456789'); return (608,1080) if b in vert else (1080,1080) if b in sq else (1920,1080)
G=170; cards=[]
for r in range(-6,7):
    vx=(95 if r%2 else -95); y=540+r*(1080+G); lo,hi=-11500,13500
    slots=[]
    if r==0:
        x=960+FW/2+G
        while x<hi: n=next(pick); w,h=size(n); slots.append((n,x+w/2,w,h)); x+=w+G
        x=960-FW/2-G
        while x>lo: n=next(pick); w,h=size(n); slots.append((n,x-w/2,w,h)); x-=w+G
    else:
        x=lo-R.random()*1500
        while x<hi: n=next(pick); w,h=size(n); slots.append((n,x+w/2,w,h)); x+=w+G
    for n,x,w,h in slots: cards.append(dict(src=n,x=x,y=y,w=w,h=h,z=R.uniform(-420,900) if r else R.uniform(0,900),vx=vx))
# 映らない札は置かない（1つの場面に置ける物の数に上限がある）。引き終わった後の見える広さに、流れる分の余裕を足す
def seen(c):
    d=(16200+c['z'])/2133; return abs(c['x']-960)-c['w']/2<960*d+1100 and abs(c['y']-540)-c['h']/2<540*d+500
cards=[c for c in cards if seen(c)]
cards.sort(key=lambda c:-c['z']); SD=END-REV+0.4
wall=[{"type":"image","src":c['src'],"x":k((0,round(c['x']),'linear'),(SD,round(c['x']+c['vx']*SD))),"y":round(c['y']),"w":c['w'],"h":c['h'],"r":46,"z":round(c['z']),"world":True} for c in cards]
wall.append({**film(id="f3",**{"from":8.2},speed=0,z=0,world=True,r=46),"x":k((0,960,'linear'),(SD,960-95*SD))})
dim=0.7 if DARK else 0.74; t0=L[0]-REV-0.75
back=[{"id":"glow","type":"shape","shape":"ellipse","x":960,"y":460,"w":2300,"h":2300,"sy":0.6,"depth":0,"fill":{"type":"radial","stops":[[0,"#5a1a10/0.9"],[0.5,"#3a120c/0.45"],[1,"#0c0a0a/0"]]}}] if DARK else [{"id":"glow","type":"shape","shape":"ellipse","x":960,"y":420,"w":2600,"h":2600,"sy":0.6,"depth":0,"fill":{"type":"radial","stops":[[0,"#ffffff/0.9"],[1,"#ffffff/0"]]}}]
s3={"id":"s3","name":"見せ場","dur":END-REV,"bg":"$bg","trans":None,"cam":{"z":k((0,0,[0.45,0.02,0.12,1]),(2.2,-13400,'linear'),(SD,-14600)),"yaw":k((0,0,'inOut'),(2.3,-9,'linear'),(SD,6)),"lens":40},"layers":[*back,*wall,
 {"id":"blur","type":"adjust","fx":[{"type":"blur","amt":9}],"opacity":k((t0,0,'inOut'),(t0+0.5,1,'hold'))},
 {"id":"veil","type":"shape","shape":"rect","x":960,"y":540,"w":1940,"h":1100,"depth":0,"fill":"$bg","opacity":k((t0,0,'inOut'),(t0+0.6,dim,'hold'),(END-REV-0.35,dim,'inOut'),(END-REV,1))}]}
# ---------- 4 締め ----------
s4={"id":"s4","name":"締め","dur":TOTAL-END,"bg":"$bg","trans":None,"layers":[{**back[0],"id":"glow2","opacity":k((0.6,0,'outCubic'),(1.8,0.8))},
 {"id":"mk","type":"shape","shape":"path","d":"M2 1h18v10l-7.5 7V25h-3v-7L2 11z","vb":[22,26],"x":538,"y":400,"w":118,"h":140,"fill":"$a","start":NAME-END,"in":{"type":"drop","dur":0.4}},
 {"id":"nm","type":"text","text":"HAKUDO","x":632,"y":402,"ax":0,"ay":0.5,"align":"left","size":190,"font":"Manrope","weight":800,"color":"$fg","ls":0.01,"start":NAME-END,"tin":{"type":"maskUp","by":"char","dur":0.5,"gap":0.035}}]}
sfx=[]; fxs=lambda t,s,v=1.0,**o: sfx.append({"id":f"x{len(sfx)}","t":round(t,3),"sound":s,"vol":v,**o})
for i,(s,t0_,g,_) in enumerate(asks):
    if i==0: [fxs(t0_+g*n,"type_key",0.5+0.12*((n*7)%3),rate=0.95+0.05*((n*5)%3)) for n in range(len(s))]
    else: [fxs(t0_+g*n,"type_key",0.34,rate=1.0+0.04*(n%3)) for n in range(0,len(s),2)]
fxs(SEND-0.02,"send",0.9); fxs(SEND+0.05,"whoosh_airy",0.7); fxs(SEND+0.5,"magic",0.35); fxs(FILM+0.2,"sparkle",0.45)
fxs(6.02,"whoosh_cloth",0.4); fxs(6.12,"pop_cork",0.9); fxs(6.75,"pop_soft",0.5); fxs(8.25,"whoosh_soft",0.4); fxs(8.5,"bell_shop",0.55)
fxs(REV-0.5,"suck_in",0.35); fxs(REV-0.02,"boom_wide",1.0); fxs(REV,"whoosh_deep",0.8); fxs(REV+0.1,"crash_bright",0.35)
for i,l in enumerate(L): fxs(l-0.55,"click",0.6); fxs(l-0.45,"whoosh_fast",0.6); fxs(l-0.03,"thump_soft" if i==1 else "hit_drop",0.7 if i!=1 else 0.6)
fxs(L[1]+0.05,"bell_desk",0.0); fxs(END,"whoosh_long",0.5); fxs(NAME-0.02,"logo_bloom",0.9)
asset("music","img/music.wav")
P={"hakudo":1,"name":"HAKUDO 紹介","w":1920,"h":1080,"fps":30,"palette":PAL,"fonts":FT,"scenes":[s1,s2,s3,s4],"overlays":hero+bar+sw,"finish":[],"audio":{"bpm":120,"beat0":0,"bgm":{"src":"music","vol":1,"fit":False,"fadeOut":0.3},"sfx":[q for q in sfx if q["vol"]>0],"voice":[]},"assets":[{"id":a,"file":f} for a,f in A.items()]}
for s in P["scenes"]: s.get("trans",1) is None and s.pop("trans")
json.dump(P,open(f'{O}/main_{MODE}.json','w'),ensure_ascii=False)
json.dump({**{q:P[q] for q in ("hakudo","w","h","fps","palette","fonts")},"name":"line","scenes":[{"id":"l","dur":2,"bg":"#00000000","layers":[{**{q:v for q,v in bar[1].items() if q not in ("tin","start","end")}}]}]},open(f'{O}/pc_line.json','w'),ensure_ascii=False)
print(len(wall),'枚',round(sum(s['dur'] for s in P['scenes']),2),'秒')
