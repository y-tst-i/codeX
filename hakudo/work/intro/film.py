# 本編。使い方: python3 film.py 作業フォルダ 元の曲.wav → film.json と曲
import json, sys, math, random, os
from kit import *
O,SONG=sys.argv[1:3]; BG='#0b0909'
PAL=dict(bg=BG,fg='#ffffff',a='#f0432c',b='#2548c4',c='#ffce2b',d='#8a857c'); FT=dict(head='Zen Kaku Gothic New',body='Zen Kaku Gothic New',num='Manrope',headWeight=900,bodyWeight=700)
SEND,FILM,PEAK=2.5,3.9,8.0; FLY,STOP,SUCK,WORD,NAME,TOTAL=15.5,20.0,21.1,22.0,22.75,25.4; CUT=15.3; SEAM=4.4
FULL=F*0.955   # 角の丸みが見えない寄り方
#      言葉                   主役        欄が出る 打ち始め 打ち終り 送る   着く  離れる
ASKS=[("冬の感謝祭を告知して",'h_sale',8.1,8.2,8.66,8.86,9.5,11.0),("山あいの宿を紹介して",'h_yado',10.98,11.06,11.46,11.62,12.25,13.5),("目覚まし時計を発表して",'h_launch',13.46,13.54,13.86,13.98,14.5,FLY)]
OFF=dict(h_sale=0.7,h_yado=1.5,h_launch=0.7); BORN=0.1   # 粒が形になった時（着く0.1秒前）に、動画の出そろった所へ切り替える
START={a[1]:a[6]-BORN-OFF[a[1]] for a in ASKS}
sfx=[]; fx=lambda t,s,v,**o: sfx.append({"id":f"x{len(sfx)}","t":round(max(0,t),3),"sound":s,"vol":v,**o})
card=lambda src,x,y,z,ph=0.0,**o: {"type":"image","src":src,"from":round(ph,2),"x":x,"y":y,"z":z,"w":(wh(src[1:]) if src[1:2] in 'ab' and src[2:3]=='_' else (1920,1080))[0],"h":1080,"r":44,"world":True,**o}
# ---------- 入力欄：最初から最後まで同じ形・同じ大きさ ----------
BW,BH,SZ=1300,156,64; BX=960; TX=BX-BW/2+82
def bar(i,s,y,t0,g,start=None,end=None,press=None,scale=None,shadow=0.55,SZ=SZ):
    # y は [(時刻,位置,動き方)…]（全体の時刻）。start より前は無い
    a=start or 0; sh=lambda d: [K(t-d,v,e) for t,v,e in ((*q,'linear')[:3] for q in y)]; z={"scale":[K(t-a,v,e) for t,v,e in ((*q,'linear')[:3] for q in scale)]} if scale else {}
    span={**({"start":a} if start else {}),**({"end":end} if end else {})}; L=[{"id":f"b{i}","type":"shape","shape":"rect","x":BX,"y":sh(a),"w":BW,"h":BH,"r":BH/2,"fill":"#ffffff",**span,**z,"fx":[{"type":"shadow","r":46,"y":22,"color":f"#000000/{shadow}"}]}]
    L.append({"id":f"t{i}","type":"text","text":s,"x":TX,"y":sh(t0),"ax":0,"ay":0.5,"align":"left","size":SZ,"font":"$head","weight":900,"color":"#141211","tsume":0,"start":t0,**({"end":end} if end else {}),"tin":{"type":"fade","by":"char","dur":0.01,"gap":g}})
    te=t0+g*len(s); cx=[K(0,TX+4,'hold')]+[K(t0-a+g*n,TX+SZ*(n+1)+6,'hold') for n in range(len(s))]
    blink=[K(0,1,'hold')]; q=te+0.55
    while q<(end or TOTAL): blink+=[K(q-a,0,'hold'),K(q+0.45-a,1,'hold')]; q+=0.95
    L.append({"id":f"c{i}","type":"shape","shape":"rect","x":cx,"y":sh(a),"ax":0,"w":6,"h":72,"r":3,"fill":"$a","opacity":blink,**span,**({"start":a+0.3} if scale else {})})
    if scale: L[-1]["x"]=[{**k,"t":round(max(0,k["t"]-(a+0.3-a)),3)} for k in cx]; L[-1]["y"]=sh(a+0.3); L[-1]["opacity"]=[{**k,"t":round(max(0,k["t"]-(a+0.3-a)),3)} for k in blink]
    p=[K(0,1,'hold')]
    if press: p+=[K(press-0.1-a,1,'outCubic'),K(press-a,0.78,'outBack'),K(press+0.25-a,1)]
    bx=BX+BW/2-BH/2; zz={"scale":p} if not scale else z
    pos={"x":bx,"y":sh(a)} if not scale else {"x":[K(t-a,BX+(bx-BX)*v,e) for t,v,e in ((*q,'linear')[:3] for q in scale)],"y":sh(a)}
    L+=[{"id":f"o{i}","type":"shape","shape":"ellipse",**pos,"w":114,"h":114,"fill":"$a",**span,**zz},{"id":f"a{i}","type":"shape","shape":"path","d":"M12 20V5M5.5 11 12 4.5 18.5 11","vb":[24,24],**pos,"w":56,"h":56,"fill":None,"stroke":{"color":"#ffffff","w":8},**span,**zz}]
    if press: L.append({"id":f"r{i}","type":"shape","shape":"ellipse","x":bx,"y":dict((round(t,3),v) for t,v,*_ in y).get('x',y[0][1] if i==0 else 930),"w":114,"h":114,"fill":None,"stroke":{"color":"$a","w":6},"start":press,"end":press+0.5,"scale":[K(0,1,'outCubic'),K(0.5,2.2)],"opacity":[K(0,0.9),K(0.5,0)]})
    return L
