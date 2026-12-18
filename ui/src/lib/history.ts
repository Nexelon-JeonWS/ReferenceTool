// 카드를 바꾸고, 되돌리고, 다시 한다.
import { apply } from '../../../model.mjs';
import { board, setCards, type Op } from './board';
import { save } from './save';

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

function step(from: Op[][], to: Op[][]) {
  let inverse: Op[] = [];
  while (from.length && !inverse.length) inverse = change(from.pop()!); // 이미 사라진 카드의 기록은 건너뛴다
  if (inverse.length) to.push(inverse);
  noteHistory();
}
export const undo = () => step(undoStack, redoStack);
export const redo = () => step(redoStack, undoStack);
