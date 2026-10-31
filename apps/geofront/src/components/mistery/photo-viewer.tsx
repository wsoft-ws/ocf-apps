import type { ReactNode } from "react";

import { usePanZoom } from "./use-pan-zoom";
import { ZoomControls } from "./zoom-controls";
import { ViewerArt, type ViewerItem } from "./record-art";

const VIEWER_TITLES: Record<ViewerItem, string> = {
  cam: "防犯カメラ 4F-02",
  weight: "重さセンサー",
  scratch: "ケースの内側",
  post: "書き置き",
};

/** 記録の写真・グラフを全画面で拡大して見る */
export function PhotoViewer({ item, people, onClose }: { item: ViewerItem; people?: number; onClose: () => void }) {
  const { viewportRef, contentRef, zoom, zoomBy } = usePanZoom();

  return (
    <div role="dialog" aria-label="画像の拡大" className="viewer">
      <div className="viewer__head">
        <span className="viewer__title">{VIEWER_TITLES[item]}</span>
        <button type="button" className="sheet__close sheet__close--dark" onClick={onClose}>
          閉じる
        </button>
      </div>
      <div ref={viewportRef} className="pan-viewport viewer__viewport">
        <div ref={contentRef} className="pan-content">
          <ViewerArt item={item} people={people} />
        </div>
      </div>
      <ZoomControls zoom={zoom} zoomBy={zoomBy} dark />
      <span className="viewer__caption">ドラッグで移動・2本指でつまんで拡大・ダブルタップで切り替え</span>
    </div>
  );
}

/** 記録の中の、タップで拡大できる写真 */
export function ZoomableArt({ label, onOpen, children }: { label: string; onOpen: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} className="zoomable" onClick={onOpen}>
      {children}
      <span className="zoomable__badge">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </svg>
        タップで拡大
      </span>
    </button>
  );
}