A={}
def asset(k,f): A[k]=f; return k
# ---------- 1 頼む：入力欄に大きく寄って始まり、打ち終わりに合わせて引く。言葉が粒になる ----------
S0,G0=("駅前のパン屋の開店を、動画にして",0.105); T0=0.25
b0=bar(0,S0,[(0,540,'hold'),(SEND+0.05,540,(0.6,0,0.3,1)),(SEND+0.75,1290)],T0,G0,end=SEND+0.85,press=SEND,shadow=0.22); b0[1]["end"]=SEND; b0[2]["opacity"].append(K(SEND,0,'hold')); b0[2]["opacity"]=[k for k in b0[2]["opacity"] if k["t"]<=SEND]
line={**{k:v for k,v in b0[1].items() if k not in ('tin','start','end')},"y":540}
FW,FH=1920*1.04,1080*1.04; asset("bread","img/bread.mp4"); asset("line","img/pc_line.png"); asset("paper","img/paper.png")
film=lambda **o:{"type":"image","src":"bread","loopVideo":False,"x":960,"y":540,"w":FW,"h":FH,**o}
D=1.62; sw=[]
for n,sd,m in (("pc_bread",3,6000),("pc_bread",13,6000),("pc_bread",23,4000),("pc_steam",5,2200),("pc_text",7,6000),("pc_small",9,4200)):
    asset(n,f"img/{n}.png"); sw.append({"id":f"sw{sd}","type":"swarm","to":[{"src":"line","ink":True,"color":"#141211"},{"src":n}],"x":960,"y":540,"w":1920,"h":1080,"n":m,"colors":["#141211"],"at":0,"dur":D,"hold":round(SEND-D,3),"seed":sd,"sweep":False,"opacity":[K(0,0,'hold'),K(SEND-0.01,1,'hold'),K(FILM+0.12,1,'inOut'),K(FILM+0.4,0)]})
