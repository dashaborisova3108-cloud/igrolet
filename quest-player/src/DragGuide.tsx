import { useId, useLayoutEffect, useRef, useState, type RefObject, type ReactNode } from 'react';

export function DragGuide({ image, target, landscape, bare = false, children }: {
  image?: string; children?: ReactNode; target: RefObject<HTMLButtonElement | null>; landscape: boolean; bare?: boolean;
}) {
  const guide = useRef<SVGSVGElement>(null);
  const [path, setPath] = useState('');
  const marker = `drag-tip-${useId()}`;
  useLayoutEffect(() => {
    const svg = guide.current;
    const slot = svg?.parentElement?.querySelector('.bear-slot');
    const goal = target.current;
    if (!svg || !slot || !goal) return;
    function measure() {
      if (!svg || !slot || !goal) return;
      const frame = svg.getBoundingClientRect();
      const rotated = landscape && matchMedia('(orientation: portrait) and (pointer: coarse)').matches;
      function center(el: Element) {
        const rect = el.getBoundingClientRect();
        const x = (rect.left + rect.width / 2 - frame.left) / frame.width;
        const y = (rect.top + rect.height / 2 - frame.top) / frame.height;
        return rotated ? [960*y,480*(1-x)] : [960*x,480*y];
      }
      const [x,y] = center(slot);
      const [u,v] = center(goal);
      // Start at the slot and arc gently toward the target.
      setPath(bare
        ? `M${x} ${y} Q${(x+u)/2-42} ${(y+v)/2} ${u} ${v}`
        : `M${x} ${y} C${x-220} ${y+15} ${u} ${v-150} ${u} ${v}`);
    }
    const observer = new ResizeObserver(measure);
    [svg, slot, goal].forEach(el => observer.observe(el));
    window.addEventListener('resize',measure);
    measure();
    return () => { observer.disconnect(); window.removeEventListener('resize',measure); };
  }, [target, landscape, bare]);
  return <svg ref={guide} className={bare ? 'drag-guide drag-guide-soft' : 'drag-guide'} aria-hidden="true"
    viewBox="0 0 960 480" preserveAspectRatio="none">
    {path && <>
      <defs><marker id={marker} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
        <path d="M1 1L6 4L1 7" fill="none" stroke="#fff195" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      </marker></defs>
      <path className="guide-line" d={path} fill="none" stroke="#fff195" strokeWidth={bare ? 1.65 : 4}
        strokeDasharray={bare ? '4 7' : '6 10'} strokeLinecap="round" markerEnd={`url(#${marker})`}/>
      <g className="guide-copy" key={path}>
        {!bare && <circle r="24" fill="#163828" stroke="#fff195" strokeWidth="2"/>}
        {children ?? <image href={image} x="-20" y="-20" width="40" height="40"/>}
        <animateMotion path={path} dur="2.6s" repeatCount="indefinite" keyPoints="0;0;1;1" keyTimes="0;.15;.85;1" calcMode="linear"/>
      </g>
    </>}
  </svg>;
}
