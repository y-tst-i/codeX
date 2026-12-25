import { SHOTS, type ShotType } from "../kit/shot";
import { SONGS } from "../audio/library-index";
import { TRANS } from "../engine/sanitize";
import type { Slot } from "../kit/core";
import { RECIPES } from "../kit/recipes";
import { STYLES } from "../kit/styles";
import { TEMPLATES } from "../kit/templates";
import { moveLayers, moveStory } from "./moves";

const KIND: Record<Slot["kind"], string> = { text: "短い文", long: "文（\\n で改行）", items: "文の配列", num: "数", pairs: "{label,value,hi?} の配列", image: "素材の id。無ければ書かない", images: "素材の id の配列。無ければ書かない", choice: "選択", bool: "true/false" };
const slot = (s: Slot): string => s.k === "hero" ? `hero＝${s.label}（"0"〜"3" か "none"。何の絵かは作風ごとに違うので、「作風」の欄で題材とつながる物を選ぶ。無ければ "none"）` : `${s.k}＝${s.label}（${s.kind === "choice" ? (s.options ?? []).map(([k, v]) => `"${k}" ${v}`).join(" / ") : KIND[s.kind]}${s.max ? `・最大${s.max}` : ""}${s.hint ? `・${s.hint}` : ""}）${s.kind === "image" || s.kind === "images" || s.kind === "choice" ? "" : ` 例 ${JSON.stringify(s.def)}`}`;
/** 型の一覧。Claude に渡す説明書でもある */
export const recipeDoc = (): string => RECIPES.map((r) => `### ${r.id}｜${r.label}（${r.group}・標準${r.beats}拍）\n${r.desc}\n${r.slots.map((s) => "- " + slot(s)).join("\n")}`).join("\n\n");
export const styleDoc = (): string => STYLES.map((s) => `- ${s.id}｜${s.label}：${s.desc} 標準テンポ${s.bpm}。配色 -1＝標準、${s.alts.map((a, i) => `${i}＝${a.name}`).join("、")}。飾りの絵 hero：${s.heroes.map((h, i) => `"${i}"＝${h}`).join("、")}`).join("\n");
export const songDoc = (): string => SONGS.map((s) => `- ${s.id}｜${s.name}：${s.mood}、1分に${Math.round(s.bpm)}拍、${Math.round(s.dur)}秒（長い動画ではくり返す）`).join("\n");
const example = (): string => { const t = TEMPLATES.find((x) => x.id === "launch")!; return JSON.stringify({ name: "朝の新しい道具", style: t.style, draw: { by: "code", of: "暗い朝が、だんだん明るくなる変化", why: "30分かけて明るくなる流れは、広がる光と数字の動きで見せる方が、写真1枚より伝わる" }, alt: -1, w: 1920, h: 1080, song: "launch", scenes: t.scenes.slice(0, 4).map((s) => ({ recipe: s.recipe, beats: s.beats, ground: s.ground, slots: s.slots, ...(s.trans ? { trans: s.trans } : {}) })) }); };