s1={"id":"s1","name":"頼む","dur":SEAM,"bg":"#f5f0e4","cam":{"zoom":[K(0,2.55,'inOut'),K(0.95,2.3,(0.5,0,0.3,1)),K(2.2,1.36,'inOut'),K(FILM,1,'hold')],"x":[K(0,-262,'inOut'),K(0.95,-190,(0.5,0,0.3,1)),K(2.2,0,'hold')]},"layers":[{"type":"image","src":"paper","x":960,"y":540,"w":1920,"h":1080},film(id="f1",start=FILM,**{"from":0},opacity=[K(0,0,'inOut'),K(0.38,1)]),*b0,*sw]}
s2={"id":"s2","name":"パン屋の動画","dur":PEAK-SEAM,"bg":"#f5f0e4","layers":[film(id="f2",**{"from":round(SEAM-FILM,3)})]}
for n in range(len(S0)): fx(T0+G0*n,"type_key",0.5+0.12*((n*7)%3),rate=0.95+0.05*((n*5)%3))
fx(SEND-0.02,"send",0.9); fx(SEND+0.05,"whoosh_airy",0.7); fx(SEND+0.45,"magic",0.35); fx(FILM+0.1,"sparkle",0.45); fx(FILM+1.0,"whoosh_cloth",0.45); fx(FILM+1.1,"pop_cork",0.9); fx(FILM+2.5,"whoosh_soft",0.45); fx(FILM+2.65,"bell_shop",0.5)
# ---------- 2 飛び込む：頼むたびに、合う札が画面いっぱいになる ----------
P3=lambda t: t-PEAK
H=dict(bread=(960,540,0),h_sale=(5200,1500,1200),h_yado=(-2600,-2300,2600),h_launch=(2400,-4200,400))
kx,ky,kz,kd,kw,kr=([(0,v,'hold')] for v in (960,540,0,F/1.04,0,0)); kd[0]=(0,F/1.04,'linear'); prev='bread'; out=0.0; O_=(0.14,0.9,0.28,1); I_=(0.75,0,0.25,1); up=(0.46,0.42,0.38)
for i,(s,h,ti,t0,t1,dive,land,leave) in enumerate(ASKS):
    a,b,dv,ld,P,Q=out,out+up[i],P3(dive),P3(land),H[prev],H[h]; far=(7700,8000,7500)[i]; m=0.84; y=(15,-17,13)[i]
    kd+=[(a,F/1.04 if i==0 else FULL*0.97,O_),(b,far),(dv,far*0.94,I_),(ld,FULL)]
    for q,j in ((kx,0),(ky,1),(kz,2)): v=P[j]+(Q[j]-P[j])*m; q+=[(a,P[j],O_),(b,v),(dv,v+(Q[j]-v)*0.12,I_),(ld,Q[j],'hold')]
    kw+=[(a,0,O_),(b,y),(dv,y*0.75,I_),(ld,0,'hold')]; kr+=[(a,0,O_),(b,-y*0.35),(dv,-y*0.25,I_),(ld,0,'hold')]; out,prev=P3(leave),h
kd+=[(P3(CUT)+0.2,FULL*0.97)]
# 札の選び方：近くに同じ作品が来ないように、いちばん離れた物を選ぶ
NAMES=[f'{k}_{b}' for k in 'ab' for b in ('launch','saas','award','stage','tabi','reel','report','trailer','shikumi','lyrics','single','comic','howto','kosaku','night','recruit','sale','yado')]
LIVE={n:lively(f'{O}/img/s{n}.mp4') for n in NAMES}; LEN={n:len(LIVE[n])/5 for n in NAMES}; USED={n:0 for n in NAMES}; WIN={n:0 for n in NAMES}
def choose(pos,placed,shape=None,ban=(),bright=False,span=420,recent=()):
    best=None
    for n in NAMES:
        b=n[2:]
        if shape is not None and wh(n)!=shape: continue
        if b in ban: continue
        c=USED[n]*0.55+(max(0,1.15-LIVE[n][0][0])*(4.0 if bright else 0.7))+(1.6 if b in recent else 0)
        for q,w in placed:
            if q[2:]==b: c+=(8 if q==n else 6)*math.exp(-math.dist(w,pos)/span)
        if best is None or c<best[0]: best=(c,n)
    if best: USED[best[1]]+=1
    return best and best[1]
R=random.Random(21); L=[]; boxes=[(x,y,z,1920,1080) for x,y,z in H.values()]; tries=0; pl=[('h_sale',H['h_sale'][:2]),('h_yado',H['h_yado'][:2]),('h_launch',H['h_launch'][:2])]
def clear(x,y,z,w,h):
    if any(abs(x-X)<(w+W_)/2+80 and abs(y-Y)<(h+H_)/2+80 for X,Y,Z,W_,H_ in boxes): return False
    return not any(z<hz+200 and abs(x-hx)<(w+1920)/2+180 and abs(y-hy)<(h+1080)/2+180 for hx,hy,hz in H.values())
