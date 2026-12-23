import type { Cast } from "../engine/types";
/**
 * チャットの Claude は、本人のパソコンの AivisSpeech に直接はつながらない。
 * 代わりに、ブラウザで開いた AivisSpeech 自身のページ（http://127.0.0.1:10101/docs）の中で動かす短い命令を作る。
 * 声は全部まとめて1つのファイルとしてダウンロードされ、それを voice --take で台本に入れる。
 */
export interface PageLine { text: string; who: number }
export const PAGE_URL = "http://127.0.0.1:10101/docs", TAKE_FILE = "hakudo_voice.json";
/** 声の番号が 0 の人物は、最初に見つかった声で読む */
export function pageScript(lines: PageLine[], cast: Cast[]): string {
  const C = cast.map((c) => ({ n: c.name, id: c.id || null, s: c.speed, i: c.inton, t: c.tempo, p: c.pitch })), J = (x: unknown) => JSON.stringify(x).replace(/[\u2028\u2029]/g, " ");
  return `(()=>{const L=${J(lines.map((l) => [l.who, l.text]))},C=${J(C)},S=window.hakudo={state:"作っています",done:0,all:L.length,voices:[]};(async()=>{const P=async(u,o)=>{const r=await fetch(u,o);if(!r.ok)throw new Error(u.split("?")[0]+" "+r.status);return r},V=(await(await P("/speakers")).json()).flatMap(s=>s.styles.filter(x=>!x.type||x.type=="talk").map(x=>({id:x.id,label:s.name+(x.name&&x.name!="ノーマル"?"（"+x.name+"）":"")})));S.voices=V.map(v=>v.id+" "+v.label);if(!V.length)throw new Error("声が1つも入っていません");const cast=C.map(c=>{const v=c.id===null?V[0]:V.find(v=>v.id===c.id);if(!v)throw new Error("声の番号 "+c.id+" がありません");return{...c,...v}}),out=[];for(const[w,t]of L){const c=cast[w],q=await(await P("/audio_query?text="+encodeURIComponent(t)+"&speaker="+c.id,{method:"POST"})).json();Object.assign(q,{speedScale:c.s,intonationScale:c.i,tempoDynamicsScale:c.t,pitchScale:c.p,prePhonemeLength:.05,postPhonemeLength:.1});const b=await(await P("/synthesis?speaker="+c.id,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(q)})).blob(),d=await new Promise(k=>{const f=new FileReader;f.onload=()=>k(f.result);f.readAsDataURL(b)});out.push({who:w,text:t,wav:d.slice(d.indexOf(",")+1)});S.done++}S.file=URL.createObjectURL(new Blob([JSON.stringify({hakudoVoice:1,cast:cast.map(c=>({name:c.n,id:c.id,label:c.label,speed:c.s,inton:c.i,tempo:c.t,pitch:c.p})),lines:out})],{type:"application/json"}));const a=document.createElement("a");a.href=S.file;a.download="${TAKE_FILE}";document.body.append(a);a.click();S.state="できました"})().catch(e=>{S.state="失敗："+e.message});return"始めました。hakudo.state を見てください"})()`;
}
export interface TakeFile { cast: Cast[]; lines: { who: number; text: string; wav: string }[] }
export function readTake(x: unknown): TakeFile {
  const o = x as { hakudoVoice?: number; cast?: unknown; lines?: unknown }; if (o?.hakudoVoice !== 1 || !Array.isArray(o.cast) || !Array.isArray(o.lines)) throw new Error("声のファイルではありません");
  return { cast: o.cast.map((c: Partial<Cast>) => ({ name: String(c.name ?? "語り"), id: Number(c.id) || 0, label: String(c.label ?? ""), speed: Number(c.speed) || 1, inton: Number(c.inton ?? 1), tempo: Number(c.tempo ?? 1), pitch: Number(c.pitch) || 0 })), lines: o.lines.map((l: { who?: unknown; text?: unknown; wav?: unknown }) => ({ who: Number(l.who), text: String(l.text ?? ""), wav: String(l.wav ?? "") })) };
}
