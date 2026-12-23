# 見せ場の下書き3案。使い方: python3 cuts.py 作業フォルダ 曲.wav  → cut1.json cut2.json cut3.json と曲3つ
import json, sys, math, random, wave, os, numpy as np
O,SONG=sys.argv[1:3]; F=1920*40/36; BG='#0b0909'
PAL=dict(bg=BG,fg='#ffffff',a='#f0432c',b='#2548c4',c='#ffce2b',d='#8a857c'); FT=dict(head='Zen Kaku Gothic New',body='Zen Kaku Gothic New',num='Manrope',headWeight=900,bodyWeight=700)
WIDE=['launch','trailer','saas','tabi','stage','reel','shikumi','award','lyrics','report']; TALL=['sale','comic','night','kosaku','howto','recruit','yado']; ALLC=WIDE+TALL+['single']
wh=lambda n:(608,1080) if n in TALL else (1080,1080) if n=='single' else (1920,1080)
K=lambda t,v,e='linear': {"t":round(t,3),"v":round(v,3),"e":e}
def mini(*a,**o): l=card(*a,**o); l['src']='s_'+l['src'][2:]; return l   # 遠くに置く札は、小さい版の動画で足りる
def card(n,x,y,z,ph=0.0,**o):
    w,h=(1920,1080) if n.startswith('h_') else wh(n); q=lambda v: round(v,1) if not isinstance(v,list) else v
    return {"type":"image","src":n if n.startswith('h_') else 'c_'+n,"from":round(ph,2),"x":q(x),"y":q(y),"z":q(z),"w":w,"h":h,"r":44,"world":True,**o}
def glow(o): return {"id":"glow","type":"shape","shape":"ellipse","x":960,"y":540,"w":2300,"h":2300,"sy":0.62,"depth":0,"opacity":o,"fill":{"type":"radial","stops":[[0,"#7a2413/0.95"],[0.45,"#3d130c/0.5"],[1,"#0b0909/0"]]}}
U=0.5
def bez(e,u):
    if e=='hold': return 0.0
    x1,y1,x2,y2=dict(linear=(0,0,1,1),inOut=(.45,0,.55,1),out=(.2,.7,.2,1)).get(e,e) if isinstance(e,str) else e
    lo,hi=0.0,1.0
    for _ in range(26):
        m=(lo+hi)/2
        if 3*(1-m)**2*m*x1+3*(1-m)*m*m*x2+m**3<u: lo=m
        else: hi=m
    m=(lo+hi)/2; return 3*(1-m)**2*m*y1+3*(1-m)*m*m*y2+m**3
def tr(*ks):
    ks=[(*k,'linear')[:3] for k in ks]
    def f(t):
        if t<=ks[0][0]: return ks[0][1]
        for (a,v,e),(b,w,_) in zip(ks,ks[1:]):
            if t<b: return v+(w-v)*bez(e,(t-a)/(b-a))
        return ks[-1][1]
    return f
def orbit(END,px,py,pz,d,yaw,pitch,rot):
    o={k:[] for k in ('x','y','z','yaw','pitch','rot')}
    for i in range(int(END*30)+2):
        t=i/30; a,b=math.radians(yaw(t)),math.radians(pitch(t)); f=(-math.sin(a)*math.cos(b),math.sin(b),math.cos(a)*math.cos(b)); q=F-d(t)*U
        for k,v in zip(o,((px(t)-960)*U+q*f[0],(py(t)-540)*U+q*f[1],pz(t)*U+q*f[2],yaw(t),pitch(t),rot(t))): o[k].append({"t":round(t,4),"v":round(v,2 if k in 'xyz' else 3),"e":"linear"})
    return o
def small(l):
    # 世界の縮尺を掛ける
    if not l.get("world"): return l
    m=lambda v,c: [{**k,"v":round(c+(k["v"]-c)*U,1)} for k in v] if isinstance(v,list) else round(c+(v-c)*U,1)
    return {**l,"x":m(l["x"],960),"y":m(l["y"],540),"z":m(l["z"],0),"w":l["w"]*U,"h":l["h"]*U,"r":l.get("r",0)*U}