hs=list(H.values()); VIEW=[tuple(p[j]+(q[j]-p[j])*0.84 for j in (0,1)) for p,q in zip(hs,hs[1:])]; per=[0,0,0]
while len(L)<170 and tries<160000:
    tries+=1; g=min(range(3),key=lambda j:per[j]) if tries<100000 and min(per)<30 else None
    x,y=(VIEW[g][0]+R.uniform(-1,1)*4300,VIEW[g][1]+R.uniform(-1,1)*2700) if g is not None else (1500+R.uniform(-1,1)*11000,-900+R.uniform(-1,1)*7000)
    z=R.uniform(-900,3600) if g is not None else R.uniform(-1800,5200); sh=R.choice([(1920,1080)]*5+[(608,1080)]*4+[(1080,1080)])
    if not clear(x,y,z,*sh) or (sh==(1080,1080) and any(q[2:]=='single' and math.hypot(X-x,Y-y)<7500 for q,(X,Y) in pl)): continue
    n=choose((x,y),pl,sh,span=3200,bright=True,ban=['award','report','saas']+[h[2:] for h,q in H.items() if h!='bread' and math.dist(q[:2],(x,y))<7000]+[q[2:] for q,w in pl if math.dist(w,(x,y))<3500])
    if n is None: continue
    USED[n]-=0.4; per[g if g is not None else 0]+=g is not None; pl.append((n,(x,y))); boxes.append((x,y,z,*sh)); L.append(card(('m' if g is not None else 's')+n,x,y,z,LIVE[n][R.randrange(min(6,len(LIVE[n])))][1],ry=round(R.uniform(-12,12),1),rot=round(R.uniform(-3,3),1)))
for (h,(x,y,z)) in H.items():
    if h=='bread': L.append(card(asset('bread',"img/bread.mp4"),x,y,z,PEAK-FILM,id='h_bread'))
    else: s=P3(START[h]+OFF[h]); L.append(card(asset(h,f"img/{h}.mp4"),x,y,z,OFF[h],id=h,start=round(s,3)))   # 頼む前は、そこに何もない
zero=tr((0,0)); Dv=CUT-PEAK; C3=orbit(Dv,tr(*kx),tr(*ky),tr(*kz),tr(*kd),tr(*kw),zero,tr(*kr))
PZ=tr(*kz)
def seen(l):
    # 札が画面に入っている時間だけ置く（見えない動画を読み続けると、書き出しが遅くなり、メモリも足りなくなる）
    q=small(l); rad=math.hypot(q['w'],q['h'])/2; T=[]
    for i,k in enumerate(C3['x']):
        a=math.radians(C3['yaw'][i]['v']); f=(-math.sin(a),0,math.cos(a)); e=[C3[j][i]['v']+g-F*w for j,g,w in zip('xyz',(960,540,0),f)]; v=[q[j]-w for j,w in zip('xyz',e)]; dp=sum(x*y for x,y in zip(v,f)); rr=math.sqrt(max(0,sum(x*x for x in v)-dp*dp))
        if 0<dp and q['z']<PZ(k['t'])*U-5 and rr<rad*0.8 and F*q['w']/dp>1500: return None   # 主役の前を大きく横切る札は置かない
        if dp>-rad and F*(rr-rad)<max(dp+rad,1)*1160: T.append(k['t'])
    return (max(0,min(T)-0.1),min(Dv,max(T)+0.1)) if T else None
def trim(l):
    if not l['src'][0] in 'sm' or l['src'][1]!='_' and l['src'][2]!='_': return l
    w=seen(l); return w and {**l,"start":round(w[0],3),"end":round(w[1],3),"from":round((l['from']+w[0])%LEN[l['src'][1:]],3)}
