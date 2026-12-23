import { val } from "./ease";
import type { ActorLayer, Project } from "./types";

/** 人物の一覧。描く部品（three）を読まずに使えるよう、別にしてある */
/** 人物を描く箱の大きさ（身長に対する比）と、足もとの高さ（箱の上から） */
export const ACT_W = 1.8, ACT_H = 1.5, ACT_FOOT = 0.94;
export const actorBox = (l: ActorLayer, t: number, p: Project): { w: number; h: number } => { const s = val(l.size, t, Math.min(p.w, p.h) * 0.62); return { w: s * (ACT_W + (l.crowd ? l.crowd.w ?? 3 : 0)), h: s * ACT_H }; };

export const WHO = ["man", "woman", "suit", "office", "girl", "boy", "worker", "elder"] as const;
export const PROPS = ["none", "phone", "umbrella", "bag", "mic", "cup", "lantern", "book", "flower", "sign"] as const;
export const LOOKS = ["flat", "shade", "line", "clay", "grain"] as const;
export const FEELS = ["calm", "smile", "joy", "sad", "surprise", "closed", "talk", "sing", "none"] as const;
/** 動きの名前。人物データの中身と同じ並び（テストで突き合わせる） */
export const ACTS: Record<string, string> = {
  stand: "立つ", talk: "立って話す", walk: "歩く", stroll: "ゆったり歩く", jog: "小走り", run: "全力で走る", sit: "座る", sittalk: "座って話す", sitget: "腰かける", standup: "立ち上がる", folded: "腕組み", rail: "手すりにもたれる", phone: "電話する", text: "スマホを見る", drink: "飲む", nod: "うなずく", shake: "首を振る", hail: "手を振る", present: "手で示す", bow: "おじぎ", lookup: "見上げる", think: "考える", clap: "拍手", cheer: "ばんざいで喜ぶ", stretch: "伸びをする", umbrella: "傘をさして立つ", lantern: "灯りをかざす", carry: "抱えて歩く", push: "押す", pick: "机の物を取る", touch: "手をのばして触る", kneelfix: "しゃがんで直す", crouch: "しゃがむ", sitphone: "座ってスマホ", sitdown: "座ってうなだれる", sitsleep: "座って眠る", sitwindow: "座って窓を見る", type: "座って打ち込む", drive: "運転する", getup: "寝た姿から起きる", throw: "投げる", punch: "突く", roll: "前転", leapup: "跳び上がる", air: "宙にいる", land: "着地する", slide: "滑り込む", swim: "泳ぐ", water: "水やり", harvest: "収穫する",
  dance: "踊る", sway: "ゆれて踊る", jumpdance: "跳ねて踊る", disco: "指さしダンス", stepclap: "左右に踏んで手拍子", wave: "両手を左右に振る", twist: "腰をひねる踊り", pump: "こぶしを突き上げる", arms: "腕を決める踊り", sing: "歌う（マイク）"
};
