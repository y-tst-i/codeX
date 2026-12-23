# 動画を0.2秒ごとの連続コマにする。使い方: python3 strip.py 動画.mp4 出力の頭 "0-1:静けさ,1-7:飛ぶ" [何枚に分けるか]
import sys, subprocess, tempfile, glob, math
from PIL import Image, ImageDraw, ImageFont
V,OUT,PH=sys.argv[1:4]; C=5; W,H=384,216
fp=subprocess.run(['fc-match','-f','%{file}','IPAGothic'],capture_output=True,text=True).stdout; F=lambda z: ImageFont.truetype(fp,z)
ph=[(float(a.split('-')[0]),float(a.split('-')[1]),b) for a,b in (q.split(':') for q in PH.split(','))]; col=['#6b6b6b','#f0432c','#2f7de1','#e8a200','#1f9d63','#b04bd0','#e0568a','#3aa7a0']
d=tempfile.mkdtemp(); subprocess.run(['ffmpeg','-v','error','-i',V,'-vf',f"select='not(mod(n,6))',scale={W}:{H}",'-vsync','0',f'{d}/%03d.png'],check=True); f=sorted(glob.glob(d+'/*.png'))
N=int(sys.argv[4]) if len(sys.argv)>4 else 2; half=math.ceil(len(f)/N/C)*C   # 何枚の絵に分けるか
for p,g in enumerate(f[i:i+half] for i in range(0,len(f),half)):
    R=math.ceil(len(g)/C); im=Image.new('RGB',(C*(W+8)+8,R*(H+38)+8),(20,20,20)); q=ImageDraw.Draw(im)
    for i,x in enumerate(g):
        t=(i+p*half)*0.2; X,Y=8+(i%C)*(W+8),8+(i//C)*(H+38); im.paste(Image.open(x),(X,Y)); k=max(j for j,a in enumerate(ph) if t>=a[0]-1e-6)
        q.rectangle((X,Y+H,X+W-1,Y+H+27),fill=col[k%8]); q.text((X+7,Y+H+4),f'{t:.1f}秒  {ph[k][2]}',fill='white',font=F(19))
    im.save(f'{OUT}_{p+1}.jpg',quality=88); print(OUT,p+1,len(g),im.size)