L=[q for q in (trim(l) if l.get('src') else l for l in L) if q]; print('同時に見える札',max(sum(l.get('start',0)<=t<l.get('end',99) for l in L) for t in np.arange(0,Dv,0.1)),'/',len(L))
s3={"id":"s3","name":"飛び込む","dur":Dv,"bg":"$bg","cam":{"lens":40,**C3,"shake":[{"at":P3(a[6]),"amt":1.2,"dur":0.25} for i,a in enumerate(ASKS)]},"layers":[small(l) for l in [glow([K(0,0,'outCubic'),K(0.6,0.6)]),*L]]}
ov=[]
INK=dict(h_sale='#ffe100',h_yado='#e4e5e1',h_launch='#ff6a2e')
def born(i,s,h,a,b):
    # 送ると、入力欄が画面いっぱいに広がり、言葉が粒になって、その上に動画が組み上がる
    e=(0.6,0,0.15,1); d=b-0.12-a; k=lambda u,v: [K(0,u,e),K(d,v)]; w=b-BORN-a
    ov.extend([{"id":f"g{i}","type":"shape","shape":"rect","x":960,"y":k(930,540),"w":k(BW,1960),"h":k(BH,1110),"r":k(BH/2,0),"fill":"#ffffff","start":a,"end":b+0.04,"opacity":[K(0,1,'hold'),K(w,1),K(w+0.13,0)]},
     {"id":f"gc{i}","type":"shape","shape":"rect","x":960,"y":k(930,540),"w":k(BW,1960),"h":k(BH,1110),"r":k(BH/2,0),"fill":INK[h],"start":a,"end":b+0.04,"opacity":[K(0,0),K(d*0.3,0,'inOut'),K(d,1,'hold'),K(w,1),K(w+0.13,0)]}])
    n=asset(f"line{i+1}",f"img/pc_line{i+1}.png"); LINES[n]={"id":"t","type":"text","text":s,"x":TX,"y":930,"ax":0,"ay":0.5,"align":"left","size":SZ,"font":"$head","weight":900,"color":"#141211","tsume":0}; q=asset("pc_"+h[2:],f"img/pc_{h[2:]}.png"); D=w+0.02; pre=D+0.1
    for sd in (3,11,17): ov.append({"id":f"sw{i}_{sd}","type":"swarm","to":[{"src":n,"ink":True,"color":"#141211"},{"src":q}],"x":960,"y":540,"w":1920,"h":1080,"n":6000,"colors":["#141211"],"start":round(a-pre,3),"end":b+0.25,"at":0,"dur":round(D,3),"hold":round(pre-D,3),"seed":sd,"sweep":False,"opacity":[K(0,0,'hold'),K(pre-0.01,1,'hold'),K(pre+w,1,'inOut'),K(pre+w+0.14,0)]})
    ov.append({"id":f"or{i}","type":"shape","shape":"ellipse","x":BX+BW/2-BH/2,"y":930,"w":114,"h":114,"fill":None,"stroke":{"color":"$a","w":10},"start":a,"end":a+0.4,"scale":[K(0,1,'outCubic'),K(0.4,3.4)],"opacity":[K(0,1),K(0.4,0)]})
    fx(a+0.05,"magic",0.3)
LINES={}
for i,(s,h,ti,t0,t1,dive,land,leave) in enumerate(ASKS):
    g=(t1-t0)/len(s); ov+=bar(i+1,s,[(ti,1270,'outExpo'),(ti+0.3,930,'hold')],t0,g,start=ti,end=dive,press=dive-0.02); born(i,s,h,dive,land)
    for n in range(len(s)): fx(t0+g*n,"type_key",0.42,rate=1.0+0.04*(n%3))
    fx(dive-0.02,"click",0.6); fx(dive,"whoosh_fast",0.8); fx(dive+0.05,"riser_snatch",0.3); fx(land-0.02,("boom_short","impact_punch","impact_punch")[i],(0.75,0.75,0.85)[i])
    if i<2: fx(leave,"whoosh_airy",0.7)
fx(PEAK,"whoosh_airy",0.6)
# ---------- 3 突き抜ける：3つ目の札から、そのまま後ろへ飛び続ける。渦の全景で止まり、入力欄へ吸い込まれる ----------
f_=lambda t:t-CUT; T0_,T1_,TS=f_(FLY),f_(STOP),f_(SUCK); DUR=TOTAL-CUT; FAR=44000; dt=1/30
def v(t):
    u=t-T0_
    if u<0: return 0
    a=min(1,u/0.42); a=a*a*(3-2*a); s=1+0.45*math.exp(-5*((t-T0_)%0.5)) if u>0.45 else 1; q=1+0.35*(u/(T1_-T0_))**2; e=max(0,min(1,(T1_+0.1-t)/0.4)); return a*s*q*e*e*(3-2*e)
