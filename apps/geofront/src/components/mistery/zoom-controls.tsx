/** −・倍率・＋・全体 のボタン列 */
export function ZoomControls({ zoom, zoomBy, dark = false }: { zoom: number; zoomBy: (factor: number) => void; dark?: boolean }) {
  return (
    <div className="zoom-controls" data-dark={dark}>
      <button type="button" aria-label="縮小" className="zoom-controls__button zoom-controls__button--sign" onClick={() => zoomBy(1 / 1.5)}>
        −
      </button>
      <span className="zoom-controls__value">{Math.round(zoom * 100)}%</span>
      <button type="button" aria-label="拡大" className="zoom-controls__button zoom-controls__button--sign" onClick={() => zoomBy(1.5)}>
        ＋
      </button>
      <button type="button" className="zoom-controls__button" onClick={() => zoomBy(0)}>
        全体
      </button>
    </div>
  );
}
