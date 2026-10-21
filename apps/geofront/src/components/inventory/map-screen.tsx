import { useEffect, useRef, useState } from "react";

import { ROOM_NAMES, ROOM_SCENE, WINDOWLESS_ROOMS, roomNumber } from "../../data/inventory";
import { AppTabs, AppWindow } from "../app-window";
import { INVENTORY_TABS } from "../tabs";
import { Screen, ScreenBar } from "../screen";
import { BuildingArt } from "./ground-art";

const FLOORS = [1, 2, 3, 4];
const WALK_MS = 2200;

type Room = { no: string; name: string; window: boolean };

/** 1〜4Fの見取り図。部屋を選んで「この部屋へ」で移動演出と情景描写を出す */
export function MapScreen() {
  const [floor, setFloor] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [visit, setVisit] = useState<"none" | "walking" | "arrived">("none");

  const rooms: Room[] = ROOM_NAMES.map((name, i) => ({
    no: roomNumber(floor, i),
    name,
    window: !WINDOWLESS_ROOMS[floor].includes(i),
  }));
  const room = rooms.find((r) => r.no === selected);

  useEffect(() => {
    if (visit !== "walking") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setVisit("arrived"), reduced ? 0 : WALK_MS);
    return () => window.clearTimeout(timer);
  }, [visit]);

  function pickFloor(n: number) {
    setFloor(n);
    setSelected(null);
  }

  return (
    <Screen
      headHeight={210}
      overlap={30}
      art={<BuildingArt floor={floor} />}
      overlay={
        room &&
        visit !== "none" && <RoomVisit room={room} arrived={visit === "arrived"} onClose={() => setVisit("none")} />
      }
      head={
        <>
          <ScreenBar solid />
          <h1 className="screen-heading">見取り図</h1>
          <span className="screen-count screen-count--sub">{floor}F</span>
        </>
      }
    >
      <AppWindow title="見取り図.app">
        <div className="floor-tabs" role="group" aria-label="階をえらぶ">
          {FLOORS.map((n) => (
            <button
              key={n}
              type="button"
              className="floor-tab"
              aria-label={`${n}階`}
              aria-pressed={n === floor}
              onClick={() => pickFloor(n)}
            >
              {n}F
            </button>
          ))}
        </div>

        <div className="floor-plan">
          <RoomRow rooms={rooms.slice(0, 5)} side="top" selected={selected} onPick={setSelected} />
          <div className="floor-plan__hall">廊下</div>
          <RoomRow rooms={rooms.slice(5)} side="bottom" selected={selected} onPick={setSelected} />
          <div className="floor-plan__legend">
            <span>
              <span className="legend-window" />窓
            </span>
            <span>
              <span className="legend-selected" />
              選んだ部屋
            </span>
          </div>
        </div>

        <div className="room-picker">
          <span className="room-picker__text">
            <span className="room-picker__no">{room?.no ?? "—"}</span>
            <span className="room-picker__name">{room?.name ?? "部屋をタップして選ぶ"}</span>
          </span>
          <button
            type="button"
            className="go-button"
            disabled={!room}
            onClick={() => setVisit("walking")}
          >
            この部屋へ
          </button>
        </div>
      </AppWindow>
      <AppTabs label="在庫管理端末" tabs={INVENTORY_TABS} />
    </Screen>
  );
}

function RoomRow({
  rooms,
  side,
  selected,
  onPick,
}: {
  rooms: Room[];
  side: "top" | "bottom";
  selected: string | null;
  onPick: (no: string) => void;
}) {
  return (
    <div className="room-row">
      {rooms.map((r) => (
        <button
          key={r.no}
          type="button"
          className="room"
          data-window={r.window ? side : undefined}
          aria-pressed={r.no === selected}
          aria-label={`${r.no} ${r.name}${r.window ? "（窓あり）" : ""}`}
          onClick={() => onPick(r.no)}
        >
          <span className="room__no">{r.no}</span>
          <span className="room__name">{r.name}</span>
        </button>
      ))}
    </div>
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
          <span className="room-visit__name">{room.name}</span>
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