ts=[i*dt for i in range(int(DUR/dt)+3)]; zs=[0]
for t in ts[1:]: zs.append(zs[-1]+v(t-dt/2)*dt)
k_=(FAR-FULL)/zs[-1]; dist=lambda t: FULL*0.97+0.03*FULL*min(1,max(0,t-T0_)/0.2)+float(np.interp(t,ts,zs))*k_-0.05*F*(max(0,min(1,(t-0.02)/(T0_-0.02)))**2 if t<T0_ else max(0,1-(t-T0_)/0.12))+max(0,min(t,TS)-T1_)*500
Dend=dist(TS)
# 手前をかすめる札（飛んでいる間、約0.1秒ごとに1枚）と、遠くを流れる札。止まった時の大きさ順に、ひまわりの種の並びで置くと、かたまらずに渦になる
near=[]; t=T0_+0.12
while t<T1_-0.02: near.append(t); t+=0.105 if t>T0_+0.9 else 0.062
SH=[(1920,1080)]*3+[(608,1080)]+[(1920,1080)]*2+[(608,1080)]+[(1920,1080)]*3+[(608,1080)]
cs=[dict(near=t,d=Dend-dist(min(t,T1_+0.1))+1.22*F) for t in near]; m=52
cs+=[dict(near=None,d=float(13500*(FAR*0.99/13500)**(j/(m-1)))) for j in range(m)]
cs.sort(key=lambda c:-c['d']); area=0; HOLE=205
for i,c in enumerate(cs):
    c['sh']=(1080,1080) if i%26==9 else SH[i%len(SH)]; s=F/c['d']; a_=c['sh'][0]*c['sh'][1]*s*s; area+=a_*0.5; c['r']=math.sqrt(HOLE**2+area/(math.pi*0.60)); area+=a_*0.5; c['a']=math.radians(137.508*i+20); c['p']=(300*math.cos(c['a']),300*math.sin(c['a']),430*math.log(c['d']))   # 向きと奥行きが近い札は、飛んでいる間も隣り合う
hp=(0,0,430*math.log(Dend)); pl=[('a_launch',hp),('b_launch',hp)]; recent=[]
for c in sorted(cs,key=lambda c:(c['near'] is None,c['near'] or 0,c['d'])):   # 飛んでくる順に選ぶ。直前に通った作品は避ける
    first=['a_tabi','b_yado','a_sale'] if False else []
    c['n']=choose(c['p'],pl,c['sh'],bright=c['near'] is not None,span=280,ban=('report','saas','single') if (c['near'] or 0)>T1_-0.75 else (),recent=recent[-7:] if c['near'] is not None else ()); pl.append((c['n'],c['p'])); recent.append(c['n'][2:])
sway=lambda A_,B_: tr((0,A_),(T0_+0.5,A_,'inOut'),(T0_+1.6,A_+B_,'inOut'),(T0_+3.0,A_-B_,'inOut'),(T1_-0.2,A_)); SX,SY=sway(960,280),sway(540,-150)
V=[]; rmax=max(c['r'] for c in cs); grid=[round(q*0.1,3) for q in range(int(DUR/0.1)+1)]
for i,c in enumerate(cs):
    n=c['n']; cx,cy=math.cos(c['a']),math.sin(c['a']); Rx,Ry=c['r']*1.28*c['d']/F,c['r']*0.82*c['d']/F; z=-Dend+c['d']; st=max(0,c['near']-0.3) if c['near'] is not None else max(0,T0_-0.1)
    if c['near'] is None:
        rad=math.hypot(*c['sh'])/2; st=max(st,min([q for q in ts if q<=T1_ and dist(q)-Dend+c['d']>0 and F*(math.hypot(960+Rx*cx-SX(q),540+Ry*cy-SY(q))-rad)<(dist(q)-Dend+c['d'])*1160] or [T1_-0.5])-0.1)
    w0=c['sh'][0]; ex,ey=(1180+w0/2*0.96),1330; g=ex*ey/math.hypot(ey*cx,ex*cy)   # かすめる時の、軸からの離れ（画面のふちに沿った楕円）
    ta=TS+0.02+0.42*(c['r']/rmax)**0.8; tb=ta+0.40; keep=[q for q in grid if st<=q<=T1_+0.1]; keep=sorted({st,*keep,T1_+0.1})
    def at(q):
        if c['near'] is None: return Rx*cx,Ry*cy
        d0=1.22*F; u=max(0,min(1,(dist(q)-Dend+c['d']-d0)/max(1,c['d']-d0))) if c['d']>d0*1.02 else 1; return g*cx+(Rx*cx-g*cx)*u,g*cy+(Ry*cy-g*cy)*u
    E=(0.55,0,0.85,0.55); fx_,fy_=at(T1_+0.1)
    kx=[K(q-st,960+at(q)[0]) for q in keep]+[K(ta-st,960+fx_,E),K(tb-st,960)]; ky=[K(q-st,540+at(q)[1]) for q in keep]+[K(ta-st,540+fy_,E),K(tb-st,540)]
    big='l' if c['d']<7500 else 'm' if c['near'] is not None else 's'; rk=(i*7)%3 if c['near'] is not None else (i*5)%8; ph=LIVE[n][min(rk,len(LIVE[n])-1)][1]; ph=ph if c['near'] is not None and c['near']<T1_-0.9 else (ph-(T1_+0.25-st))%LEN[n]
    V.append(card(big+n,kx,ky,round(z),ph,id=f"v{i}",start=round(st,3),end=round(tb+0.02,3),ry=round(27*cx,1),rx=round(-23*cy,1),rot=[K(0,round(4*math.sin(c['a']*2),1),'hold'),K(ta-st,round(4*math.sin(c['a']*2),1),E),K(tb-st,-70)],scale=[K(0,1,'hold'),K(ta-st,1,E),K(tb-st,0.05)],opacity=[K(0,1,'hold'),K(tb-st-0.08,1),K(tb-st,0)]))
