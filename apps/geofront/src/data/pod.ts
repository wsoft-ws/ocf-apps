// シューティング側(人事部)の画面に出す内容。文言や絵の情報で、プレイ結果はmantleから読む。

export type MissionIcon = "star" | "scope" | "asteroid" | "elements" | "team";

export const MISSIONS: { id: string; icon: MissionIcon; title: string; note?: string; goal?: string }[] = [
  { id: "rookie", icon: "star", title: "一人前の隊員", note: "まずはここから", goal: "10,000+" },
  { id: "sniper", icon: "scope", title: "スナイパー", goal: "90%" },
  { id: "asteroid", icon: "asteroid", title: "小惑星の味方", note: "小惑星は撃たない" },
  { id: "elemental", icon: "elements", title: "エレメンタル・リーダー", note: "エレメンタリオを全部", goal: "5/5" },
  { id: "team", icon: "team", title: "チームプレイヤー", note: "チーム合計", goal: "200,000+" },
];

export type DebrisCategory = "kizai" | "kitai" | "soubi" | "kougu" | "fushigi";

export const DEBRIS_CATEGORIES: { id: DebrisCategory | "all"; label: string }[] = [
  { id: "all", label: "すべて" },
  { id: "kizai", label: "機材" },
  { id: "kitai", label: "機体" },
  { id: "soubi", label: "装備" },
  { id: "kougu", label: "工具" },
  { id: "fushigi", label: "ふしぎ" },
];

/** デブリの種類。mantleのコレクション(ゲームの結果のhits)の種類名と同じ */
export type DebrisIcon =
  | "antenna"
  | "battery"
  | "pod"
  | "supply"
  | "solar"
  | "xenon"
  | "suit"
  | "record"
  | "bolt"
  | "tire"
  | "arm"
  | "wrench"
  | "ratchet"
  | "hammer";

export type Debris = {
  no: string;
  icon: DebrisIcon;
  name: string;
  category: DebrisCategory;
  /** 絵の背景 */
  tone: "pale" | "warm" | "mid" | "dark";
  note: string;
  mission: string;
  /** 回収した日時(MM.DD HH:MM)。まだ見つけていなければ持たない。mantleの回収記録から付ける */
  foundAt?: string;
};

/** コレクションの全14種。並び順がNo.01〜14 */
export const COLLECTION: Debris[] = [
  { no: "01", icon: "antenna", name: "アンテナ", category: "kizai", tone: "pale", note: "まだ電波を拾おうとしている。", mission: "M-02 デブリ帯の清掃" },
  { no: "02", icon: "battery", name: "蓄電池", category: "kizai", tone: "warm", note: "残量わずか。ほんのり温かい。", mission: "M-02 デブリ帯の清掃" },
  { no: "03", icon: "pod", name: "脱出ポッド", category: "kitai", tone: "mid", note: "定員1名。ハッチは閉じたまま回収された。", mission: "M-03 漂流物の回収" },
  { no: "04", icon: "supply", name: "補給船", category: "kitai", tone: "pale", note: "積み荷のラベルは、読めないほど擦れている。", mission: "M-05 大型デブリの曳航" },
  { no: "05", icon: "solar", name: "ソーラーパネル", category: "kizai", tone: "pale", note: "片側だけ、きれいに磨かれている。", mission: "M-03 漂流物の回収" },
  { no: "06", icon: "xenon", name: "キセノンジェットエンジン", category: "kizai", tone: "warm", note: "触るとまだ少し温かい。", mission: "M-03 推進器の残骸" },
  { no: "07", icon: "suit", name: "宇宙服", category: "soubi", tone: "mid", note: "サイズはL。袖に焦げあと。", mission: "M-01 はじめての回収" },
  { no: "08", icon: "record", name: "ゴールデンレコード", category: "fushigi", tone: "dark", note: "同心円の溝と、読めない記号。どこの星のやつ？", mission: "M-04 未登録の漂流物" },
  { no: "09", icon: "bolt", name: "ボルト", category: "kougu", tone: "warm", note: "どこから外れたのかは不明。", mission: "M-01 はじめての回収" },
  { no: "10", icon: "tire", name: "タイヤ", category: "kizai", tone: "pale", note: "宇宙で何を走っていたんだろう。", mission: "M-02 デブリ帯の清掃" },
  { no: "11", icon: "arm", name: "ロボットアーム", category: "kizai", tone: "warm", note: "指が一本だけ曲がっている。", mission: "M-04 未登録の漂流物" },
  { no: "12", icon: "wrench", name: "レンチ", category: "kougu", tone: "pale", note: "OCFの刻印入り。誰かの落とし物？", mission: "M-02 デブリ帯の清掃" },
  { no: "13", icon: "ratchet", name: "ラチェット", category: "kougu", tone: "warm", note: "カチカチ鳴る。片方にしか回らない。", mission: "M-02 デブリ帯の清掃" },
  { no: "14", icon: "hammer", name: "ハンマー", category: "kougu", tone: "pale", note: "柄に手形のくぼみ。", mission: "M-04 未登録の漂流物" },
];

/** 開発中の画面確認用(?demo=full)。全14種を回収した場合の回収日時で、デザインの値 */
export const DEMO_FULL_FOUND_AT: Record<string, string> = {
  "01": "11.01 13:10",
  "02": "11.01 13:11",
  "03": "11.01 13:20",
  "04": "11.01 13:40",
  "05": "11.01 13:24",
  "06": "11.01 13:22",
  "07": "11.01 13:05",
  "08": "10.29 13:31",
  "09": "11.01 13:03",
  "10": "11.01 13:14",
  "11": "11.01 13:33",
  "12": "11.01 13:12",
  "13": "11.01 13:15",
  "14": "11.01 13:35",
};
