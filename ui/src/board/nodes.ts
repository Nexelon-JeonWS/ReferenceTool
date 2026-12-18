// 보드의 카드를 React Flow가 그리는 노드와 선으로 바꾼다.
import { MarkerType } from '@xyflow/react';
import { colorOf, isCard, type Card, type Cards, type Color } from '@/lib/board';
import type { CardNode } from './CardNode';
import type { LineEdge } from './LineEdge';

// 화살촉과 작은 지도는 CSS 변수를 못 써서 여기에도 색을 적는다 (index.css의 카드 색)
export const HEX: Record<Color, string> = { yellow: '#dba800', blue: '#4c8df0', green: '#34a866', pink: '#e2608f', purple: '#9270ec', gray: '#8c94a1' };

/** 카드로 노드를 만든다. 끌거나 크기를 바꾸는 중인 카드와, 고치는 중에 AI가 지운 카드는 지금 모습을 지킨다. */
export function toNodes(cards: Cards, selected: string[], editing: string | null, old: CardNode[]): CardNode[] {
  const before = new Map(old.map((n) => [n.id, n]));
  const picked = new Set(selected);
  const areas = Object.values(cards).flatMap((c) => (isCard(c) && c.type === 'section' ? [c.w * c.h] : []));
  // 구역은 늘 맨 뒤, 그중 작은 것이 위. 메모와 글은 늘 도형 위에 보인다
  const layer = ({ type, w, h }: Card) =>
    type === 'section' ? -1 - areas.filter((area) => area < w * h).length : type === 'note' || type === 'text' ? 1 : 0;
  const nodes = Object.entries(cards).flatMap(([id, card]): CardNode[] => {
    if (!isCard(card)) return [];
    const prev = before.get(id);
    if (prev?.dragging || prev?.resizing) return [{ ...prev, data: { card }, selected: picked.has(id) }];
    return [{
      ...prev,
      id,
      type: 'card',
      position: { x: card.x, y: card.y },
      width: card.w,
      height: undefined,
      initialHeight: card.h, // 없으면 처음 잴 때까지 숨겨져서 새 카드에 바로 글을 못 쓴다
      // 글이 길면 카드가 늘어난다. 구역은 이름 줄만 잡히고 안쪽은 빈 보드처럼 뚫린다
      style: { minHeight: card.h, ...(card.type === 'section' && { pointerEvents: 'none' }) },
      zIndex: layer(card),
      data: { card },
      selected: picked.has(id),
    }];
  });
  const kept = editing && !cards[editing] && before.get(editing);
  return kept ? [...nodes, kept] : nodes;
}

export function toEdges(cards: Cards, selected: string[]): LineEdge[] {
  return Object.entries(cards).flatMap(([id, line]): LineEdge[] => {
    if (line.type !== 'line' || !isCard(cards[line.from]) || !isCard(cards[line.to]) || line.from === line.to) return [];
    const picked = selected.includes(id);
    return [{
      id,
      type: 'line',
      source: line.from,
      target: line.to,
      data: { line },
      selected: picked,
      markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: picked ? '#6a3de8' : HEX[colorOf(line)] },
    }];
  });
}
