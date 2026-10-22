import type { StampKind } from "../../data/inventory";

const LABEL: Record<StampKind, string> = { missing: "現物なし", checked: "照合", received: "入庫", sent: "送付" };

/**
 * 台帳に押す判子。現物なしは赤い角印、それ以外は丸印(送付だけ軌道側の青)。
 * sizeは置き場所ごとの大きさ(sm: 照合のきろく / md: 台帳の一覧 / lg: 台帳詳細の見出し)
 */
export function Stamp({ kind, date, size }: { kind: StampKind; date: string; size: "sm" | "md" | "lg" }) {
  return (
    <span className="stamp" data-kind={kind} data-size={size}>
      <span className="stamp__label">{LABEL[kind]}</span>
      <span className="stamp__date">{date}</span>
    </span>
  );
}