# 手前に来る札は、暗い場面を避けて、よく動く明るい所から始める（作品と、その中の秒）
BRIGHT=[('launch',1.5),('tabi',0),('reel',0.1),('lyrics',3.0),('report',1.5),('sale',0),('shikumi',0),('saas',1.5),('kosaku',0),('comic',0),('lyrics',0),('tabi',1.5),('recruit',1.5),('reel',1.5),('night',1.5),('single',0),('launch',3.0),('howto',0),('award',0)]
class Deck:
    # 同じ作品が続かないように配る。同じ作品でも、始まる所をずらして別の絵に見せる
    def __init__(s,names,seed): s.R=random.Random(seed); s.n=names; s.q=[]; s.k=0
    def __call__(s):
        if not s.q: s.q=s.n[:]; s.R.shuffle(s.q); s.k+=1
        return s.q.pop(),(s.k*1.55+s.R.random()*0.5)%4.4
def save(i,name,dur,cam,layers,sfx,overlays=()):
    ids=sorted({l["src"] for l in [*layers,*overlays] if l.get("src")}); assert len(layers)<=120,len(layers)
    for j,l in enumerate(layers): l.setdefault("id",f"k{j}")
    P={"hakudo":1,"name":name,"w":1920,"h":1080,"fps":30,"palette":PAL,"fonts":FT,"scenes":[{"id":"s","name":name,"dur":dur,"bg":"$bg","cam":{"lens":40,**cam},"layers":[small(l) for l in layers]}],"overlays":list(overlays),"finish":[],"audio":{"bpm":120,"beat0":0,"bgm":{"src":"music","vol":1,"fit":False,"fadeOut":0.35},"sfx":[{"id":f"x{j}","t":round(max(0,t),3),"sound":s,"vol":v,**(r[0] if r else {})} for j,(t,s,v,*r) in enumerate(sfx)],"voice":[]},"assets":[{"id":"music","file":f"music{i}.wav"}]+[{"id":a,"file":f"img/{a}.mp4"} for a in ids]}
    json.dump(P,open(f'{O}/cut{i}.json','w'),ensure_ascii=False); print(name,len(layers),'枚')
# ---------- 曲（内蔵の「朝焼けの発表会」。8.0 秒から全開になる） ----------
w=wave.open(SONG); sr=w.getframerate(); X=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2).astype(np.float64)/32768
def music(i,LEN,parts):
    out=np.zeros((int(LEN*sr)+sr,2))
    for at,a,b,db,fc,fi,fo in parts:
        p=int(.4*sr); i0,i1=int(a*sr),int(b*sr); lo,hi=max(0,i0-p),min(len(X),i1+p); q=X[lo:hi]
        if fc: G=np.fft.rfft(q,axis=0); f=np.fft.rfftfreq(len(q),1/sr); q=np.fft.irfft(G/np.sqrt(1+(f/fc)**4)[:,None],len(q),axis=0)
        q=q[i0-lo:i0-lo+(i1-i0)]*10**(db/20); k=max(1,int(fi*sr)); q[:k]*=np.linspace(0,1,k)[:,None]; k=max(1,int(fo*sr)); q[-k:]*=np.linspace(1,0,k)[:,None]; s=int(at*sr); q=q[:len(out)-s]; out[s:s+len(q)]+=q
    out=out[:int(LEN*sr)]; out/=max(1,np.abs(out).max()/0.95); o=wave.open(f'{O}/music{i}.wav','w'); o.setnchannels(2); o.setsampwidth(2); o.setframerate(sr); o.writeframes((out*32767).astype('<i2').tobytes())