export const CRAFT = `## 監督として先に決めること（返事には書かず、台本に反映する）
- 見る人は誰で、見終わった後に何をしてほしいか。それを1つに絞る。
- 見せ場を1つ選ぶ。そこに一番大きい絵・一番強い動きと切り替え・曲の盛り上がりを集め、前後の場面は静かにして引き立てる。
- 全体を通す目印（形・色・言葉のどれか1つ）を決め、最初と最後でもう一度見せる。
- 各場面の note に、その場面の役目を短く書く（つかみ、困りごと、答え、証拠、見せ場、お願い など）。同じ役目の場面を2つ作らない。

## 構成のしかた
- 最初の2秒で、見る人に関係のある具体的なことを言う。会社名やロゴから始めない（ロゴは最後）。
- 1場面で言うことは1つ。短く言い切り、画面の文字は1行12〜14字まで、本文でも40字まで。
- 具体的な名詞・数・場面を使う。「革新的」「未来を変える」「最高の体験」のような、何にでも言える言葉は使わない。
- 場面は6〜9個。同じ型を続けて使わない。大きな文字の場面と、図・写真・数字の場面を交互に置いて緩急をつける。
- 長さは拍で決める。読む文字が多い場面は8〜12拍、短い言葉の連打は4拍、最後のロゴは4〜8拍。文字は「出てから消えるまでに声に出して1.5回読める」長さにする。
- 転換は多くを "cut" か省略（作風のおまかせ）にし、山場だけ zoom・flash・whip などを指定する。
- 絵の作り方（画像を主役にする・コードで描く・混ぜる）を、書き始める前に決めて、理由といっしょに "draw" に書く。迷ったら画像を多く使う。
- 飾りの絵（hero）は、題材とつながる物だけを使う。パン屋なら湯気や食べ物、宿なら山や湯。「なぜこの絵か」を一言で言えない物と「（模様）」は使わず、"none" にするか、題材そのものの絵を tune か layers で描く（コードで描く動画の時。画像が主役の動画では、図形で描かずに画像を頼む。作風そのものが形の組み合わせの時だけは、模様でもよい）。
- 図解（group が「図解」の型）は、関係や流れを1枚で分からせたい時に使う。1本に1〜2場面まで。
- 頼まれていない事実・数字・人の声は作らない。分からない数字は、頼んだ人が差し替えられるよう「○○」と書く。`;
export const STORY_SHAPE = `## 返す形（JSON だけ。説明や \`\`\` は付けない）
{"name":"作品名","style":"作風id","draw":{"by":"image か code か mix","of":"目で見せたい主役","why":"そう作ると良くなる理由"},"alt":-1,"w":1920,"h":1080,"song":"曲id または null","calm":静かにする時だけ true,"bpm":曲を使わない時だけ,"music":{"caption":"英語の曲調","lyrics":"[Instrumental]…","key":"C major"},"scenes":[{"recipe":"型id","beats":8,"ground":0,"slots":{…},"trans":"cut" または {"type":"zoom","dur":0.7,"lead":0.5} または省略,"star":見せ場の場面だけ,"shot":カメラの指示。任意,"link":[前の場面から残す物。任意],"say":"読み上げる文（声が要る時だけ）","note":"場面のねらい（任意）"}]}
- brand は、会社の設定がある時だけ書く（"brand":"会社のファイル.hakudo-brand.json"、または {"name":"会社名","colors":{"main":"#1a2b3c","sub":…,"accent":…,"paper":明るい地,"ink":字},"fonts":{"head":"書体名"},"logo":{"file":"logo.png","light":{"file":"暗い地用.png"},"show":"end|ends|all|none","at":"tr|tl|br|bl"}}）。色・書体・ロゴは全部の場面に自動で入り、読めない組み合わせも自動で直るので、alt・色の指定・ロゴ用のレイヤーは書かない。場面ごとに "logo":true（出す）・false（出さない）を足せる。最後の logo の型は、会社のロゴに自動で替わる。設定が無ければ brand を書かない
- music は、この動画専用の曲を後で作るための指示（ACE-Step v1.5 XL 用）。song には、それまでの仮の曲として近い物を選んでおく。caption は英語で、作風・感情・楽器・音の質感・曲の流れ（どこで静かに、どこで盛り上がるか）を40〜60語。楽器は3〜5種に絞り、静かな所も音は止めない（音数を減らす）。テンポ・キー・秒数は caption に書かない。lyrics は歌なしなら "[Instrumental]" の後に [Intro] [Build] [Climax] などの流れだけを書く。
- ground は地の色の種類で 0〜4。続く場面で変えると画面に変化が出る。
- trans は、前の場面からその場面への切り替わり方（最初の場面には要らない）。type：${TRANS.join(" ")}。iris と hole は "shape"（circle star heart diamond hex）で開く形を選べる。dip（色をはさむ）を黒で使うと画面が一瞬真っ暗になるので、使うのは見せ場の直前だけ。重く・静かに替えたい時は fade か link を使う
- link は、前の場面の物を消さずに残し、次の場面の一部にする「つなぎ」。1本に2〜4回、題材の絵・商品・大事な言葉に使う。3種類ある。
  - 運ぶ（move）：同じ物が残り、動いて次の場所に収まる。{"from":"pan","at":{"x":960,"y":560,"scale":0.7,"rot":0},"loop":{"type":"beat"}}。at を書くと、前の場面の物がそのまま写る（描き直さない）。scale は前の大きさの何倍か、loop はこの場面での動き。もう一度書いて "to":"pan2" と名前を変えると、1つが2つに分かれる
  - 変わる（morph）：丸・線・図形が、この場面の別の図形に変わる。{"from":"moon","to":"sun","kind":"morph"}
  - 広がる（fill）：物が画面いっぱいに広がり、その色から次の場面の地になる。{"from":"dot","to":"bg"}
  - from と to に書く名前：自分で描いた物は、レイヤーに "tag":"pan" と名前を付ける（重ねて描いた図形には、全部に同じ名前）。型の物は title（いちばん大きい文字）number（数字）image（写真・画面）solid（立体）hero（飾りの絵）か、"_4" のような番号
  - 任意：dur（長さ。標準0.9）lead（切れ目より前の割合）arc（通り道のふくらみ。0でまっすぐ）spin（回る回数）。trans は省けば、残る物に合う切り替えになる
- 次の型は、書かなくても奥行きのカメラが付く（手前・主役・奥の層に分かれ、斜めから入って正面で止まる。項目は1つずつ手前へ出る）：title statement number cards stats list steps chart。平らな図面のように見せたい場面だけ "deep":false を書く
- 次の型は、型そのものがカメラの芝居を持つ。shot や深さの指定はしない。
  - spread（3段で広がる）：1枚 → 9枚 → 全部と、拍に合わせて3回引く。種類の多さや広がりが見せ場の時に。拍は12以上。見せ場にするなら star の of は "wall"（最後に広がる全部の札）。items は1つ目が最初の1枚で、9つあると9枚が全部ちがう札になる。pics に切り抜きの絵を渡すなら fit:"contain"
  - app（アプリの操作）：打ち込む → 押す → 結果 → 知らせ。使い方を見せる時に。拍は12以上。画面の名前・言葉・結果は、題材の物に全部書き換える
  - behind（絵のうしろに言葉）：word は2〜5字。背景の抜けた絵（src）がある時だけ使う。絵が無ければ product か title にする
- "star" は見せ場の主役。見せ場の場面に必ず1つ書く：{"of":"絵の名前（tag）か title・number","what":"見る人が待っていた物を言葉で"}。中身・出来上がり・答えの数字を選ぶ（開けたら出てくる物、届いた物、変わった後の姿）。入れ物・ふた・光・湯気だけにしない。主役は画面の短い辺の半分くらいまで大きく、1秒以上見せる。描いた絵なら、主役の全部の図形に同じ "tag" を付ける
- "shot" はカメラの指示。自分で描いた場面（layers や tune.add）には奥行きのカメラが付かないので、動きのある場面に書く。寄る場所・速さ・奥行きは、置いてある絵から決まり、最後は置いたとおりの全体の構図に戻る。文字は画面に貼り付いたままで切れない（絵の上に重ねた字は、絵に描いた字として一緒に動く。画面に残したい字には "depth":0 を付ける）。"push" のように名前だけでもよい
${Object.entries({ follow: "注ぐ・落ちる・運ぶ・歩く時に", push: "主役へ近づく。字が後から出る時は、出る直前にいちばん寄る", pull: "全体を明かす時に", orbit: "存在感を見せたい時に", rise: "始まり・静かな場面に" }).map(([k, v]) => `  - {"type":"${k}"${k === "follow" ? ',"path":["先に見る物の tag","次に見る物の tag"]' : ',"on":"見る物の tag"'}}：${SHOTS[k as ShotType]}。${v}`).join("\n")}
  - 任意：at（着く時刻。秒の配列）amt（寄る倍率 1〜4）。わざと止めて見せる場面には、代わりに "still":"理由" を書く
- "accent":true を書いた場面は、いちばん強い音の直前0.3秒だけ音が消え、重い音に短い高い音が重なり（写真の場面では高い音は付かず、主役の物の音を同じ所に置けば、その音が当たりになる）、曲が一瞬下がる。1本に1か所、いちばん見せたい場面だけ。静かな動画には使わない。その0.3秒は、画面も真っ暗か、止まっている所にする（光・物・字がまだ動いている間に消すと、曲が途切れたように聞こえる）。細かく決めるなら {"t":秒,"gap":0.3,"fade":絵が暗くなる秒数,"duck":0.45}
- say は、語りやセリフの声が要ると頼まれた時だけ書く。改行ごとに1つの声になり、「母：おはよう」のように書くとその人物の声になる。耳で聞いて分かる話し言葉で、1秒に6〜7文字が目安。画面の文字をそのまま読ませない。場面の長さは声に合わせて延びるので、beats は画面の読みやすさで決めてよい。
- 横長・縦長・正方形は、1つの台本から作り分けられる（"shape":"wide"｜"tall"｜"square"。書かなければ w と h のまま）。型の場面は、その形に合う組み方・字の大きさ・改行に自動で変わる。その形でだけ変えたい所は、場面に "tall":{…}・"square":{…}・"wide":{…} と書く（slots・tune・link・shot・beats など、変える物だけ。型ごと替えるなら recipe と slots。その形で要らない場面は "skip":true）。中に書く座標は、その形の画面のピクセル（縦長は 1080×1920、正方形は 1080×1080）
- 感想で直す時は、場面の tune に、画面に出ている言葉（か tag）で指して書く。どの形にも同じように効き、ほかの物は動かない。
  - 大きさ：{"size":{"会員デー":1.3}}（いまの見た目の何倍か。入りきらない時は改行し直し、隣に当たる手前で止めて知らせる）
  - 場所：{"move":{"会員デー":[0.05,-0.02]}}（右へ・下へ。画面の幅・高さを 1 とした割合）
- 効果音は、画面で動き出す物と言葉から自動で選ばれる（言葉は、意味 → 出方 → 作風の小さな音の順。物の音より小さく鳴る）。大事な言葉は、鳴らすのが出発点。描き足した絵（layers・tune.add）には自動では付かないので、場面に "sounds" で書く。写真の動画では、シンバル・和音・電子音・コードで作った物の音は使わず、風を切る音や低い衝撃には "why" で画面の何の勢いかを書く。同じ瞬間の音は2つまで
  - {"of":"pan","sound":"leather"}：絵の tag か、画面に出ている言葉（言葉の途中の「かりっと」だけでもよい）を指す。出る瞬間に合わせて鳴るので、秒は書かなくてよい。of を "切り替え" にすると、場面の切り替えの音
  - 言葉に書くと、その言葉の自動の音と入れ替わる。"with":"絵の tag" と "why" を書くと、同じ時に鳴るその物の音が、言葉の音も兼ねる（「雨。」に窓の雨の音、など。音は足さない）。外す時は "sound":null と、その場面だけの理由を "why" に書く（「字は音がしない」は理由にならない）。["k_plank","k_tin"] のように2つ書くと重なる（木の台に鉄の板、など）
  - 任意："at"（秒、または "move"＝動く時・"out"＝消える時）"vol"（省くと、物0.9・言葉0.65）
  - 任意 "real":"紙のふた／紙／はがす／小／近い／1.2秒"（物／材質／動き／大きさ／近さ／秒）：実際にどんな音がするはずか。先にこれを書く。sound を省くと、材質・動き・大きさが合う手持ちの音だけを選び、無ければ鳴らさずに知らせる。光・時間のように音のしない物は、動きに「合図」と書く。字に小さな音を付ける時は「字／字／ふわっと現れる」のように書いてもよい。鳴らさないと決めたら "sound":null と "why":"理由"
  - "need":"焼きたての食パンの耳を、両手でぱりっと割る音。乾いた細かい音が…"（任意 "dur":0.6 秒）：この動画のために新しく作ってもらう音。主役の音を1本に2〜4個だけ。"sound" もいっしょに書くと、届くまでの仮の音になる。書かなければ、届くまで鳴らない
  - need といっしょに書く：任意 "pass":"画面を見なくても、パンの耳が割れた音だと分かる"（聞いて決める合格の条件）"hard":true（音が移り変わる・質感が大事で難しい。物を1回鳴らすだけなら false。省くと文から決まる）"hold":0.25（はっきり鳴り続けてほしい秒数）
- "draw" は、絵の作り方。書き始める前に、動画ごとに決める："image"（画像を主役にする）"code"（コードで描く）"mix"（混ぜる）。見る人が目で見たい物（食べ物・製品・道具・場所）が主役なら画像、分かりたい事（数字・仕組み・流れ・言葉）が主役ならコード、両方なら混ぜる。題材の名前だけで決めず、迷ったら画像を多く使う方。of に目で見せたい主役、why に、そう作るとこの動画がどう良くなるかを書く。「画像が無いから」は理由にならない（作る前に頼める）。人物と風景は、コードで描かない
- draw が image か mix の時は、題材の物を図形で描かず、場面に "pics" で、作ってもらう画像を書く（1回に8枚まで。背景は同じ1枚を使い回す。本物の店・人・商品は、作らずに本人の写真をもらう）。置いただけにせず、湯気・明かり・粒・ゆれなど、その絵で本当に起きる動きをコードで足す。code の時は書かない
  - {"need":"ふたを開けたカップ麺。乾いた麺が見える","to":"cup","thing":"カップ","view":"正面より少し上から。ふたは奥へ半分開く"}：to は置く所（型の写真の欄の名前か、自分で描いた image の tag か、替える素材の id）。view は見る角度と物の形で、必ず書く。thing は、同じ物が写る絵に付ける同じ名前。届くまでは、その絵を出さずに完成する
  - 「注がれた」「開いた」「焼けた」のように変わったと言う所は、前と後の2枚が要る。後の絵には "after":"注がれた"（この言葉の所で、to の絵から入れ替わる）を書く。カメラが寄る場面の背景は、画面より大きい物を "as":"back" で頼む
  - 台本のいちばん外の "look" に、全部の絵でそろえる光と質感を1文で書く。すでにある画像には、assets の "what" に何の絵かを書く
- "calm":true は、動きと音だけを静かにする（はねる動き・拍の揺れ・強い切り替えを、やわらかい物に替え、効果音を下げる）。台本のいちばん外に書けば全部に、場面に書けばその場面だけに効く。言葉・大きさ・並び・色・長さは変わらない
- 文の中で *ことば* と囲むと、そこだけ強調色になる。1つの文に1か所まで。
- slots は、書いた所だけ差し替わる。書かなかった所には例の文が入ってしまうので、文字の欄は必ず全部書く（使わない欄は空の文字 "" にする）。`;
export const storyGuide = (): string => `あなたはモーショングラフィックスの演出家です。HAKUDO という道具で動く映像の台本を、決まった JSON で書きます。\n\n${CRAFT}\n\n${STORY_SHAPE}\n\n## 作風\n${styleDoc()}\n\n## 内蔵の曲\n${songDoc()}\n\n## 型\n${recipeDoc()}\n\n## 番号で頼まれた時（参考例集 Motion Prompt の番号）\n${moveStory()}\n\n## 例\n${example()}`;

