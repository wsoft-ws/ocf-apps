import { Link } from "@tanstack/react-router";

import { RECORDS } from "../../data/mistery";
import { recordTime, unlockedRecords, useMisteryProgress } from "../../lib/mistery-progress";
import { MisteryScreen } from "./mistery-screen";

/** 記録一覧。答えを入れると届く(新しい順) */
export function RecordsScreen() {
  const progress = useMisteryProgress();
  const records = unlockedRecords(progress);

  return (
    <MisteryScreen heading="記録" title="記録.app" tab="records" flush>
      <div className="mistery-body">
        <span className="mistery-lead">答えを入れると、ここに記録が届きます。新しい順。</span>
        {records.length === 0 && (
          <div className="empty-note">
            まだ記録はありません。
            <br />
            チャットで部長の話を聞こう。
          </div>
        )}
        {records
          .map((record, i) => ({ record, time: recordTime(progress, record, i) }))
          .reverse()
          .map(({ record, time }) => (
            <Link key={record} to="/mistery/records/$record" params={{ record }} className="record-row">
              <span className="record-row__time">
                {time}
                <span className="record-row__tick" />
              </span>
              <span className="record-row__main">
                <span className="record-row__title-row">
                  <span className="record-row__title">{RECORDS[record].title}</span>
                  {!progress.opened.includes(record) && <span className="new-badge">NEW</span>}
                </span>
                <span className="record-row__room">{RECORDS[record].room}</span>
              </span>
              <span className="record-row__arrow">›</span>
            </Link>
          ))}
      </div>
    </MisteryScreen>
  );
}
