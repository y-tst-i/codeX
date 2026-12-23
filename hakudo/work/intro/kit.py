# 見本の1本を組むための小道具：動きの補間、舞台のカメラ、曲の組み直し、札の選び方
import json, math, wave, subprocess, numpy as np
F=1920*40/36   # 標準レンズの長さ。これだけ離れると、1920 の物がちょうど画面いっぱいになる
U=0.5          # 舞台は半分の縮尺で組む（奥行きに置ける範囲に上限があるため）
K=lambda t,v,e='linear': {"t":round(t,3),"v":round(v,3),"e":e}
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
    # (時刻, 値, 次への動き方) の並びを、時刻から値を返す関数にする
    ks=[(*k,'linear')[:3] for k in ks]
    def f(t):
        if t<=ks[0][0]: return ks[0][1]
        for (a,v,e),(b,w,_) in zip(ks,ks[1:]):
            if t<b: return v+(w-v)*bez(e,(t-a)/(b-a))
        return ks[-1][1]
    return f
def orbit(END,px,py,pz,d,yaw,pitch,rot):
    # 「どこを、どれだけ離れて、どの向きから見るか」を、カメラの位置と向きに直して細かく書き出す
    o={k:[] for k in ('x','y','z','yaw','pitch','rot')}
    for i in range(int(round(END*30))+2):
        t=i/30; a,b=math.radians(yaw(t)),math.radians(pitch(t)); f=(-math.sin(a)*math.cos(b),math.sin(b),math.cos(a)*math.cos(b)); q=F-d(t)*U
        for k,v in zip(o,((px(t)-960)*U+q*f[0],(py(t)-540)*U+q*f[1],pz(t)*U+q*f[2],yaw(t),pitch(t),rot(t))): o[k].append({"t":round(t,4),"v":round(v,2 if k in 'xyz' else 3),"e":"linear"})
    return o
def small(l):
    if not l.get("world"): return l
    m=lambda v,c: [{**k,"v":round(c+(k["v"]-c)*U,1)} for k in v] if isinstance(v,list) else round(c+(v-c)*U,1)
    return {**l,"x":m(l["x"],960),"y":m(l["y"],540),"z":m(l["z"],0),"w":l["w"]*U,"h":l["h"]*U,"r":l.get("r",0)*U}
def glow(o): return {"id":"glow","type":"shape","shape":"ellipse","x":960,"y":540,"w":2300,"h":2300,"sy":0.62,"depth":0,"opacity":o,"fill":{"type":"radial","stops":[[0,"#7a2413/0.95"],[0.45,"#3d130c/0.5"],[1,"#0b0909/0"]]}}
TALL={'sale','comic','night','kosaku','howto','recruit','yado'}; SQ={'single'}
def wh(n): b=n.split('_')[1]; return (608,1080) if b in TALL else (1080,1080) if b in SQ else (1920,1080)
def music(src,dst,LEN,parts):
    # parts: (いつ, 元のどこから, どこまで, 音量dB, こもり Hz, 入り秒, 抜け秒)
    w=wave.open(src); sr=w.getframerate(); X=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2).astype(np.float64)/32768; out=np.zeros((int(LEN*sr)+sr,2))
    for at,a,b,db,fc,fi,fo in parts:
        p=int(.4*sr); i0,i1=int(a*sr),int(b*sr); lo,hi=max(0,i0-p),min(len(X),i1+p); q=X[lo:hi]
        if fc: G=np.fft.rfft(q,axis=0); f=np.fft.rfftfreq(len(q),1/sr); q=np.fft.irfft(G/np.sqrt(1+(f/fc)**4)[:,None],len(q),axis=0)
        q=q[i0-lo:i0-lo+(i1-i0)]*10**(db/20); k=max(1,int(fi*sr)); q[:k]*=np.linspace(0,1,k)[:,None]; k=max(1,int(fo*sr)); q[-k:]*=np.linspace(1,0,k)[:,None]; s=int(at*sr); q=q[:len(out)-s]; out[s:s+len(q)]+=q
    out=out[:int(LEN*sr)]; out/=max(1,np.abs(out).max()/0.95); o=wave.open(dst,'w'); o.setnchannels(2); o.setsampwidth(2); o.setframerate(sr); o.writeframes((out*32767).astype('<i2').tobytes())
def lively(path,win=1.1,fps=10):
    # 動画の中で、明るくてよく動く所を良い順に返す（暗い所・空の所は手前に出さない）
    W,H=48,27; x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',path,'-vf',f'fps={fps},scale={W}:{H}','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout,np.uint8).reshape(-1,H,W,3)/255
    n=len(x); lum=x.max(3).mean((1,2)); sat=(x.max(3)-x.min(3)).mean((1,2)); det=x.mean(3).std((1,2)); mv=np.abs(np.diff(x,axis=0,prepend=x[:1])).mean((1,2,3)); k=int(win*fps); r=[]
    for i in range(0,n,2):
        j=[(i+q)%n for q in range(k)]; r.append((float(lum[j].mean()*1.0+sat[j].mean()*0.8+min(0.25,det[j].mean())*2.2+min(0.06,mv[j].mean())*5-(det[j]<0.03).mean()*1.2),i/fps))
    return sorted(r,reverse=True)
