// 謎解き側(在庫管理部)の画面に出す内容。謎の本文はデザインのものをそのまま使っている。

export const TODAY = "11.01";

// TODO: 在庫の件数は台帳データが全件そろったら台帳から数える。今はデザインの値。
export const MISSING_COUNT = 7;
export const CHECKED_TODAY = 128;

export const NOTICE = {
  title: "本日の業務連絡",
  no: "No.2150-1101",
  body: "いつもの棚卸し、今日もよろしくお願いします。保管庫の現物不一致が今月も複数件。通常業務と並行して、回収品の捜索にもご協力ください。",
};

export type HiveMember = "me" | "ogawa" | "tanaka" | "navis" | "saeki";

/** Hiveの会話。上から順に1件ずつ届く */
export const HIVE_MESSAGES: { from: HiveMember; who: string; short: string; text: string }[] = [
  {
    from: "me",
    who: "あなた",
    short: "あなた",
    text: "最近、保管庫の件どう思う？またいくつか棚が空いてて。何か知ってる人いる？",
  },
  {
    from: "ogawa",
    who: "整備担当・オガワ",
    short: "オガワ",
    text: "工具はちょいちょい減ってたけど、今回は円盤系だけ、妙にきっちり全部揃って消えてるんだよな。円盤のコレクション、確か何号室だったかな……",
  },
  {
    from: "tanaka",
    who: "古参バイト・タナカ",
    short: "タナカ",
    text: "夜勤の子から聞いたんだけど、倉庫の奥のほとんど使われてない部屋、なんか物音がするらしいよ。",
  },
  {
    from: "navis",
    who: "ナビス（自動応答）",
    short: "ナビス",
    text: "参考情報：直近の異常アクセスは、特定の分類に近い部屋で検出されています。分類コード PROP-07",
  },
  {
    from: "saeki",
    who: "清掃担当・サエキ",
    short: "サエキ",
    text: "あそこ、床に金属くずが落ちてるのよね。凧糸と変な模様のメモも落ちてたから、受付に預けといたわ。",
  },
];

export type LedgerIcon = "engine" | "helmet" | "disc-receiver" | "disc-recorder" | "sheet";

export type LedgerItem = {
  no: string;
  name: string;
  code: string;
  missing: boolean;
  icon: LedgerIcon;
  /** 台帳詳細。デザインがあるものだけ持つ */
  detail?: {
    lead: string;
    description: string;
    controlNo: string;
    recoveredAt: string;
    storage: string;
    checks: { date: string; result: string; missing?: boolean }[];
  };
};

// TODO: 全38件のうち、デザインにある5件だけ
export const LEDGER: LedgerItem[] = [
  { no: "04", name: "キセノンジェットエンジン", code: "PROP-07", missing: false, icon: "engine" },
  { no: "10", name: "宇宙ヘルメット", code: "SUIT-02", missing: false, icon: "helmet" },
  {
    no: "12",
    name: "円盤（通信受信盤）",
    code: "DISC-03",
    missing: true,
    icon: "disc-receiver",
    detail: {
      lead: "記録はあるのに、棚にない",
      description:
        "同心円の溝と、読めない記号が刻まれた金属の円盤。現場では「どこかの星のやつ」と呼ばれている。由来の調査は保留中。",
      controlNo: "OCF-E-2089",
      recoveredAt: "2149.08.14",
      storage: "[S◯◯◯]",
      checks: [
        { date: "10.28", result: "現物なし", missing: true },
        { date: "10.02", result: "保管を確認" },
      ],
    },
  },
  { no: "13", name: "円盤（記録装置）", code: "DISC-04", missing: true, icon: "disc-recorder" },
  { no: "20", name: "保温シート", code: "THRM-04", missing: true, icon: "sheet" },
];

/** 見取り図の部屋。上の5部屋と下の5部屋が廊下をはさんで並ぶ(配置はデザイン段階のダミー) */
export const ROOM_NAMES = [
  "第一保管室",
  "第二保管室",
  "資料室",
  "整備室",
  "事務室",
  "第三保管室",
  "倉庫",
  "会議室",
  "給湯室",
  "機材室",
];

/** 階ごとの、窓がない部屋(ROOM_NAMESの添字) */
export const WINDOWLESS_ROOMS: Record<number, number[]> = { 1: [2, 5, 6], 2: [0, 6, 8], 3: [3, 5], 4: [1, 7, 9] };

export function roomNumber(floor: number, index: number) {
  return `S${floor + 1}${String(index + 1).padStart(2, "0")}`;
}

// TODO: 部屋ごとの情景描写。今はデザインにある1つを全部屋で使っている。
export const ROOM_SCENE =
  "扉の前に立つと、かすかに埃っぽい匂いがした。長く人が出入りしていない証拠だ。なのに、床の隅には真新しい傷。";
