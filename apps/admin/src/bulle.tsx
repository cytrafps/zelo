import { type ReactNode, useLayoutEffect, useRef } from 'react';

export type Repere = { x: number; y: number; contenu: ReactNode };

/** Le détail d'un point ou d'un segment, au-dessus de lui et toujours dans l'écran. */
export function Bulle({ x, y, contenu }: Repere) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const b = ref.current!;
    b.style.left = `${Math.max(8, Math.min(innerWidth - b.offsetWidth - 8, x - b.offsetWidth / 2))}px`;
    b.style.top = `${Math.max(8, y - b.offsetHeight - 10)}px`;
  });
  return (
    <div id="bulle" role="tooltip" ref={ref}>
      {contenu}
    </div>
  );
}
