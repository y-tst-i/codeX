import json, math, copy
S='/tmp/claude-0/s/106351762842/scratchpad/s1'
full=json.load(open(S+'/bakery_full.json')); sc=full['scenes'][1]; L={l['id'].split('_')[1]:l for l in sc['layers']}
def still(l):
    l=copy.deepcopy(l)
    for k in ('in','out','loop','tin','tout','start','end'): l.pop(k,None)
    return l
def proj(name,pal,fonts,scene,assets=[],finish=[]):
    json.dump({"hakudo":1,"name":name,"w":1920,"h":1080,"fps":30,"palette":pal,"fonts":fonts,"scenes":[{"id":"s1","dur":8,**scene}],"assets":assets,"finish":finish},open(f'{S}/{name}.json','w'),ensure_ascii=False)
riso={k:full['palette'][k] for k in 'bg fg a b c d'.split()}; rf=full['fonts']
# 粒の元になる、背景の抜けた絵
for n,ids in {'pc_circle':['4','5'],'pc_star':['6','7'],'pc_text':['9'],'pc_small':['8','10']}.items():
    ls=[still(L[i]) for i in ids]
    for l in ls: l.pop('blend',None) if n!='pc_circle' else None
    proj(n,riso,rf,{"bg":"#00000000","layers":ls})
W=dict(bg="#0b0a0a",fg="#ffffff",a="#f0432c",b="#2f6bff",c="#ffce2b",d="#6b6663"); F=dict(head="Zen Kaku Gothic New",body="Zen Kaku Gothic New",num="Manrope",headWeight=900,bodyWeight=700)
def pill(text,x,y,w,h,size,dark=False,z=None,extra={}):
    o=[{"type":"shape","shape":"rect","x":x,"y":y,"w":w,"h":h,"r":h/2,"fill":"#ffffff" if not dark else "#1d1b1a","fx":[{"type":"shadow","blur":70,"y":26,"color":"#000000","amt":0.55}]},
       {"type":"text","text":text,"x":x-w/2+h*0.52,"y":y,"ax":0,"ay":0.5,"align":"left","size":size,"font":"$head","weight":900,"color":"#141211" if not dark else "#ffffff","tsume":0.4},
       {"type":"shape","shape":"ellipse","x":x+w/2-h/2,"y":y,"w":h*0.72,"h":h*0.72,"fill":"$a"},
       {"type":"shape","shape":"path","d":"M12 20V5M5.5 11 12 4.5 18.5 11","vb":[24,24],"x":x+w/2-h/2,"y":y,"w":h*0.36,"h":h*0.36,"fill":None,"stroke":{"color":"#ffffff","w":h*0.055}}]
    for q in o:
        if z is not None: q['z']=z
        q.update(extra)
    return o
# ---- A：一言から、動画があふれ出す
sq=dict(single1=1,single2=1); vert='comic1 howto1 howto2 kosaku1 night1 night2 recruit1 sale1 sale2 yado1 yado2'.split()
order='trailer1 stage1 reel1 yado2 launch2 lyrics1 saas1 report1 howto1 tabi2 award1 recruit1 single1 shikumi1 comic1 night2 launch3 kosaku1 award2 tabi1 yado1 reel2'.split()
n=len(order); fr=[]
def frame(k,x,y,z,ry=0,rx=0,rot=0,s=1):
    w,h=(430,430*16/9) if k in vert else (560,560) if k in sq else (860,484)
    return (z,{"type":"image","src":k,"x":x,"y":y,"w":w*s,"h":h*s,"r":22,"z":z,"world":True,"ry":ry,"rx":rx,"rot":rot})
for i,k in enumerate(order):
    u=i/(n-1); z=5600*(1-u)**1.25-560; an=math.radians(i*137.5+28)
    fr.append(frame(k,960+math.cos(an)*1240,540+math.sin(an)*760,z,-math.cos(an)*28,math.sin(an)*18,math.cos(an*1.7)*4))
