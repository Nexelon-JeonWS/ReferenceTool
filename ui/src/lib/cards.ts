// 카드를 만들고, 옮기고, 지운다.
import { normalize } from '../../../model.mjs';
import { board, isCard, newId, select, type Card, type Shape } from './board';
import { edit } from './history';
import { withInside } from './sections';
import { withContents } from './subboards';

/** 새 카드를 만들고 고른다. */
export function addCard(card: Partial<Card> & { type: Shape }) {
  const id = newId();
  edit([{ id, set: normalize({ in: board.get().at, ...card, by: 'me' }) as Card }]);
  select([id]);
  return id;
}

/** 고른 카드를 옮긴다. 구역이면 안의 카드도 함께 간다. */
export function moveSelected(dx: number, dy: number) {
  const { selected, cards } = board.get();
  edit([...withInside(cards, selected)].flatMap((id) => {
    const c = cards[id];
    return isCard(c) ? [{ id, set: { x: c.x + dx, y: c.y + dy } }] : [];
  }));
}

/** 카드나 선을 지운다. 서브보드 안의 카드와, 카드에 이어진 선과 달린 댓글도 지운다. */
export function remove(ids: string[]) {
  const { cards } = board.get();
  const all = withContents(cards, ids);
  const isGone = (id: string) => all.has(id);
  const gone = Object.entries(cards).filter(
    ([id, c]) => isGone(id) || (c.type === 'line' && (isGone(c.from) || isGone(c.to))) || (c.type === 'comment' && isGone(c.on)),
  );
  // 뒤에서부터 지워야 되돌릴 때 원래 순서(댓글 순서, 겹친 순서)로 돌아온다
  edit(gone.reverse().map(([id]) => ({ id, set: null })));
}

export const removeSelected = () => remove(board.get().selected);
