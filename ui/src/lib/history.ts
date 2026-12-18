// 카드를 바꾸고, 되돌리고, 다시 한다.
import { apply, boardOf } from '../../../model.mjs';
import { board, isCard, setCards, type Cards, type Op } from './board';
import { save } from './save';
import { enter } from './subboards';

const undoStack: Op[][] = [];
const redoStack: Op[][] = [];

/** 바꾸고, 한꺼번에 되돌리는 op들을 돌려준다. */
export function change(ops: Op[]) {
  const cards = { ...board.get().cards };
  const inverse: Op[] = [];
  for (const op of ops) {
    const back = apply(cards, op) as Op | null;
    if (!back) continue;
    inverse.unshift(back);
    save(op);
  }
  if (inverse.length) setCards(cards);
  return inverse;
}

const noteHistory = () => board.set({ canUndo: undoStack.length > 0, canRedo: redoStack.length > 0 });

export function remember(inverse: Op[]) {
  if (!inverse.length) return;
  undoStack.push(inverse);
  redoStack.length = 0;
  noteHistory();
}

/** 되돌릴 수 있게 바꾼다. */
export const edit = (ops: Op[]) => remember(change(ops));

/** 지난 모습으로 돌아간 뒤에는 옛 되돌리기가 카드를 덮지 않게 비운다. */
export function clearHistory() {
  undoStack.length = 0;
  redoStack.length = 0;
  noteHistory();
}

/** 바뀐 카드가 지금 보드에 하나도 없고 나간 것도 없으면 그 카드가 있는 보드로 간다. 지워진 카드는 있던 보드를 본다. */
function showChanged(ids: string[], before: Cards) {
  const { cards, at } = board.get();
  const itemOf = (id: string) => cards[id] ?? before[id];
  const changed = ids.filter((id) => isCard(itemOf(id)));
  // 선이나 댓글뿐이면 그것이 붙은 카드를 본다
  const shown = changed.length ? changed : ids.flatMap((id) => {
    const item = itemOf(id);
    return item.type === 'line' ? [item.from, item.to] : item.type === 'comment' ? [item.on] : [];
  }).filter((id) => isCard(itemOf(id)));
  const placeOf = (id: string): string | null => {
    const place = boardOf(cards[id] ? cards : before, id);
    return place && !cards[place] ? placeOf(place) : place; // 서브보드째 사라졌으면 그 바깥
  };
  const places = shown.map(placeOf);
  const left = shown.some((id) => before[id] && boardOf(before, id) === at);
  if (places.length && !left && !places.includes(at)) enter(places[0]);
}

function step(from: Op[][], to: Op[][]) {
  const before = board.get().cards;
  let inverse: Op[] = [];
  while (from.length && !inverse.length) inverse = change(from.pop()!); // 이미 사라진 카드의 기록은 건너뛴다
  if (inverse.length) {
    to.push(inverse);
    showChanged(inverse.map((op) => op.id), before);
  }
  noteHistory();
}
export const undo = () => step(undoStack, redoStack);
export const redo = () => step(redoStack, undoStack);
