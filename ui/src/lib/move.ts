// 카드를 다른 보드로 옮기고, 서브보드로 묶고, 다시 구역으로 푼다.
import { boardOf, normalize, SIZES } from '../../../model.mjs';
import { board, isCard, newId, select, startEditing, type Card, type Cards } from './board';
import { heightOf } from './height';
import { edit } from './history';
import { withInside } from './sections';
import { withContents } from './subboards';

const GAP = 60; // 이미 있던 카드와 띄우는 거리
const [TOP, SIDE] = [60, 30]; // 구역으로 풀 때 이름 줄과 둘레의 여유

type Entry = [id: string, card: Card];
const entries = (cards: Cards, ids: Iterable<string>) =>
  [...ids].flatMap((id): Entry[] => {
    const c = cards[id];
    return isCard(c) ? [[id, c]] : [];
  });
const inside = (cards: Cards, at: string | null) => entries(cards, Object.keys(cards)).filter(([id]) => boardOf(cards, id) === at);

const leftTop = (list: Entry[]) => ({ x: Math.min(...list.map(([, c]) => c.x)), y: Math.min(...list.map(([, c]) => c.y)) });
const bottomOf = (list: Entry[]) => Math.max(...list.map(([, c]) => c.y + heightOf(c)));

/** 지금 보드의 카드들이 갈 수 있는 곳인지. 자기 자신과 자기 안의 서브보드로는 못 간다. */
export const canMoveTo = (cards: Cards, ids: string[], to: string | null) =>
  to !== board.get().at && (!to || (cards[to]?.type === 'board' && !withContents(cards, withInside(cards, ids)).has(to)));

/** 카드들을 다른 보드로 옮긴다. 서로의 자리는 지키고, 그 보드에 카드가 있으면 그 아래에 놓는다. */
export function moveTo(to: string | null, ids = board.get().selected) {
  const { cards } = board.get();
  const moving = entries(cards, withInside(cards, ids));
  if (!moving.length || !canMoveTo(cards, ids, to)) return;
  const there = inside(cards, to);
  const from = leftTop(moving);
  const dx = there.length ? Math.round(leftTop(there).x - from.x) : 0;
  const dy = there.length ? Math.round(bottomOf(there) + GAP - from.y) : 0;
  edit(moving.map(([id, c]) => ({ id, set: { in: to, x: c.x + dx, y: c.y + dy } })));
  select([]);
}

/** 고른 것이 구역 하나뿐이면 그 id */
export function onlySection(cards: Cards, selected: string[]) {
  const picked = entries(cards, selected);
  return picked.length === 1 && picked[0][1].type === 'section' ? picked[0][0] : null;
}

/** 고른 카드들을 새 서브보드에 담는다. 구역 하나면 그 구역이 서브보드가 된다: 이름, 색, 댓글, 선이 남는다. */
export function bundle() {
  const { cards, selected, at } = board.get();
  const section = onlySection(cards, selected);
  const moving = entries(cards, withInside(cards, selected)).filter(([id]) => id !== section);
  if (!section && !moving.length) return;
  const id = section ?? newId();
  const [w, h] = SIZES.board;
  edit([
    { id, set: section ? { type: 'board', w, h } : (normalize({ type: 'board', by: 'me', in: at, ...leftTop(moving) }) as Card) },
    ...moving.map(([key]) => ({ id: key, set: { in: id } })),
  ]);
  if (!section || !cards[section].text.trim()) startEditing(id);
}

/** 서브보드를 구역으로 풀고, 안의 카드를 서브보드 카드가 있던 자리에 꺼낸다. */
export function unbundle(id: string) {
  const { cards } = board.get();
  const card = cards[id];
  if (!isCard(card) || card.type !== 'board') return;
  const list = inside(cards, id);
  if (!list.length) {
    const [w, h] = SIZES.section;
    edit([{ id, set: { type: 'section', w, h } }]);
    return;
  }
  const from = leftTop(list);
  // 묶은 뒤 안 옮겼으면 안의 좌표가 곧 원래 자리다. 구역이던 것은 구역의 여백만큼 떨어져 있다
  const near = (gap: number) => gap >= 0 && gap <= 200;
  const still = near(from.x - card.x) && near(from.y - card.y);
  const dx = still ? 0 : Math.round(card.x - from.x);
  const dy = still ? 0 : Math.round(card.y - from.y);
  const x = Math.min(card.x, from.x + dx - SIDE);
  const y = Math.min(card.y, from.y + dy - TOP);
  const right = Math.max(...list.map(([, c]) => c.x + c.w)) + dx + SIDE;
  const bottom = Math.ceil(bottomOf(list)) + dy + SIDE;
  edit([
    { id, set: { type: 'section', x, y, w: right - x, h: bottom - y } },
    ...list.map(([key, c]) => ({ id: key, set: { in: boardOf(cards, id), x: c.x + dx, y: c.y + dy } })),
  ]);
}
