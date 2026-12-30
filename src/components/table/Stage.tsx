'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { STAGE, TABLE_VIEW } from '@/animation/layout';

const BACKDROP =
  'radial-gradient(ellipse 60% 45% at 50% 0%, rgba(255,214,150,.16), transparent 70%),' +
  'radial-gradient(circle at 12% 18%, rgba(255,190,110,.10) 0 2%, transparent 7%),' +
  'radial-gradient(circle at 86% 14%, rgba(255,190,110,.10) 0 2%, transparent 7%),' +
  'radial-gradient(circle at 70% 30%, rgba(200,60,60,.08) 0 3%, transparent 9%),' +
  'linear-gradient(180deg, #1b0f0b 0%, #120a08 35%, #070504 100%)';

const FELT_PLANE = {
  transform: `rotateX(${TABLE_VIEW.tiltDeg}deg)`,
  transformOrigin: `${TABLE_VIEW.origin.x}px ${TABLE_VIEW.origin.y}px`,
} as const;

interface StageProps {
  /** Lies on the tilted felt (cards, chips, shoe, dealer arms). Flat stage coordinates. */
  children: ReactNode;
  /** Upright things behind the table (dealer body). Screen-space stage coordinates. */
  behind?: ReactNode;
  /** Solid 3D objects on the felt (shoe, discard tray). Rendered with preserve-3d. */
  objects?: ReactNode;
  /** Flat things on the felt drawn over the 3D objects (dealer arms). */
  above?: ReactNode;
  /** Upright things in front of everything (speech bubble). Screen-space stage coordinates. */
  front?: ReactNode;
}

/**
 * Scales the 1600×900 scene to fit, and renders the felt as a plane tilted
 * away from the player under a perspective camera — a 3D view without WebGL.
 */
export function Stage({ children, behind, objects, above, front }: StageProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      setScale(Math.min(width / STAGE.width, height / STAGE.height));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="absolute inset-0 overflow-hidden" style={{ background: BACKDROP }}>
      <div
        className="absolute left-1/2 top-1/2"
        style={{
          width: STAGE.width,
          height: STAGE.height,
          transform: `translate(-50%, -50%) scale(${scale})`,
          visibility: scale > 0 ? 'visible' : 'hidden',
          perspective: TABLE_VIEW.perspective,
          perspectiveOrigin: `${TABLE_VIEW.eye.x}px ${TABLE_VIEW.eye.y}px`,
        }}
      >
        <div className="absolute inset-0">{behind}</div>
        <div className="absolute inset-0" style={FELT_PLANE}>
          {children}
        </div>
        {objects && (
          <div className="pointer-events-none absolute inset-0" style={{ ...FELT_PLANE, transformStyle: 'preserve-3d' }}>
            {objects}
          </div>
        )}
        {above && (
          <div className="pointer-events-none absolute inset-0" style={FELT_PLANE}>
            {above}
          </div>
        )}
        <div className="pointer-events-none absolute inset-0">{front}</div>
      </div>
    </div>
  );
}
