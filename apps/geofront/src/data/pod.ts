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
export type DebrisCategory = "kizai" | "soubi" | "seikatsu" | "fushigi";

export const DEBRIS_CATEGORIES: { id: DebrisCategory | "all"; label: string }[] = [
  { id: "all", label: "すべて" },
  { id: "kizai", label: "機材" },
  { id: "soubi", label: "装備" },
  { id: "seikatsu", label: "生活" },
  { id: "fushigi", label: "ふしぎ" },
];

export type Debris = {
  no: string;
  category: DebrisCategory;
  /** 回収済みのものだけ持つ。ないものは未発見 */
  found?: {
    name: string;
    icon: DebrisIcon;
    tone: "pale" | "warm" | "mid" | "dark";
    /** レア度(1〜3) */
    rarity: 1 | 2 | 3;
    note: string;
    mission: string;
    /** 回収した日(MM.DD)。省くと当日 */
    date?: string;
    time: string;
  };
};

// TODO: プレイ結果と連携したら回収状況を差し替える。今はデザインの値
export const COLLECTION: Debris[] = [
  {
    no: "01",
    category: "kizai",
    found: { name: "宇宙望遠鏡", icon: "telescope", tone: "pale", rarity: 2, note: "古い観測機。レンズは割れていない。", mission: "M-02 デブリ帯の清掃", time: "13:12" },
  },
  {
    no: "04",
    category: "kizai",
    found: { name: "キセノンエンジン", icon: "engine", tone: "warm", rarity: 2, note: "触るとまだ少し温かい。", mission: "M-03 推進器の残骸", time: "13:20" },
  },
  { no: "05", category: "kizai" },
  {
    no: "09",
    category: "soubi",
    found: { name: "宇宙服", icon: "suit", tone: "mid", rarity: 1, note: "サイズはL。袖に焦げあと。", mission: "M-01 はじめての回収", time: "13:05" },
  },
  {
    no: "10",
    category: "soubi",
    found: { name: "宇宙ヘルメット", icon: "helmet", tone: "mid", rarity: 1, note: "バイザーに小さなひび。", mission: "M-01 はじめての回収", time: "13:06" },
  },
  {
    no: "12",
    category: "fushigi",
    found: {
      name: "円盤",
      icon: "disc",
      tone: "dark",
      rarity: 3,
      note: "同心円の溝と、読めない記号。どこの星のやつ？",
      mission: "M-04 未登録の漂流物",
      date: "10.29",
      time: "13:31",
    },
  },
  {
    no: "20",
    category: "seikatsu",
    found: { name: "保温シート", icon: "sheet", tone: "warm", rarity: 1, note: "たたむと手のひらサイズ。", mission: "M-02 デブリ帯の清掃", time: "13:14" },
  },
  { no: "21", category: "seikatsu" },
  { no: "37", category: "fushigi" },
];
