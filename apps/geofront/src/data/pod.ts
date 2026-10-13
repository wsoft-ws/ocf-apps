// シューティング側(人事部)の画面に出す内容。数値はデザインの値で、プレイ結果の連携は未実装。

export type MissionIcon = "star" | "scope" | "asteroid" | "elements" | "team";

export const MISSIONS: { id: string; icon: MissionIcon; title: string; note?: string; goal?: string }[] = [
  { id: "rookie", icon: "star", title: "一人前の隊員", note: "まずはここから", goal: "10,000+" },
  { id: "sniper", icon: "scope", title: "スナイパー", goal: "90%" },
  { id: "asteroid", icon: "asteroid", title: "小惑星の味方", note: "小惑星は撃たない" },
  { id: "elemental", icon: "elements", title: "エレメンタル・リーダー", note: "エレメンタリオを全部", goal: "5/5" },
  { id: "team", icon: "team", title: "チームプレイヤー", note: "チーム合計", goal: "200,000+" },
];

export const COLLECTION_TOTAL = 38;

export type DebrisIcon = "telescope" | "engine" | "suit" | "helmet" | "disc" | "sheet";

/** 図鑑に並べるデブリ。iconがないものは未発見 */
export const COLLECTION: { no: string; name?: string; note?: string; icon?: DebrisIcon; tone?: "pale" | "warm" | "mid" | "dark" }[] = [
  { no: "01", name: "宇宙望遠鏡", icon: "telescope", tone: "pale" },
  { no: "04", name: "キセノンエンジン", icon: "engine", tone: "warm" },
  { no: "05" },
  { no: "09", name: "宇宙服", icon: "suit", tone: "mid" },
  { no: "10", name: "宇宙ヘルメット", icon: "helmet", tone: "mid" },
  { no: "12", name: "円盤", note: "どこの星のやつ？", icon: "disc", tone: "dark" },
  { no: "20", name: "保温シート", icon: "sheet", tone: "warm" },
  { no: "40" },
];