# ========== 案1 突き抜ける ==========
def cut1():
    T0,T1,END,D=1.0,7.0,9.0,41000; dt=1/30
    def v(t):
        u=t-T0
        if u<0: return 0
        a=min(1,u/0.65); a=a*a*(3-2*a); s=1+0.5*math.exp(-5*((t-T0)%0.5)) if u>0.6 else 1; q=1+0.45*(u/6)**2
        e=max(0,min(1,(T1+0.12-t)/0.42)); return a*s*q*e*e*(3-2*e)
    ts=[i*dt for i in range(int(END/dt)+1)]; zs=[0]
    for t in ts[1:]: zs.append(zs[-1]+v(t-dt/2)*dt)
    k=(D-F)/zs[-1]; push=lambda t: 0.06*F*max(0,min(1,(t-0.55)/0.4))**2 if t<T0 else 0.06*F*max(0,1-(t-T0)/0.15)
    dist=lambda t: F+np.interp(t,ts,zs)*k-push(t)+max(0,t-T1)*420
    near=iter(BRIGHT*4); mid=Deck([n for n in ALLC if n not in ('stage','trailer')]+['lyrics','reel','tabi','launch'],8); R=random.Random(4); L=[]; n=0; t=T0+0.42
    # 16分音符ごとに1枚、画面の端をかすめる。角度を少しずつ回して、最後に渦になる
    while t<T1+0.6:
        a=math.radians(200+n*52); c,ph=next(near); r=(1.0+0.12*(n%3))*(1+0.42*max(0,min(1,(t-4.2)/2.6))); s=max(0,t-0.35)
        L.append(card(c,960+math.cos(a)*2100*r,540+math.sin(a)*1380*r,-dist(min(t,END))+F*1.25+R.uniform(0,300),ph,start=round(s,3),ry=round(30*math.cos(a),1),rx=round(-26*math.sin(a),1),rot=round(5*math.sin(a*2),1))); n+=1; t+=0.125
    dE=dist(END)
    for arm,(rx,ry_,m,d0,g) in enumerate(((4300,2750,30,5200,1.07),(7600,4700,28,9500,1.052))):
        for j in range(m):
            d=d0*g**j; a=math.radians(120+arm*150+j*50); c,ph=mid(); L.append(mini(c,960+math.cos(a)*rx,540+math.sin(a)*ry_,-dE+d,ph,ry=round(26*math.cos(a),1),rx=round(-22*math.sin(a),1)))
    L=[glow([K(0,0,'hold'),K(T0+0.3,0,'inOut'),K(T0+2,0.75),K(T1,1)]),*L,card('h_bread',960,540,0,0,id='hero')]
    z0=tr((0,0)); cam={**orbit(END,tr((0,960),(T0+0.6,960,'inOut'),(3,1300,'inOut'),(4.8,620,'inOut'),(6.8,960)),tr((0,540),(T0+0.6,540,'inOut'),(3.6,380,'inOut'),(6.6,540)),z0,dist,z0,z0,tr((0,0),(T0,0,'inOut'),(T1-0.1,-46,'out'),(END,-56))),"shake":[{"at":T0,"amt":6,"dur":0.35},{"at":T1,"amt":6,"dur":0.4}]}
    sfx=[(0.35,'suck_in',0.55),(T0-0.02,'impact_deep',1.0),(T0-0.02,'boom_wide',1.0),(T0,'whoosh_deep',0.9),(T1-1.05,'riser_snatch',0.8),(T1-0.02,'boom_heavy',1.0),(T1-0.02,'impact_deep',1.0),(T1-0.02,'boom_wide',0.8),(T1,'crash_bright',0.5)]+[(T0+0.42+0.25*j,('whoosh_pass','whoosh_fast','whoosh_heavy')[j%3],0.42 if j%2 else 0.6,{"rate":round(0.9+0.06*(j%4),2)}) for j in range(22)]
    music(1,END+0.2,[(0,6.9,7.85,-9,900,0.05,0.12),(T0,8.0,13.72,-2,None,0.004,0.05),(T1,8.0,10.2,1.5,None,0.004,0.01)]); save(1,'案1 突き抜ける',END,cam,L,sfx)
