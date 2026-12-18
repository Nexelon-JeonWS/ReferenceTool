// 서브보드: 지금 보는 보드의 카드, 들어가고 나오기.
import { boardOf } from '../../../model.mjs';
import { board, isCard, type Cards } from './board';

/** at 보드에 보이는 카드. 선과 댓글은 그대로 둔다 (잇거나 달린 카드가 없으면 안 그려진다). */
export const cardsIn = (cards: Cards, at: string | null): Cards =>
  Object.fromEntries(Object.entries(cards).filter(([id, c]) => !isCard(c) || boardOf(cards, id) === at));

/** 서브보드로 들어간다. null이면 전체 보드로 나온다. */
export const enter = (at: string | null) => board.set({ at, selected: [], editing: null, cell: null, tool: 'select' });

/** 전체 보드 아래부터 at까지 지나는 서브보드의 id */
export function pathTo(cards: Cards, at: string | null): string[] {
  return at ? [...pathTo(cards, boardOf(cards, at)), at] : [];
}

/** ids와, 그중 서브보드에 든 카드 모두 (서브보드 안의 서브보드까지). 지우거나 복사할 때 함께 간다. */
export function withContents(cards: Cards, ids: Iterable<string>) {
  const all = new Set(ids);
  // 도는 중에 더한 서브보드도 이어서 본다
  for (const at of all) {
    if (cards[at]?.type !== 'board') continue;
    for (const [id, c] of Object.entries(cards)) if (isCard(c) && boardOf(cards, id) === at) all.add(id);
  }
  return all;
}