V.append(card('h_launch',960,540,0,CUT-START['h_launch'],id='hero',end=TS+0.4,scale=[K(0,1,'hold'),K(TS+0.05,1,(0.55,0,0.85,0.55)),K(TS+0.4,0.05)]))
rot=tr((0,0),(T0_,0,'inOut'),(T1_-0.05,-52,'out'),(TS,-61,(0.5,0,0.9,0.6)),(TS+0.95,-175),(DUR,-175))
s4={"id":"s4","name":"突き抜ける〜締め","dur":DUR,"bg":"$bg","accent":{"t":round(FLY-0.02-CUT,3),"gap":0.3,"duck":0.45},"cam":{"lens":40,**orbit(DUR,SX,SY,zero,dist,zero,zero,rot),"shake":[{"at":T0_,"amt":12,"dur":0.5},{"at":T1_,"amt":7,"dur":0.4}]},"layers":[small(l) for l in [glow([K(0,0,'hold'),K(T0_+0.2,0,'inOut'),K(T0_+1.6,0.8),K(T1_,1,'hold'),K(TS+0.6,1,'outCubic'),K(TS+1.0,1.0),K(DUR,0.75)]),*V]]}
# ---------- 4 締め：入力欄だけが残り、名前で終わる ----------
bt=SUCK-0.42; pulses=[(bt,0.0,'outBack'),(bt+0.42,1,'hold')]
for j in range(5): q=SUCK+0.42+0.1*j; pulses+=[(q,1.0,'outCubic'),(q+0.05,1.03+0.006*j,'inOut'),(q+0.1,1.0,'hold')]
S9="一言で、動画になる。"; G9=0.05; ov+=bar(9,S9,[(bt,540,'hold'),(WORD+0.62,540,'inOutQuint'),(NAME+0.35,668,'hold')],WORD+0.04,G9,start=bt,scale=pulses,shadow=0.75,SZ=92)
ov+=[{"id":"wave","type":"shape","shape":"rect","x":960,"y":540,"w":BW,"h":BH,"r":BH/2,"fill":None,"stroke":{"color":"#ff7a4d","w":10},"start":WORD-0.05,"end":WORD+0.6,"scale":[K(0,1,"outExpo"),K(0.6,1.4)],"opacity":[K(0,0.9,'outCubic'),K(0.6,0)]},
 {"id":"mk","type":"shape","shape":"path","d":"M2 1h18v10l-7.5 7V25h-3v-7L2 11z","vb":[22,26],"x":528,"y":410,"w":122,"h":144,"fill":"$a","start":NAME,"in":{"type":"drop","dur":0.35}},
 {"id":"nm","type":"text","text":"HAKUDO","x":624,"y":412,"ax":0,"ay":0.5,"align":"left","size":196,"font":"Manrope","weight":800,"color":"$fg","ls":0.01,"start":NAME,"tin":{"type":"maskUp","by":"char","dur":0.42,"gap":0.03}}]
ov.append({"id":"what","type":"text","text":"チャットで頼むだけの、動画制作ツール","x":960,"y":838,"size":60,"font":"$head","weight":700,"color":"#f1e6dc","align":"center","ls":0.04,"start":NAME+0.75,"tin":{"type":"rise","by":"char","dur":0.4,"gap":0.018}})
# 渦の間は、中央に短い言葉を置く。拍で切り替わる
for j,(w,a,b) in enumerate((("お店も、",16.5,17.5),("宿も、",17.5,18.5),("新商品も。",18.5,19.72))):
    ov+=[{"id":f"sh{j}","type":"shape","shape":"ellipse","x":960,"y":540,"w":1900,"h":900,"fill":{"type":"radial","stops":[[0,"#0b0909/0.8"],[0.3,"#0b0909/0.55"],[0.66,"#0b0909/0"],[1,"#0b0909/0"]]},"start":a,"end":b,"opacity":[K(0,1 if j else 0),K(0.12,1,'hold'),K(b-a-0.14,1),K(b-a,1 if j<2 else 0)]},
     {"id":f"say{j}","type":"text","text":w,"x":960+34,"y":540,"size":270,"font":"$head","weight":900,"color":"#ffffff","align":"center","start":a,"end":b,"scale":[K(0,1.5,'outExpo'),K(0.25,1,'linear'),K(b-a,1.07)],"opacity":[K(0,0),K(0.06,1,'hold'),K(b-a-(0.14 if j==2 else 0.05),1),K(b-a,0)],"fx":[{"type":"shadow","r":60,"y":0,"color":"#000000/0.9"}]}]
    fx(a-0.02,"thump_soft",0.6)