# ========== 案2 3段で広がる ==========
def cut2():
    P=(1.0,3.0,5.0); END=9.0; GX,GY=2070,1230; E=(0.1,0.92,0.14,1); q1,q2,q3=1.6*F,3.45*F,13.6*F
    dist=tr((0,F,'inOut'),(P[0]-0.3,F*0.99,'inOut'),(P[0]-0.02,F*0.92,E),(P[0]+0.8,q1),(P[1]-0.35,q1*1.04,'inOut'),(P[1]-0.02,q1*0.86,E),(P[1]+0.65,q2),(P[2]-0.45,q2*1.03,'inOut'),(P[2]-0.02,q2*0.66,(0.05,0.94,0.1,1)),(P[2]+0.6,q3),(END,q3*1.06))
    L=[]; near=['report','launch','tabi','shikumi','trailer','lyrics','reel','award']; i=0
    for r in (-1,0,1):
        for c in (-1,0,1):
            if r==0 and c==0: continue
            s=P[1]-0.06+0.02*i; L.append(card(near[i],960+c*GX,540+r*GY,[K(0,-7500,[0.1,0.75,0.2,1]),K(0.5,0)],(0.2+i*0.5)%4.4,start=round(s,3),ry=[K(0,c*70,'outCubic'),K(0.55,0)],rx=[K(0,-r*50,'outCubic'),K(0.55,0)])); i+=1
    cells=[(c,r) for r in range(-4,5) for c in range(-5,6) if max(abs(c),abs(r))>1]; R=random.Random(9); dk=Deck(['launch','tabi','reel','lyrics','report','shikumi','saas','award','trailer','launch','tabi','reel','lyrics','report','single'],3); tl=Deck(TALL,6); tall=set(R.sample([q for q in cells if abs(q[0])<=4 and abs(q[1])<=3],9))
    def put(n,ph,x,y,c,r):
        q=math.hypot(c/5.2,r/4.0); zf=-16500*q**2.0; s=P[2]-0.05+0.2*q; fly=0.42
        ks=[K(0,-39000,[0.1,0.7,0.15,1]),K(fly,zf)]
        for b in (6.0,7.0,8.0):
            a=b-s+0.32*q; ks+=[K(a,zf,'outCubic'),K(a+0.14,zf-1500,'inOut'),K(a+0.55,zf)]
        L.append(mini(n,x,y,ks,ph,start=round(s,3),ry=round(34*c/5,1),rx=round(-30*r/4,1)))
    for c,r in cells:
        x,y=960+c*GX,540+r*GY
        if (c,r) in tall:
            for j in (-1,0,1): n,ph=tl(); put(n,ph,x+j*656,y,c+j*0.3,r)
        elif len(L)<200: n,ph=dk(); put(n,ph,x,y,c,r)
    # 数の上限に収める：いちばん外の角から外す
    L.sort(key=lambda l: abs(l['x']-960)/5.2/GX+abs(l['y']-540)/4/GY); L=L[:112]
    # 引ききった後も、大きな札が手前を横切る（小さい札との差を見せる）
    ov=[]
    for n,ph,s,e,x0,x1,y0,y1,w_,h_,ry,rot in (('launch',1.5,P[2]+0.5,P[2]+2.7,2700,2050,860,800,1500,844,-26,-5),('sale',0.0,P[2]+1.5,END,-420,-60,700,640,760,1351,24,5),('reel',0.0,P[2]+2.5,END,2650,1980,60,110,1440,810,-24,6)):
        D_=e-s; ov.append({"type":"image","src":"c_"+n,"from":ph,"x":[K(0,x0,'outCubic'),K(D_ if e==END else D_-0.35,x1,'in'),K(D_,x1 if e==END else x0)],"y":[K(0,y0),K(D_,y1)],"w":w_,"h":h_,"r":40,"ry":ry,"rot":rot,"start":round(s,3),"end":round(e,3),"fx":[{"type":"shadow","blur":120,"y":30,"color":"#000000","amt":0.75}]})
    L=[glow([K(0,0,'hold'),K(P[0],0,'outCubic'),K(P[0]+1,0.6,'hold'),K(P[2],0.6,'outCubic'),K(P[2]+1,1)]),*L,card('h_bread',960,540,0,0,id='hero')]
    z0=tr((0,0)); c_=lambda v:(lambda t:v); O_=(0.1,0.9,0.2,1)
    cam={**orbit(END,c_(960),c_(540),z0,dist,tr((0,0),(P[0],0,O_),(P[0]+0.8,9),(P[1]-0.05,14,O_),(P[1]+0.65,-9),(P[2]-0.05,-13,O_),(P[2]+0.9,15),(END,-9)),tr((0,0),(P[1],0,O_),(P[1]+0.6,-5),(P[2],-6,O_),(P[2]+1.0,9),(END,3)),tr((0,0),(P[0]-0.02,0,O_),(P[0]+0.7,-3),(P[1]-0.02,-3,O_),(P[1]+0.6,3),(P[2]-0.02,3,O_),(P[2]+0.8,-6),(END,-2))),"shake":[{"at":P[0],"amt":3,"dur":0.3},{"at":P[1],"amt":6,"dur":0.35},{"at":P[2],"amt":14,"dur":0.6}]}
    sfx=[(P[0]-0.4,'suck_in',0.35),(P[0]-0.02,'boom_short',0.8),(P[0],'whoosh_heavy',0.6),(P[1]-0.45,'suck_in',0.5),(P[1]-0.02,'impact_punch',0.9),(P[1],'whoosh_deep',0.8),(P[2]-1.0,'riser_rush',0.7),(P[2]-0.02,'impact_deep',1.0),(P[2]-0.02,'boom_wide',1.0),(P[2]-0.02,'braam_hit',0.5),(P[2],'whoosh_long',0.8),(P[2]+0.02,'crash_bright',0.6)]+[(b,'thump_soft',0.6) for b in (6.0,7.0,8.0)]
    music(2,END+0.2,[(0,6.9,7.85,-9,900,0.05,0.12),(1.0,8.0,9.8,-7,420,0.004,0.15),(3.0,10.0,11.75,-3.5,2200,0.004,0.1),(5.0,8.0,12.2,1,None,0.004,0.01)]); save(2,'案2 3段で広がる',END,cam,L,sfx,ov)
