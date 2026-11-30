import { columnCount, GRID } from './layout';

/** the canvas's columns (12, 8 or 4 by its width) in light grey, never in the way of the mouse */
export function CanvasGrid({ width }: { width: number }) {
  const n = columnCount(width);
  return (
    <div
      className="canvas-grid"
      aria-hidden="true"
      style={{
        gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`,
        columnGap: GRID.gutter,
        paddingInline: GRID.margin,
      }}
    >
      {Array.from({ length: n }, (_, i) => (
        <div key={i} />
      ))}
    </div>
  );
}
