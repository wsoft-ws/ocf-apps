import { useEffect, useRef, useState } from "react";

import { FLOOR_ORDER, FLOOR_PLANS, floorLabel, type FloorKey, type Room } from "../../data/floor-map";
import { ROOM_SCENE } from "../../data/inventory";
import { AppTabs, AppWindow } from "../app-window";
import { Screen, ScreenBar } from "../screen";
import { INVENTORY_TABS } from "../tabs";
import { FloorDrawing } from "./floor-drawing";
import { BuildingArt } from "./ground-art";

const WALK_MS = 2200;
/** 図面がこれより広い階は、横スクロールできることを案内する */
const SCROLL_HINT_WIDTH = 309;

/** SITE-24の見取り図(B1〜5F)。部屋を選んで「この部屋へ」で移動演出と情景描写を出す */
export function MapScreen() {
  const [floor, setFloor] = useState<FloorKey>("1");
  const [selected, setSelected] = useState<string | null>(null);
  const [visit, setVisit] = useState<"none" | "walking" | "arrived">("none");

  const plan = FLOOR_PLANS[floor];
  const room = plan.rooms.find((r) => r.no === selected);

  useEffect(() => {
    if (visit !== "walking") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setVisit("arrived"), reduced ? 0 : WALK_MS);
    return () => window.clearTimeout(timer);
  }, [visit]);

  function pickFloor(key: FloorKey) {
    setFloor(key);
    setSelected(null);
  }

  return (
    <Screen
      headHeight={250}
      overlap={30}
      art={<BuildingArt floor={floor} />}
      overlay={
        room &&
        visit !== "none" && <RoomVisit room={room} arrived={visit === "arrived"} onClose={() => setVisit("none")} />
      }
      head={
        <>
          <ScreenBar solid />
          <span className="map-title">
            <h1 className="screen-heading">見取り図</h1>
            <span className="site-tag">SITE-24</span>
          </span>
          <span className="screen-count screen-count--sub">{floorLabel(floor)}</span>
        </>
      }
    >
      <AppWindow title="見取り図.app">
        <div className="floor-tabs" role="group" aria-label="階をえらぶ">
          {FLOOR_ORDER.map((key) => (
            <button
              key={key}
              type="button"
              className="floor-tab"
              aria-label={`${key === "B1" ? "地下1" : key}階`}
              aria-pressed={key === floor}
              onClick={() => pickFloor(key)}
            >
              {key === "B1" ? "B1" : `${key}F`}
            </button>
          ))}
        </div>

        <div className="floor-plan">
          <div className="floor-plan__scroll">
            <div className="floor-plan__canvas" style={{ width: plan.w, height: plan.h }}>
              <FloorDrawing floor={floor} />
              {plan.rooms.map((r) => (
                <RoomButton key={r.no} room={r} selected={r.no === selected} onPick={setSelected} />
              ))}
            </div>
          </div>
          {plan.w > SCROLL_HINT_WIDTH && <p className="floor-plan__hint">← 左右にスワイプして図面を動かせます →</p>}
          {plan.note && <p className="floor-plan__note">{plan.note}</p>}
          <div className="floor-plan__footer">
            <span>OCF EARTH BASE · SITE-24 “SAGITTARIUS”</span>
            <span>{floorLabel(floor)} · V1.0.0</span>
          </div>
        </div>

        <div className="room-picker">
          <span className="room-picker__text">
            <span className="room-picker__no">{room?.no ?? "—"}</span>
            <span className="room-picker__name">{room ? room.name || "名称なし" : "部屋をタップして選ぶ"}</span>
          </span>
          <button type="button" className="go-button" disabled={!room} onClick={() => setVisit("walking")}>
            この部屋へ
          </button>
        </div>
      </AppWindow>
      <AppTabs label="在庫管理端末" tabs={INVENTORY_TABS} />
    </Screen>
  );
}

/** 図面の上に重ねる部屋のボタン。狭い部屋では名前や番号の頭を省く */
function RoomButton({ room, selected, onPick }: { room: Room; selected: boolean; onPick: (no: string) => void }) {
  const charsPerLine = Math.max(1, Math.floor((room.w - 4) / 8.5));
  const maxLines = Math.max(1, Math.floor((room.h - 14) / 10));
  const showName =
    room.name !== "" &&
    room.h >= 26 &&
    Math.ceil(room.name.length / charsPerLine) <= maxLines &&
    !(room.name.endsWith("ポート") && room.w < 45);

  return (
    <button
      type="button"
      className="floor-room"
      style={{ left: room.x, top: room.y, width: room.w, height: room.h }}
      aria-pressed={selected}
      aria-label={`${room.no} ${room.name || "名称なし"}`}
      onClick={() => onPick(room.no)}
    >
      <span className="floor-room__no">{room.w < 22 ? room.no.slice(1) : room.no}</span>
      {showName && <span className="floor-room__name">{room.name}</span>}
    </button>
  );
}

/** 部屋へ向かう演出。廊下を歩く絵のあと情景描写を出す */
function RoomVisit({
  room,
  arrived,
  onClose,
}: {
  room: Room;
  arrived: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (arrived) backRef.current?.focus();
    else dialogRef.current?.focus();
  }, [arrived]);

  return (
    <div ref={dialogRef} className="room-visit" role="dialog" aria-modal="true" aria-label={`${room.no}へ移動`} tabIndex={-1}>
      <div className="room-visit__scene">
        <svg viewBox="0 0 390 470" aria-hidden="true">
          <rect width="390" height="470" fill="#3E3A3C" />
          <polygon points="0,0 390,0 250,170 140,170" fill="#4A4547" />
          <polygon points="0,470 390,470 250,290 140,290" fill="#5E5456" />
          <polygon points="0,0 140,170 140,290 0,470" fill="#433E40" />
          <polygon points="390,0 250,170 250,290 390,470" fill="#433E40" />
          <rect x="140" y="170" width="110" height="120" fill="#2E2A2B" />
          <rect x="166" y="196" width="58" height="94" fill="#6A6264" />
          <rect x="166" y="286" width="58" height="4" fill="#E8742A" />
          <rect x="214" y="240" width="4" height="8" fill="#F2C89B" />
          <rect x="186" y="176" width="18" height="10" rx="2" fill="#F2C89B" />
        </svg>
        <div className="room-visit__head">
          <span className="room-visit__status">部屋へ向かっています</span>
          <span className="room-visit__no">{room.no}</span>
          <span className="room-visit__name">{room.name || "名称なし"}</span>
        </div>
      </div>
      <section className="room-visit__card" aria-label="記録">
        <div className="app-window__titlebar">
          <span className="app-window__rule" />
          <h2 className="app-window__title">記録</h2>
          <span className="app-window__rule" />
        </div>
        <div className="room-visit__body" aria-live="polite">
          {arrived ? (
            <div className="room-visit__arrived">
              <p className="room-visit__scene-text">{ROOM_SCENE}</p>
              <button ref={backRef} type="button" className="go-button" onClick={onClose}>
                見取り図に戻る
              </button>
            </div>
          ) : (
            <span className="hint">廊下を歩いている……</span>
          )}
        </div>
      </section>
    </div>
  );
}
