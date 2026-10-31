import { getRouteApi, Link, Navigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import { RECORDS, type RecordKey } from "../../data/mistery";
import { markOpened, unlockedRecords, useMisteryProgress, useProgressReady } from "../../lib/mistery-progress";
import { useGroupSize } from "../../lib/team";
import { MisteryScreen } from "./mistery-screen";
import { PostDrawing } from "./item-icons";
import { PhotoViewer, ZoomableArt } from "./photo-viewer";
import { CameraFrame, CaseDiagram, ScratchesPhoto, WeightGraph, type ViewerItem } from "./record-art";

const route = getRouteApi("/_stage/mistery/records/$record");

/** 記録の詳細。開いたものはNEWが消える */
export function RecordScreen() {
  const record = route.useLoaderData();
  const progress = useMisteryProgress();
  const ready = useProgressReady();
  const [viewer, setViewer] = useState<ViewerItem | null>(null);
  const people = useGroupSize();
  const unlocked = unlockedRecords(progress).includes(record);

  useEffect(() => {
    if (unlocked) markOpened(record);
  }, [record, unlocked]);

  // まだ答えていない記録は開けない
  if (ready && !unlocked) return <Navigate to="/mistery/records" replace />;

  return (
    <MisteryScreen
      heading="記録"
      title="記録.app"
      tab="records"
      flush
      overlay={viewer && <PhotoViewer item={viewer} people={people} onClose={() => setViewer(null)} />}
    >
      {/* 記録を切り替えたら先頭から読めるよう、記録ごとにスクロール位置を作り直す */}
      <div key={record} className="mistery-body">
        <Link to="/mistery/records" className="pill-back">
          ‹ 記録一覧
        </Link>
        <span className="record__heading">
          <span className="record__room">{RECORDS[record].room}</span>
          <span className="record__title">{RECORDS[record].title}</span>
        </span>
        <RecordBody record={record} people={people} onZoom={setViewer} />
      </div>
    </MisteryScreen>
  );
}

function RecordBody({
  record,
  people,
  onZoom,
}: {
  record: RecordKey;
  people: number;
  onZoom: (item: ViewerItem) => void;
}) {
  switch (record) {
    case "box":
      return (
        <>
          <p className="record__text">どれも先週、保管庫のあちこちで拾ったもの。</p>
          <Panel label="保管していた遺留品（いまは受付で渡したファイルの中）">
            <span className="record__list">
              No.1 館内図
              <br />
              No.2 凧糸 2本
              <br />
              No.3 隕石分析レポート
              <br />
              No.4 透明フィルム1
              <br />
              No.5 透明フィルム2
            </span>
          </Panel>
          <div className="sticky-note">
            <span className="sticky-note__label">No.3 に貼ってあったメモ</span>
            遺留品の透明な紙の模様と似てたので、一緒に入れておきます。
            <span className="sticky-note__sign">— 田中</span>
          </div>
        </>
      );
    case "mon":
      return (
        <>
          <Panel label="在庫管理部の端末｜深夜のアクセス記録">
            <LogTable
              head={["時刻", "開いた在庫", "操作"]}
              rows={[
                ["01:12", "音楽用レコード", "表面の画像を最大まで拡大。試聴データは開いていない"],
                ["01:15", "映像ディスク", "画像を開いて、すぐ閉じた"],
                ["01:21", "OCF創立記念メダル", "表面の画像を最大まで拡大"],
                ["01:26", "展示用レコード", "表面の画像を最大まで拡大。試聴データは開いていない"],
                ["01:30", "レコードの箱", "説明が書いてある面の画像を拡大"],
              ]}
            />
          </Panel>
          <p className="record__aside">ログインなしで端末が動いている。画面に残った指の跡は、いつも小さな丸が3つだけ。</p>
        </>
      );
    case "wed":
      return (
        <>
          <Panel label="コレクション保管室｜入室記録">
            <LogTable
              head={["時刻", "種類", "内容"]}
              rows={[
                ["00:48", "入室", "扉が開く"],
                ["00:52", "持ち出し", "記念メダル"],
                ["00:55", "持ち出し", "音楽用レコード"],
                ["翌朝", "返却", "2点とも棚に戻っている"],
              ]}
            />
          </Panel>
          <Panel label="在庫タグの裏">
            <p className="record__text">
              透明な紙が2枚。どちらにも×印。
              <br />
              <span className="record__ref">→ 遺留品 No.5 の写しA・B</span>
            </p>
          </Panel>
          <p className="record__aside">
            扉はIDカードなしで開いた。その間だけ、室温が3℃下がっている。床には、靴ではない小さな丸い跡が点々と残っていた。
          </p>
        </>
      );
    case "fri":
      return (
        <>
          <Panel label="大型ポート｜展示ケースの開閉記録">
            <LogTable
              head={["時刻", "種類", "内容"]}
              rows={[
                ["01:02", "開", "ゴールデンレコード（複製）の展示ケース"],
                ["01:09", "閉", "同じケース"],
              ]}
            />
          </Panel>
          <Panel label="展示ケースの裏">
            <p className="record__text">
              透明な紙が1枚（○印）と、メモが1枚。
              <br />
              <span className="record__ref">→ 遺留品 No.5 の写しC、No.4</span>
            </p>
          </Panel>
          <div className="exhibit-panel">
            <span className="exhibit-panel__label">解説パネル</span>
            <span className="exhibit-panel__title">ゴールデンレコード（複製）</span>
            <p className="exhibit-panel__text">
              1977年、探査機ボイジャーに載せて宇宙へ送り出された金色のレコード。地球の音や画像が記録されている。
              <br />
              言葉の通じない相手にも読めるよう、ジャケットの数はすべて長い線＝1、短い線＝0
              の2進数で、左（または線の先）から読むように書かれている。
              <br />
              ジャケットの左下の図は、中心から伸びる線で、規則正しく光る星（パルサー）の方向と距離を表している。線の先の刻みが示す数は、どのパルサーかを示す目印。
              <br />
              図の中心は、私たちの太陽系、つまり地球の場所である。
              <br />
              この図を読めば、宇宙のどこからでも地球を見つけられる。
            </p>
          </div>
          <Panel label="防犯カメラ 4F-02">
            <ZoomableArt label="防犯カメラの映像を拡大" onOpen={() => onZoom("cam")}>
              <CameraFrame />
            </ZoomableArt>
          </Panel>
          <p className="record__aside">防犯カメラの映像に、ひざより低い位置を横切る白っぽい影が1コマだけ。</p>
        </>
      );
    case "s101":
      return (
        <>
          <Panel label="検疫室｜入室記録">
            <LogTable
              head={["日時", "入室者", "記録"]}
              rows={[
                ["月 01:03", "なし", "隕石の保管ケースが内側から開く"],
                ["水 00:58", "なし", "隕石の保管ケースが内側から開く"],
                ["金 01:01", "なし", "隕石の保管ケースが内側から開く"],
              ]}
            />
          </Panel>
          <Panel label="保管ケースの重さセンサー">
            <ZoomableArt label="重さのグラフを拡大" onOpen={() => onZoom("weight")}>
              <WeightGraph />
            </ZoomableArt>
          </Panel>
          <Panel label="ケースの内側の写真">
            <CaseDiagram />
            <ZoomableArt label="ケースの内側の写真を拡大" onOpen={() => onZoom("scratch")}>
              <ScratchesPhoto rounded />
            </ZoomableArt>
            <span className="record__caption">金属の壁に、長い傷と短い傷が並んでいる。</span>
          </Panel>
        </>
      );
    case "post":
      return (
        <>
          <p className="record__text">空になったケースの横、返されたゴールデンレコードの上に載っていた。</p>
          <Panel label="書き置き（写真）">
            <ZoomableArt label="書き置きを拡大" onOpen={() => onZoom("post")}>
              <span className="post-photo">
                <PostDrawing people={people} />
              </span>
            </ZoomableArt>
          </Panel>
        </>
      );
  }
}

function Panel({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="record-panel">
      <span className="record-panel__label">{label}</span>
      {children}
    </div>
  );
}

function LogTable({ head, rows }: { head: [string, string, string]; rows: [string, string, string][] }) {
  return (
    <table className="log-table">
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([time, a, b]) => (
          <tr key={time + a}>
            <td className="log-table__time">{time}</td>
            <td>{a}</td>
            <td>{b}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