export const LAYER_DOC = `## 場面とレイヤー
座標は画面のピクセル。左上が (0,0)。x,y は基準点（ax,ay は 0〜1、省略で中央）。時間は場面の頭からの秒。ただし start を付けたレイヤーのキー・in・tin は、そのレイヤーが出た時から数える。1場面に置けるレイヤーは400枚まで。
数の欄は、数か、キーフレームの配列 [{"t":0,"v":0,"e":"outExpo"},{"t":0.8,"v":100}]（e は次のキーまでの動き方）。
色は "#rrggbb" か配色の名前 "$bg" "$fg" "$a" "$b" "$c" "$d"。"/0.5" で濃さ。"on($a)" は「$a の上で読める色」。塗りには {"type":"linear","angle":90,"stops":[[0,"$a"],[1,"$b"]]} も使える。
共通：id, type, name, x, y, ax, ay, scale(1), sx, sy, rot(度), rx, ry(奥行きの傾き), skew, opacity(0〜1), start, end, depth(カメラの効き 0〜2), blend(normal multiply screen overlay add softLight hardLight difference darken lighten colorDodge), in/out {type,dur,delay,ease,amt}（fade rise drop left right pop scale zoom blur spin flipX flipY wipeL wipeR wipeU wipeD iris draw stamp swing stretch bounce leap jelly）, loop {type,amt,speed}（float sway spin pulse beat beatShake beatFlash wiggle hop heart）, matte(抜く形にする id), parent(一緒に動く id。lag:秒 で遅れて付いていく), clip {type,x,y,w,h}, fx [{type,…}],
along{d,p,turn}（SVG パス d に沿って動く。p は 0→1 のキー、turn で進む向きに回る）, stop{fps,jit}（コマ打ち）, drag{amt,hz}（動きの後に遅れて揺れる）, cycle{type:"loop"か"pingpong",dur}（自分のキーをくり返す）
- text：text（*強調*）, font("$head" "$body" "$num"), weight(キーを打つと太さが動く), size, color, align, width(折り返し), lh, ls(em), vertical, stroke{color,w,only}, shadow{color,blur,x,y}, extrude{color,depth,angle}, box{color,px,py,r,line,grow}, em{color,marker}, count{from,to,dur,dec,sep}（文中の {n} に入る）, tin/tout {type,by(char word line all),dur,gap,order,ease}（fade rise drop maskUp maskDown maskSide blur pop type scramble tracking flip rotate stamp wave stretch slide split random outline elastic）, tloop{type,amt,speed}（wave hop boil：出た後も字が動き続ける）, curve{type(arc circle wave path),amt,r,d,speed,fill}（線に沿わせる。fill で一周うめる）
- shape：shape(rect ellipse polygon star burst line arrow ring arc path check cross heart bubble blob wave triangle plus pin bolt cloud scribble underline circleMark leaf drop moon hill quarter), w, h, r, n, inner, fill(null で塗らない), stroke{color,w,dash}, trim{from,to}, repeat{n,dx,dy,rot,scale,fade,gap,cols,radial}, d+vb(path), morph{to:["star","heart"],at,hold,dur,loop,colors}（別の形に変わる）
- gen（動く背景）：gen(linear radial mesh silk rays stripes dots grid floor waves topo metaball caustic bokeh rings checker paper leak smoke speed scales terrazzo sky print tunnel ribbons steam), colors, speed, scale0, angle, p1, p2, p3。w,h を省くと全面。steam（湯気）は w,h を必ず書き、blend:"screen"、colors["#000000",左の光,右の光]、p1=足もとの幅 p2=濃さ p3=乱れ
- particles：kind(confetti dust snow sparks burst petals bubbles stars shards rain embers), colors, n, size, speed。embers は1回だけ飛び散る火の粉（blend:"add"）
- swarm（粒が集まって文字や形になる）：to["言葉", {"text":"名前","color":"$a"}, {"shape":"heart"}, {"src":素材id,"ink":true}]（順に組み替わる）, n(粒の数 100〜6000。標準2200), w, h, colors, at(集まり始め), dur(集まる長さ), hold(形を保つ長さ), dot(round square line), beat(拍でふくらむ), scatter(終わりに散る)
- chart：kind(bar hbar line area ring progress dots radar gauge stack picto scatter bubble combo heat funnel gantt treemap), data[{label,value,hi, v2(比べる値・大きさ), parts[…](stack heat), x,y(scatter bubble), from,to(gantt)}], series[…](系列や目盛りの名前), max, w, h, unit, hi, color, ink, fsize
- solid（本物の3D）：kind(text sphere torus box knot coin blob ribbon gem cylinder cone capsule stack svg spring grid pill cluster), text, mat(matte gloss chrome gold glass satin toon clay holo), colors, w, h, size, tx, ty, tz, turn{y}, light
- image：src(素材id), w, h, r, fit, kb[1,1.14], frame(none browser phone tablet polaroid card film), speed(動画の速さ。キーを打つと途中で遅く・止められる), relief{map(奥行きの絵の素材id。R=奥行き・白が手前 G=動かす所 B=つや), x,y(視点のずれ px), amb(もとの明るさ), lights[{x,y,z,amt,color,gloss,size}](3つまで。位置は0〜1), bump, stir{type:"flow"か"sway"か"ripple",amt,speed,angle,size}, blur, focus}（1枚の写真に、奥行き・光・ゆれを付ける。奥行きの絵が無い時は使わない）
- viz（音の波形）：kind(bars mirror wave circle dots blocks), w, h, n, color
- adjust：下の全部に fx をかける
場面：cam{x,y,zoom,rot,hand,beat,shake[{at,amt,dur}], dof(奥行きのぼけ 0〜1), focus(ピントの合う depth), dolly(めまいのような寄り)}、step(場面全体のコマ打ち。1秒のコマ数)
奥行きのカメラ：cam に z(前へ進む px), yaw(横へ回り込む度), pitch(見下ろす度), lens(mm 標準40。小さいほど遠近が強い), horizon(水平線の高さ 0〜1) のどれかを書くと、その場面は本物の遠近で描かれる。レイヤーの z(px。正で奥、負で手前) で前後に離す。z だけなら、カメラが動く前の見た目は変わらない。lie("floor" "ceil" "left" "right") で床や壁に寝かせる。場面の air{color,amt,from,to} で奥をかすませる。文字を読ませる間は yaw・pitch を5度以内に収める。ふつうは自分で書かず、台本の "shot" に任せる
fx：blur dirBlur zoomBlur glow shadow rgbShift glitch grain halftone riso roughen displace wave pixelate adjust duotone tint vignette scanlines posterize lens sweep paper outline mirror echo goo（amt が強さ）
動き方：linear inOut outCubic outExpo inOutQuint outBack spring outElastic outBounce snap hold、または [x1,y1,x2,y2]
後に書いたレイヤーほど手前に出る。

## 番号で頼まれた時（参考例集 Motion Prompt の番号）
${moveLayers()}`;
