// 카드를 만들고 지운다.
import { normalize } from '../../../model.mjs';
import { board, newId, select, type Card, type Shape } from './board';
import { edit } from './history';

/** 새 카드를 만들고 고른다. */
export function addCard(card: Partial<Card> & { type: Shape }) {
  const id = newId();
  edit([{ id, set: normalize({ ...card, by: 'me' }) as Card }]);
  select([id]);
  return id;
}

/** 고른 것과, 고른 카드에 이어진 선과 달린 댓글을 지운다. */
export function removeSelected() {
  const { selected, cards } = board.get();
  const isGone = (id: string) => selected.includes(id);
  const gone = Object.entries(cards).filter(
    ([id, c]) => isGone(id) || (c.type === 'line' && (isGone(c.from) || isGone(c.to))) || (c.type === 'comment' && isGone(c.on)),
  );
  // 뒤에서부터 지워야 되돌릴 때 원래 순서(댓글 순서, 겹친 순서)로 돌아온다
  edit(gone.reverse().map(([id]) => ({ id, set: null })));
}