fx(FLY-0.42,"suck_in",0.75); fx(FLY-0.02,"impact_deep",1.0); fx(FLY-0.02,"boom_wide",1.0); fx(FLY-0.02,"braam_hit",0.45); fx(FLY,"whoosh_deep",0.9); fx(FLY+0.02,"crash_bright",0.6)
for j in range(17): fx(FLY+0.3+0.25*j,("whoosh_pass","whoosh_fast","whoosh_heavy")[j%3],0.4 if j%2 else 0.58,rate=round(0.9+0.06*(j%4),2))
fx(STOP-0.9,"riser_snatch",0.6); fx(STOP-0.02,"boom_heavy",0.95); fx(STOP-0.02,"impact_classic",0.6); fx(bt,"pop_soft",0.6); fx(SUCK-0.1,"rise_reverse",0.6); fx(SUCK+0.1,"suck_in",0.9)
for j in range(6): fx(SUCK+0.44+0.08*j,"pop_soft",0.3+0.05*j,rate=round(1+0.07*j,2))
fx(WORD-0.03,"thump_soft",0.8)
for n in range(len(S9)): fx(WORD+0.04+G9*n,"type_key",0.5,rate=1.0+0.04*(n%3))
fx(NAME-0.02,"logo_bloom",0.9)
music(SONG,f'{O}/img/music.wav',TOTAL+0.2,[(0,1.5,4.0,-3,None,0.25,0.02),(2.5,4.0,5.4,-2,None,0.02,0.02),(FILM,8.1,11.7,-7,650,0.05,0.3),(7.5,6.0,8.0,-10,1200,0.25,0.05),
 (9.5,8.0,10.75,-6,900,0.004,0.01),(12.25,10.75,13.0,-4.5,1700,0.004,0.01),(14.5,13.0,13.74,-3,3800,0.004,0.06),(FLY,8.0,12.5,1,None,0.004,0.01),(STOP,12.5,13.62,-1,None,0.004,0.03),(SUCK,13.6,14.5,-7,600,0.02,0.35),(NAME,20.0,22.0,0,None,0.004,0.6)])
asset("music","img/music.wav")
for s in (s3,s4):
    for l in s["layers"]:
        if l.get("src") and l["src"] not in A: asset(l["src"],f'img/{l["src"]}.mp4')
for s in (s1,s2,s3,s4): assert len(s["layers"])<=120,(s["name"],len(s["layers"]))
P={"hakudo":1,"name":"HAKUDO 紹介","w":1920,"h":1080,"fps":30,"palette":PAL,"fonts":FT,"scenes":[s1,s2,s3,s4],"overlays":ov,"finish":[],"audio":{"bpm":120,"beat0":0,"bgm":{"src":"music","vol":1,"fit":False,"fadeOut":0.3},"sfx":sfx,"voice":[]},"assets":[{"id":a,"file":f} for a,f in A.items()]}
json.dump(P,open(f'{O}/film.json','w'),ensure_ascii=False); [json.dump({**{q:P[q] for q in ("hakudo","w","h","fps","palette","fonts")},"name":n,"scenes":[{"id":"l","dur":2,"bg":"#00000000","layers":[l]}]},open(f'{O}/pc_{n}.json','w'),ensure_ascii=False) for n,l in {"line":line,**LINES}.items()]
print('止まる直前の札',[c['n'] for c in cs if (c['near'] or 0)>T1_-0.75]); print('飛び込む',len(s3["layers"]),'枚　渦',len(V),'枚　長さ',round(sum(s['dur'] for s in P['scenes']),2),'秒　いちばん外',round(rmax))
