import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { useMisteryProgress } from "../../lib/mistery-progress";
import { useGroupSize } from "../../lib/team";
import { ItemIcon, PostDrawing } from "./item-icons";
import { MisteryScreen } from "./mistery-screen";
import { PhotoViewer } from "./photo-viewer";

const ITEMS = [
  { no: 2, name: "凧糸 2本", note: "80cm・色違い" },
  { no: 3, name: "隕石分析レポート", note: "表面の模様（星図）と方位コード。田中の付箋つき" },
  { no: 4, name: "透明フィルム1", note: "宇宙人のメモ（線と絵だけ。字はない）" },
  { no: 5, name: "透明フィルム2", note: "写しA・B・C（3枚の円）" },
] as const;

/** 受付で渡したクリアファイルの中身。翌朝には書き置きの写真が加わる */
export function ItemsScreen() {
  const progress = useMisteryProgress();
  const people = useGroupSize();
  const [noteOpen, setNoteOpen] = useState(false);

  return (
    <MisteryScreen
      heading="遺留品"
      title="遺留品.app"
      tab="items"
      flush
      overlay={noteOpen && <PhotoViewer item="post" people={people} onClose={() => setNoteOpen(false)} />}
    >
      <div className="mistery-body">
        <span className="mistery-lead">受付で渡したクリアファイルの中身です。チャットで「No.4」と言われたら、手元のこれ。</span>
        <Link to="/mistery/map" className="item-row">
          <span className="item-row__icon">
            <ItemIcon no={1} size={46} />
          </span>
          <span className="item-row__main">
            <span className="item-row__no">No.1</span>
            <span className="item-row__name">館内図</span>
            <span className="item-row__note">
              表：切り込み・点検シール／裏：開設記念フェスタのポスター
              <br />
              <b className="item-row__link">タップで館内図をひらく</b>
            </span>
          </span>
          <span className="item-row__arrow">›</span>
        </Link>
        {ITEMS.map((item) => (
          <div key={item.no} className="item-row">
            <span className="item-row__icon">
              <ItemIcon no={item.no} size={46} />
            </span>
            <span className="item-row__main">
              <span className="item-row__no">No.{item.no}</span>
              <span className="item-row__name">{item.name}</span>
              <span className="item-row__note">{item.note}</span>
            </span>
          </div>
        ))}
        {progress.stage >= 7 && (
          <button type="button" className="item-row item-row--zoom" onClick={() => setNoteOpen(true)}>
            <span className="item-row__icon item-row__icon--photo">
              <PostDrawing people={people} width={54} height={35} />
            </span>
            <span className="item-row__main">
              <span className="item-row__no item-row__no--photo">写真</span>
              <span className="item-row__name">書き置き</span>
              <span className="item-row__note">返されたゴールデンレコードの上に</span>
            </span>
          </button>
        )}
      </div>
    </MisteryScreen>
  );
}