fr=[f for f in fr if f[1]['src'] not in ('comic1',)]
fr.append(frame("sale1",1610,440,-300,-18,4,4,0.86)); fr.append(frame("sale2",470,820,-180,18,-8,-5,0.86))
fr.sort(key=lambda a:-a[0])
def glow(c,x,y,d,sy,al): return {"type":"shape","shape":"ellipse","x":x,"y":y,"w":d,"h":d,"sy":sy,"depth":0,"fill":{"type":"radial","stops":[[0,f"{c}/{al}"],[0.45,f"{c}/{al*0.36:.3f}"],[1,f"{c}/0"]]}}
proj('A',W,F,{"bg":"$bg","cam":{"z":0,"lens":30,"dof":0.16,"focus":1},"air":{"color":"#0b0a0a","amt":0.45,"from":1800,"to":7000},
 "layers":[glow("#ff4a24",960,540,2300,0.62,0.95)]+[f for z,f in fr if z>=0]+[glow("#0b0a0a",960,540,1900,0.3,0.7)]+[f for z,f in fr if z<0]+pill("冬の感謝祭を、にぎやかに告知して",960,540,1080,132,50,extra={"depth":0})},
 [{"id":k,"file":f"img/{k}.png"} for k in order+["sale1","sale2"]])
# ---- B：言葉がほどけて、動画に組み上がる
TX=dict(font="Zen Kaku Gothic New",weight=900,color="#141211",tsume=0,size=128,ax=0,ay=0.5,align="left",type="text")
X0,Y1,Y2=110,470,630
proj('pc_line',riso,F,{"bg":"#00000000","layers":[{**TX,"text":"動画にして","x":X0+128*4,"y":Y2}]})
def sw(src,seed,n): return {"type":"swarm","to":[{"src":"pc_line","ink":True,"color":"#141211"},{"src":src}],"x":960,"y":540,"w":1920,"h":1080,"n":n,"colors":["#141211"],"at":0.0,"dur":2.4,"hold":0.6,"seed":seed,"sweep":False,"blend":"multiply"}
proj('B',riso,rf,{"bg":"$bg","layers":[{**TX,"text":"駅前のパン屋の","x":X0,"y":Y1},{**TX,"text":"開店を、","x":X0,"y":Y2}]+[sw(a,sd,m) for a,sd,m in (("pc_circle",3,6000),("pc_circle",13,5400),("pc_star",5,6000))]},
 [{"id":k,"file":f"img/{k}.png"} for k in ("pc_line","pc_circle","pc_star")],[{"type":"riso","amt":0.35,"shift":1.6,"grain":0.7}])
# ---- C：編集画面が立体に開く
EW=1500; K=EW/1600; ex,ey=1190,520; EX=lambda px:ex+(px-800)*K; EY=lambda py:ey+(py-450)*K
cx,cy,pw,ph=EX(439+389),EY(76+219),778.6*K,438*K; ZS=[-120,-330,-560,-1230]
def im(src,z,w=pw,h=ph,x=cx,y=cy,**o): return {"type":"image","src":src,"x":x,"y":y,"w":w,"h":h,"z":z,"world":True,**o}
def plate(z,fill,al): return {"type":"shape","shape":"rect","x":cx,"y":cy,"w":pw,"h":ph,"r":8,"z":z,"world":True,"fill":fill,"stroke":{"color":f"#141211/{al}","w":2}}
def tag(t,z): return {"type":"text","text":t,"x":cx-pw/2+4,"y":cy-ph/2-26,"ax":0,"ay":0.5,"align":"left","size":27,"weight":900,"font":"$head","color":"#ffffff","box":{"color":"$a","px":0.55,"py":0.28,"r":0.5},"z":z,"world":True}
CL=dict(bg="#e9e5dd",fg="#141211",a="#f0432c",b="#2548c4",c="#ffce2b",d="#8a857c")
proj('C',CL,F,{"bg":"$bg","cam":{"yaw":37,"pitch":9,"z":-330,"lens":44,"x":-190,"y":30},"layers":[glow("#ffffff",960,420,2400,0.6,0.9),
 im("editor",0,EW,EW*9/16,ex,ey,r=20),
 plate(0,"#121110",0), plate(ZS[0],"#f5f0e4",0.12),tag("背景",ZS[0]), plate(ZS[1],"#ffffff/0.10",0.28),im("pc_star",ZS[1]-4),tag("飾り",ZS[1]), plate(ZS[2],"#ffffff/0.10",0.28),im("pc_circle",ZS[2]-4),tag("絵",ZS[2]), plate(ZS[3],"#ffffff/0.10",0.28),im("pc_text",ZS[3]-4),im("pc_small",ZS[3]-5),tag("文字",ZS[3])]
 +pill("駅前のパン屋の開店を、動画にして",1300,968,980,112,42,extra={"depth":0})},
 [{"id":k,"file":f"img/{k}.png"} for k in ("editor","pc_circle","pc_star","pc_text","pc_small")])
