import { BaseEdge, EdgeLabelRenderer, getBezierPath, Position, useInternalNode, type Edge, type EdgeProps, type InternalNode } from '@xyflow/react';
import { cn } from 'cn';
import { board, colorOf, type Line } from '@/lib/board';
import { Editor } from './Editor';

export type LineEdge = Edge<{ line: Line }, 'line'>;

const box = ({ internals: { positionAbsolute: at }, measured }: InternalNode) => {
  const w = measured.width ?? 0;
  const h = measured.height ?? 0;
  return { x: at.x + w / 2, y: at.y + h / 2, w, h };
};

/** a에서 b를 볼 때 마주 보는 변의 가운데 */
function side(a: ReturnType<typeof box>, b: ReturnType<typeof box>) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) * a.h > Math.abs(dy) * a.w) {
    return { x: a.x + (Math.sign(dx) * a.w) / 2, y: a.y, position: dx > 0 ? Position.Right : Position.Left };
  }
  return { x: a.x, y: a.y + (Math.sign(dy) * a.h) / 2, position: dy > 0 ? Position.Bottom : Position.Top };
}

export function LineEdge({ id, source, target, data, selected, markerEnd }: EdgeProps<LineEdge>) {
  const from = useInternalNode(source);
  const to = useInternalNode(target);
  const editing = board.use((s) => s.editing === id);
  if (!from || !to || !data) return null;
  const a = side(box(from), box(to));
  const b = side(box(to), box(from));
  const [path, x, y] = getBezierPath({
    sourceX: a.x, sourceY: a.y, sourcePosition: a.position,
    targetX: b.x, targetY: b.y, targetPosition: b.position,
  });
  const { line } = data;
  return (
    <>
      <g data-color={colorOf(line)}>
        <BaseEdge
          path={path}
          markerEnd={markerEnd}
          interactionWidth={24}
          style={{ stroke: selected ? 'var(--primary)' : 'var(--line)', strokeWidth: selected ? 3.5 : 2.5 }}
        />
      </g>
      {(line.text || editing) && (
        <EdgeLabelRenderer>
          <div
            data-color={colorOf(line)}
            className={cn(
              'absolute rounded-lg border bg-white px-2 py-0.5 text-sm font-semibold whitespace-pre-wrap text-(--ink)',
              editing && 'pointer-events-auto min-w-24 outline-2 outline-primary',
            )}
            style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}
          >
            {editing ? <Editor id={id} card={line} className="text-center" /> : line.text}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
