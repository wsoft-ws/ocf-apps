import { useEffect, useRef, useState } from "react";

type View = { z: number; x: number; y: number };

const MIN_ZOOM = 1;
const MAX_ZOOM = 6;
const TAP_ZOOM = 2.5;

/** 中身が枠からはみ出しすぎないよう、ずらせる量を中身の大きさ+16pxまでにする */
function clamp(viewport: HTMLElement, content: HTMLElement, applied: number, v: View): View {
  const r = viewport.getBoundingClientRect();
  const kid = content.firstElementChild?.getBoundingClientRect();
  const cw = kid ? kid.width / applied : r.width;
  const ch = kid ? kid.height / applied : r.height;
  const mx = Math.max(0, (cw * v.z - r.width) / 2 + 16);
  const my = Math.max(0, (ch * v.z - r.height) / 2 + 16);
  return { z: v.z, x: Math.max(-mx, Math.min(mx, v.x)), y: Math.max(-my, Math.min(my, v.y)) };
}

/** 画面上の(cx, cy)を中心に倍率をnzにする */
function zoomAt(viewport: HTMLElement, v: View, nz: number, cx: number, cy: number): View {
  const r = viewport.getBoundingClientRect();
  const px = cx - (r.left + r.width / 2);
  const py = cy - (r.top + r.height / 2);
  const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nz));
  const k = z / v.z;
  return { z, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
}

/**
 * 館内図・写真の拡大表示。ドラッグで移動、ピンチ・ホイール・ダブルタップ(ダブルクリック)で拡大する。
 * 動かしている間は中身のtransformを直接書き換え、倍率の表示だけをstateで持つ。
 */
export function usePanZoom() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ z: 1, x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) return;

    const apply = (v: View) => {
      view.current = clamp(viewport, content, view.current.z, v);
      content.style.transform = `translate(${view.current.x}px, ${view.current.y}px) scale(${view.current.z})`;
    };
    const commit = () => setZoom(view.current.z);
    const toggle = (cx: number, cy: number) => {
      apply(view.current.z > 1.05 ? { z: 1, x: 0, y: 0 } : zoomAt(viewport, view.current, TAP_ZOOM, cx, cy));
      commit();
    };

    const pts = new Map<number, { x: number; y: number }>();
    let start: { v: View; pts: Map<number, { x: number; y: number }> } | null = null;
    let moved = 0;
    let lastTap = { t: 0, x: 0, y: 0 };
    let wheelTimer: number | undefined;

    const onDown = (e: PointerEvent) => {
      if (e.button) return;
      viewport.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      start = { v: view.current, pts: new Map(pts) };
      moved = 0;
      viewport.dataset.grabbing = "true";
    };
    const onMove = (e: PointerEvent) => {
      if (!pts.has(e.pointerId) || !start) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const ids = [...pts.keys()];
      if (ids.length === 1) {
        const p = pts.get(ids[0])!;
        const p0 = start.pts.get(ids[0]);
        if (!p0) return;
        const dx = p.x - p0.x;
        const dy = p.y - p0.y;
        moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
        apply({ z: start.v.z, x: start.v.x + dx, y: start.v.y + dy });
      } else {
        const [a, b] = [pts.get(ids[0])!, pts.get(ids[1])!];
        const [a0, b0] = [start.pts.get(ids[0]), start.pts.get(ids[1])];
        if (!a0 || !b0) return;
        moved = Infinity;
        const d0 = Math.hypot(a0.x - b0.x, a0.y - b0.y) || 1;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const m0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 };
        const v = zoomAt(viewport, start.v, (start.v.z * d) / d0, m0.x, m0.y);
        apply({ z: v.z, x: v.x + (a.x + b.x) / 2 - m0.x, y: v.y + (a.y + b.y) / 2 - m0.y });
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      const wasSingle = pts.size === 1;
      pts.delete(e.pointerId);
      if (pts.size) {
        start = { v: view.current, pts: new Map(pts) };
        return;
      }
      start = null;
      delete viewport.dataset.grabbing;
      // マウスはdblclickで拾うので、ダブルタップはタッチ・ペンだけ
      if (wasSingle && moved < 6 && e.pointerType !== "mouse") {
        const now = Date.now();
        if (now - lastTap.t < 320 && Math.abs(e.clientX - lastTap.x) + Math.abs(e.clientY - lastTap.y) < 30) {
          lastTap = { t: 0, x: 0, y: 0 };
          return toggle(e.clientX, e.clientY);
        }
        lastTap = { t: now, x: e.clientX, y: e.clientY };
      }
      commit();
    };
    const onDoubleClick = (e: MouseEvent) => toggle(e.clientX, e.clientY);
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0025));
      apply(zoomAt(viewport, view.current, view.current.z * f, e.clientX, e.clientY));
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(commit, 180);
    };

    viewport.addEventListener("pointerdown", onDown);
    viewport.addEventListener("pointermove", onMove);
    viewport.addEventListener("pointerup", onUp);
    viewport.addEventListener("pointercancel", onUp);
    viewport.addEventListener("dblclick", onDoubleClick);
    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.clearTimeout(wheelTimer);
      viewport.removeEventListener("pointerdown", onDown);
      viewport.removeEventListener("pointermove", onMove);
      viewport.removeEventListener("pointerup", onUp);
      viewport.removeEventListener("pointercancel", onUp);
      viewport.removeEventListener("dblclick", onDoubleClick);
      viewport.removeEventListener("wheel", onWheel);
    };
  }, []);

  /** ＋−ボタン。factorが0なら全体表示に戻す */
  function zoomBy(factor: number) {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) return;
    const r = viewport.getBoundingClientRect();
    const v =
      factor === 0 ? { z: 1, x: 0, y: 0 } : zoomAt(viewport, view.current, view.current.z * factor, r.left + r.width / 2, r.top + r.height / 2);
    view.current = clamp(viewport, content, view.current.z, v);
    content.style.transform = `translate(${view.current.x}px, ${view.current.y}px) scale(${view.current.z})`;
    setZoom(view.current.z);
  }

  return { viewportRef, contentRef, zoom, zoomBy };
}
