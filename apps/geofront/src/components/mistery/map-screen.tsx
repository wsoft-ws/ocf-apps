import { FLOOR_NOTES, FLOORS, type Floor } from "../../data/mistery";
import { setFloor, useMisteryProgress } from "../../lib/mistery-progress";
import floor1F from "./floors/1F.svg?raw";
import floor2F from "./floors/2F.svg?raw";
import floor3F from "./floors/3F.svg?raw";
import floor4F from "./floors/4F.svg?raw";
import floor5F from "./floors/5F.svg?raw";
import floorB1 from "./floors/B1.svg?raw";
import { MisteryScreen } from "./mistery-screen";
import { usePanZoom } from "./use-pan-zoom";
import { ZoomControls } from "./zoom-controls";

// 図面はデザインのSVGをそのまま使う(部屋名の文字もWebフォントで描くので<img>ではなくインラインで入れる)
const PLANS: Record<Floor, string> = {
  B1: floorB1,
  "1F": floor1F,
  "2F": floor2F,
  "3F": floor3F,
  "4F": floor4F,
  "5F": floor5F,
};

/** 館内図 B1〜5F。見るだけ(部屋を押しても記録は開かない) */
export function MapScreen() {
  const { floor } = useMisteryProgress();

  return (
    <MisteryScreen heading="館内図" title="館内図.app" tab="map" flush>
      <div className="floor-map">
        <div className="floor-map__tabs">
          {FLOORS.map((f) => (
            <button key={f} type="button" className="floor-map__tab" aria-pressed={f === floor} onClick={() => setFloor(f)}>
              {f}
            </button>
          ))}
        </div>
        {/* 階を切り替えたら拡大を戻す */}
        <FloorPlan key={floor} floor={floor} />
      </div>
    </MisteryScreen>
  );
}

function FloorPlan({ floor }: { floor: Floor }) {
  const { viewportRef, contentRef, zoom, zoomBy } = usePanZoom();

  return (
    <>
      <div ref={viewportRef} className="pan-viewport floor-map__viewport">
        <div ref={contentRef} className="pan-content">
          <div className="floor-map__plan" dangerouslySetInnerHTML={{ __html: PLANS[floor] }} />
        </div>
        <span className="floor-map__site">SITE-24 "SAGITTARIUS"</span>
      </div>
      <span className="floor-map__note">{FLOOR_NOTES[floor] ?? ""}</span>
      <ZoomControls zoom={zoom} zoomBy={zoomBy} />
    </>
  );
}
