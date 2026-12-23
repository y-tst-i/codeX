# 内蔵の曲「朝焼けの発表会」を並べ替え、音量とこもりを付ける。使い方: python3 music.py 元.wav 出力.wav
import sys, wave, numpy as np
w=wave.open(sys.argv[1]); sr=w.getframerate(); x=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2).astype(np.float64)/32768
LEN=26.6; out=np.zeros((int(LEN*sr)+sr,2))
def low(q,fc,n=2):
    # FFT で高い音を丸める（つなぎ目の外に余白を取ってから切る）
    F=np.fft.rfft(q,axis=0); f=np.fft.rfftfreq(len(q),1/sr); return np.fft.irfft(F/np.sqrt(1+(f/fc)**(2*n))[:,None],len(q),axis=0)
def put(at,a,b,db=0.0,fc=None,fi=0.012,fo=0.012,db2=None):
    p=int(.5*sr); i0,i1=int(a*sr),int(b*sr); lo,hi=max(0,i0-p),min(len(x),i1+p); q=x[lo:hi]; q=low(q,fc) if fc else q; q=q[i0-lo:i0-lo+(i1-i0)].copy(); n=len(q)
    g=10**(np.linspace(db,db if db2 is None else db2,n)/20); k=int(fi*sr); g[:k]*=np.linspace(0,1,k); k=int(fo*sr); g[-k:]*=np.linspace(1,0,k); s=int(at*sr); out[s:s+n]+=q*g[:,None]
put(0.0,1.5,6.0,-2,fi=0.25)                 # 打つ〜粒：静かな導入
put(4.5,8.0,14.0,-7,fc=520,fo=0.35)         # パン屋の動画：こもった音で控えめに
put(10.5,6.0,8.0,-15,fc=1800,fi=0.3,db2=-9)  # 静けさ
put(12.5,8.0,18.0,0)                        # 種明かし：全開
put(22.5,14.0,15.0,-8,fc=420)               # 締めの前にひと息
put(23.5,20.0,22.0,0,fo=0.5)                # 名前で終わる
out=out[:int(LEN*sr)]; out/=max(1,np.abs(out).max()/0.95); o=wave.open(sys.argv[2],'w'); o.setnchannels(2); o.setsampwidth(2); o.setframerate(sr); o.writeframes((out*32767).astype('<i2').tobytes())
