// 카드 끌기: 구역을 끌면 안의 카드도 같이 움직이고, 놓으면 한 번의 변경으로 남긴다. 서브보드 위에 놓으면 그 안에 넣는다.
import type { NodeChangeset, XYPosition } from '@xyflow/react';
import { useEffect, useRef } from 'react';
import { board, isCard } from '@/lib/board';
import { edit } from '@/lib/history';
import { moveTo } from '@/lib/move';
import { withInside } from '@/lib/sections';
import type { CardNode } from './CardNode';

/** 끄는 동안 함께 가는 모든 카드의 처음 자리와 움직인 거리 */
type Move = { starts: Map<string, XYPosition>; dx: number; dy: number };

function startMove(ids: string[]): Move {
  const { cards } = board.get();
  const starts = [...withInside(cards, ids)].flatMap((id): [string, XYPosition][] => {
    const c = cards[id];
    return isCard(c) ? [[id, { x: c.x, y: c.y }]] : [];
  });
  return { starts: new Map(starts), dx: 0, dy: 0 };
}

function saveMove({ starts, dx, dy }: Move) {
  const { cards } = board.get();
  edit([...starts].flatMap(([id, start]) => {
    const c = cards[id];
    const set = { x: Math.round(start.x + dx), y: Math.round(start.y + dy) };
    return isCard(c) && (c.x !== set.x || c.y !== set.y) ? [{ id, set }] : [];
  }));
}

/** 마우스가 올라가 있는 서브보드. 끌고 있는 카드 바로 아래의 카드만 본다. */
function boardAt({ x, y }: XYPosition, { starts }: Move) {
  const under = document.elementsFromPoint(x, y);
  if (!under[0]?.closest('.react-flow__pane')) return null; // 도구 막대나 대화창 위
  const node = under.map((el) => el.closest<HTMLElement>('.react-flow__node')).find((el) => el && !starts.has(el.dataset.id!));
  return node && board.get().cards[node.dataset.id!]?.type === 'board' ? node : null;
}

/** 놓으면 들어갈 서브보드를 표시한다 (index.css의 data-drop). */
function mark(node: HTMLElement | null) {
  for (const old of document.querySelectorAll('[data-drop]')) if (old !== node) old.removeAttribute('data-drop');
  node?.setAttribute('data-drop', '');
}

export function useMoving(setNodes: (update: (old: CardNode[]) => CardNode[]) => void) {
  const now = useRef<Move | null>(null);
  const mouse = useRef<XYPosition>({ x: -1, y: -1 }); // 노드 변경에는 마우스 자리가 없다
  useEffect(() => {
    const track = (e: PointerEvent) => (mouse.current = { x: e.clientX, y: e.clientY });
    addEventListener('pointermove', track, true);
    return () => removeEventListener('pointermove', track, true);
  }, []);

  return (changes: NodeChangeset<CardNode>) => {
    const dragged = changes.getByType('position').filter((c) => c.dragging !== undefined); // 크기를 바꿀 때는 dragging이 없다
    if (!dragged.length) return;
    const dragging = dragged[0].dragging!;
    if (dragging) now.current ??= startMove(dragged.map((c) => c.id));
    const move = now.current;
    if (!move) return;
    const lead = dragged.find((c) => c.position && move.starts.has(c.id));
    if (lead) {
      const start = move.starts.get(lead.id)!;
      move.dx = lead.position!.x - start.x;
      move.dy = lead.position!.y - start.y;
    }
    const { starts, dx, dy } = move;
    setNodes((old) => old.map((n) => {
      const start = starts.get(n.id);
      return start ? { ...n, position: { x: start.x + dx, y: start.y + dy }, dragging } : n;
    }));
    const into = boardAt(mouse.current, move);
    mark(dragging ? into : null);
    if (dragging) return;
    now.current = null;
    if (into) moveTo(into.dataset.id!, [...starts.keys()]);
    else saveMove(move);
  };
}
