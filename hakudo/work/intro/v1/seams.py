# 場面の切り替わりの前後1秒を、連続したコマで並べる。使い方: python3 seams.py 動画.mp4 出力の頭 [前後の秒]
import sys, subprocess, tempfile, glob, os
from PIL import Image, ImageDraw, ImageFont
V,OUT=sys.argv[1:3]; R=1.0; FPS=10; W=320; H=180
S=[(2.5,"言葉が粒になる"),(4.2,"粒が動画に変わる"),(6.0,"動画の中：題 → 食パン"),(8.3,"動画の中：食パン → 店の名前"),(12.5,"静けさ → カメラを引く"),(15.0,"1枚目の札が来る"),(17.5,"1枚目 → 2枚目"),(20.0,"2枚目 → 3枚目"),(22.6,"札が去り、入力欄だけが残る"),(23.5,"名前で終わる")]
fs=subprocess.run(['fc-match','-f','%{file}','IPAGothic'],capture_output=True,text=True).stdout or None
F=lambda z: ImageFont.truetype(fs,z) if fs else ImageFont.load_default()
rows=[]
for t,name in S:
    d=tempfile.mkdtemp(); subprocess.run(['ffmpeg','-v','error','-ss',f'{t-R:.3f}','-i',V,'-t',f'{2*R:.3f}','-vf',f'fps={FPS},scale={W}:{H}',f'{d}/%03d.png'],check=True)
    f=sorted(glob.glob(d+'/*.png'))[:20]; im=Image.new('RGB',(10*(W+6)+6,58+2*(H+26)),(34,34,34)); g=ImageDraw.Draw(im); g.text((10,10),f'{t:.1f}秒　{name}',fill=(255,255,255),font=F(30))
    for i,q in enumerate(f):
        x,y=6+(i%10)*(W+6),58+(i//10)*(H+26); im.paste(Image.open(q),(x,y)); now=i==int(R*FPS); g.text((x+4,y+H+1),f'{t-R+i/FPS:.1f}',fill=(255,110,80) if now else (170,170,170),font=F(18)); now and g.rectangle((x-3,y-3,x+W+2,y+H+2),outline=(240,67,44),width=4)
    rows.append(im)
for p in range(2):
    q=rows[p*5:p*5+5]; P=Image.new('RGB',(q[0].width,sum(i.height for i in q)),(34,34,34)); y=0
    for i in q: P.paste(i,(0,y)); y+=i.height
    P.save(f'{OUT}{p+1}.png'); print(P.size)