# ========== 案3 飛び込む ==========
def cut3():
    END=10.0; FIN=7.0; H=dict(h_bread=(960,540,0),h_sale=(5200,1500,1200),h_yado=(-2600,-2300,2600),h_launch=(2400,-4200,400))
    asks=[("冬の大感謝祭",'h_sale',0.55,0.95,1.5,3.0),("山あいの宿",'h_yado',3.1,3.42,4.0,5.25),("目覚まし時計",'h_launch',5.33,5.6,6.0,7.0)]
    kx,ky,kz,kd,kw,kr=([(0,v,'hold')] for v in (960,540,0,F,0,0)); kd[0]=(0,F); prev='h_bread'; out=0.45; O_=(0.14,0.9,0.28,1); I_=(0.75,0,0.25,1); Q_=(0.05,0.94,0.1,1); dives=[]; up=(0.42,0.38,0.32); dn=(0.42,0.36,0.3)
    for i,(s,h,t0,t1,land,leave) in enumerate(asks):
        a,b,dv,A,B=out,out+up[i],land-dn[i],H[prev],H[h]; far=(7900,8200,7600)[i]; m=0.84; dives.append((b,dv))
        kd+=[(a,F*0.97,O_),(b,far),(dv,far*0.95,I_),(land,F)]; y=(16,-18,14)[i]
        for q,j in ((kx,0),(ky,1),(kz,2)): v=A[j]+(B[j]-A[j])*m; q+=[(a,A[j],O_),(b,v),(dv,v+(B[j]-v)*0.12,I_),(land,B[j],'hold')]
        kw+=[(a,0,O_),(b,y),(dv,y*0.75,I_),(land,0,'hold')]; kr+=[(a,0,O_),(b,-y*0.35),(dv,-y*0.25,I_),(land,0,'hold')]; out,prev=leave,h
    A=H['h_launch']; kd+=[(FIN-0.24,F*0.975,'inOut'),(FIN-0.02,F*0.86,(0.1,0.78,0.22,1)),(FIN+1.0,11.6*F),(END,16.5*F)]
    for q,v,w in ((kx,A[0],1500),(ky,A[1],-900),(kz,A[2],0)): q+=[(FIN-0.02,v,'inOut'),(FIN+0.8,w)]
    kw+=[(FIN-0.02,0)]; kr+=[(FIN-0.02,0,O_),(FIN+1.0,9),(END,17)]
    R=random.Random(21); dk=Deck([n for n in ALLC if n!='stage']+['launch','tabi','reel','lyrics','report'],2); L=[]; placed=[(x,y,z,1920,1080) for x,y,z in H.values()]; tries=0
    def clear(x,y,z,w_,h_):
        for X_,Y_,Z_,W_,H_ in placed:
            if abs(x-X_)<(w_+W_)/2+130 and abs(y-Y_)<(h_+H_)/2+130: return False
        for hx,hy,hz in H.values():   # 飛び込む先の手前をふさがない
            if z<hz+200:
                g=1+max(0,(hz-z))/F*0.2
                if abs(x-hx)<(w_+1920)/2*g+260 and abs(y-hy)<(h_+1080)/2*g+260: return False
        return True
    while len(L)<80 and tries<90000:
        tries+=1; near=len(L)<34; x=1500+R.uniform(-1,1)*(7600 if near else 14500); y=-900+R.uniform(-1,1)*(5400 if near else 8600); z=R.uniform(-1800,5200)
        n,ph=dk(); w_,h_=wh(n)
        if not clear(x,y,z,w_,h_): dk.q.append(n); dk.R.shuffle(dk.q); continue
        placed.append((x,y,z,w_,h_)); L.append(mini(n,x,y,z,ph,ry=round(R.uniform(-12,12),1),rot=round(R.uniform(-3,3),1)))
    # 最後に一気に引く時だけ、画面の端をかすめる大きな札
    fx_,fy_,fz_,fd_=tr(*kx),tr(*ky),tr(*kz),tr(*kd)
    for j,t in enumerate([FIN+0.03+0.035*q for q in range(17)]+[FIN+0.75+0.25*q for q in range(10)]):
        a=math.radians(j*79+30); n,ph=BRIGHT[(j*5)%len(BRIGHT)]; g=1.12 if j<17 else 1.3
        L.append(card(n,fx_(t)+math.cos(a)*2150*g,fy_(t)+math.sin(a)*1420*g,round(fz_(t)-fd_(t)+1.3*F),ph,start=round(max(FIN-0.05,t-0.35),3),ry=round(28*math.cos(a),1),rx=round(-24*math.sin(a),1),rot=round(4*math.sin(2*a),1)))
    L=[glow([K(0,0,'hold'),K(0.5,0.0,'outCubic'),K(1.0,0.6,'hold'),K(FIN,0.6,'outCubic'),K(FIN+1,1)]),*L]
    st=dict(h_bread=(0,0),h_sale=(0.6,0.0),h_yado=(2.95,0.0),h_launch=(5.15,0.0))
    for h,(x,y,z) in H.items(): s,f0=st[h]; L.append(card(h,x,y,z,0,id=h,**({"start":0} if s==0 else {"speed":[K(0,0,'hold'),K(s,1)]})))
    # 言葉に合う札を、赤いふちで知らせる
    for i,(s,h,t0,t1,land,leave) in enumerate(asks):
        x,y,z=H[h]; a=t1-0.02; L.append({'id':f'ring{i}','type':'shape','shape':'rect','x':x,'y':y,'z':z-8,'w':1990,'h':1150,'r':70,'fill':None,'stroke':{'color':'$a','w':22},'world':True,'start':round(a,3),'end':round(land-0.12,3),'scale':[K(0,1.35,'outBack'),K(0.22,1)],'opacity':[K(0,0),K(0.08,1)]})
    # 入力欄：打つ時だけ下から出て、飛び込む時に下へ去る
    BW,BH,TX=1180,150,960-590+78; ov=[]
    def bar(i,s,a,b,t0,g):
        y=lambda dy=0:[K(0,1240+dy,'outExpo'),K(0.28,930+dy,'hold'),K(b-a-0.2,930+dy,[0.6,0,0.9,0.4]),K(b-a,1260+dy)]
        ov.append({"id":f"b{i}","type":"shape","shape":"rect","x":960,"y":y(),"w":BW,"h":BH,"r":75,"fill":"#ffffff","start":a,"end":b,"fx":[{"type":"shadow","blur":60,"y":22,"color":"#000000","amt":0.55}]})
        ov.append({"id":f"t{i}","type":"text","text":s,"x":TX,"y":[{**k,"t":round(k["t"]-(t0-a),3)} for k in y()],"ax":0,"ay":0.5,"align":"left","size":78,"font":"$head","weight":900,"color":"#141211","tsume":0,"start":t0,"end":b,"tin":{"type":"type","by":"char","dur":0.01,"gap":g}})
        ov.append({"id":f"c{i}","type":"shape","shape":"rect","x":[K(0,TX+4,'hold')]+[K(t0-a+g*n,TX+78*(n+1)+6,'hold') for n in range(len(s))],"y":y(),"ax":0,"w":6,"h":82,"r":3,"fill":"$a","start":a,"end":b})
        pr=b-a-0.24; sc=[K(0,1,'hold'),K(pr-0.08,1,'outCubic'),K(pr,0.78,'outBack'),K(pr+0.2,1)]
        ov.append({"id":f"o{i}","type":"shape","shape":"ellipse","x":960+BW/2-BH/2,"y":y(),"w":110,"h":110,"fill":"$a","scale":sc,"start":a,"end":b}); ov.append({"id":f"a{i}","type":"shape","shape":"path","d":"M12 20V5M5.5 11 12 4.5 18.5 11","vb":[24,24],"x":960+BW/2-BH/2,"y":y(),"w":54,"h":54,"fill":None,"stroke":{"color":"#ffffff","w":8},"scale":sc,"start":a,"end":b})
    sfx=[]
    for i,(s,h,t0,t1,land,leave) in enumerate(asks):
        dive=land-(0.42,0.36,0.3)[i]; g=(t1-t0)/len(s); bar(i,s,t0-0.12,dive+0.18,t0,g); sfx+=[(t0+g*n,'type_key',0.45) for n in range(len(s))]+[(dive-0.02,'click',0.6),(dive,'whoosh_fast',0.8),(dive+0.05,'riser_snatch',0.3),(land-0.02,('boom_short','impact_punch','boom_heavy')[i],(0.85,0.9,0.95)[i])]+([(leave,'whoosh_airy',0.7)] if i<2 else [])
    sfx+=[(0.45,'whoosh_airy',0.6),(FIN-0.5,'suck_in',0.7),(FIN-0.02,'impact_deep',1.0),(FIN-0.02,'boom_wide',1.0),(FIN-0.02,'braam_hit',0.5),(FIN,'whoosh_long',0.9),(FIN+0.02,'crash_bright',0.6)]
    cam={**orbit(END,tr(*kx),tr(*ky),tr(*kz),tr(*kd),tr(*kw),tr((0,0)),tr(*kr)),"shake":[{"at":1.5,"amt":4,"dur":0.25},{"at":4.0,"amt":4,"dur":0.25},{"at":6.0,"amt":5,"dur":0.25},{"at":FIN,"amt":14,"dur":0.6}]}
    music(3,END+0.2,[(0,6.4,7.9,-9,900,0.05,0.12),(1.5,8.0,9.5,-5,700,0.004,0.12),(3.0,9.5,10.5,-11,350,0.02,0.05),(4.0,10.5,11.75,-3.5,1600,0.004,0.1),(5.25,11.75,12.5,-10,400,0.02,0.05),(6.0,12.5,13.28,-2,4000,0.004,0.06),(FIN,8.0,11.2,1,None,0.004,0.01)]); save(3,'案3 飛び込む',END,cam,L,sfx,ov)
for q in (cut1,cut2,cut3): q()
