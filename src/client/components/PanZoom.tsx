// Pan with the mouse and zoom with the wheel (UI-9).
import { useRef, useState, type ReactNode } from 'react';

export function PanZoom({ children }: { children: ReactNode }) {
  const [t, setT] = useState({ x: 0, y: 0, k: 1 });
  const drag = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={box}
      className="cs-panzoom"
      onWheel={(e) => {
        const rect = box.current!.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const factor = Math.exp(-e.deltaY * 0.0015);
        setT((p) => {
          const k = Math.min(8, Math.max(0.2, p.k * factor));
          const r = k / p.k;
          return { k, x: mx - (mx - p.x) * r, y: my - (my - p.y) * r };
        });
      }}
      onPointerDown={(e) => {
        (e.target as Element).setPointerCapture?.(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, tx: t.x, ty: t.y };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d) setT((p) => ({ ...p, x: d.tx + e.clientX - d.x, y: d.ty + e.clientY - d.y }));
      }}
      onPointerUp={() => (drag.current = null)}
      onDoubleClick={() => setT({ x: 0, y: 0, k: 1 })}
      title="Drag to pan, wheel to zoom, double-click to reset"
    >
      <div className="cs-panzoom-inner" style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.k})` }}>
        {children}
      </div>
    </div>
  );
}
