// 카드 복사, 자르기, 붙여넣기, 복제.
import { useReactFlow } from '@xyflow/react';
import { useEffect, type RefObject } from 'react';
import { boardOf, isOp, normalize } from '../../../model.mjs';
import { board, isCard, newId, select, type Cards, type Item, type Op } from '@/lib/board';
import { remove } from '@/lib/cards';
import { edit } from '@/lib/history';
import { withInside } from '@/lib/sections';
import { withContents } from '@/lib/subboards';

const TYPE = 'application/x-board';
const STEP = 24; // 붙일 때마다 비끼는 거리

/** 고른 카드와 구역이나 서브보드 안의 카드, 그 카드끼리 이은 선과 달린 댓글 */
function pickedCards(): Cards {
  const { cards, selected } = board.get();
  const ids = withContents(cards, withInside(cards, selected.filter((id) => isCard(cards[id]))));
  return Object.fromEntries(Object.entries(cards).filter(
    ([id, c]) => ids.has(id) || (c.type === 'line' && ids.has(c.from) && ids.has(c.to)) || (c.type === 'comment' && ids.has(c.on)),
  ));
}

const textOf = (cards: Cards) =>
  Object.values(cards).filter(isCard)
    .map(({ text, url, rows }) => [text, url, ...(rows ?? []).map((row) => row.join('\t'))].filter(Boolean).join('\n'))
    .filter(Boolean).join('\n\n');

/** 붙여넣은 글에서 쓸 수 있는 카드만 읽는다. */
function readCards(json: string): Cards {
  try {
    const items = Object.entries<Item | null>(JSON.parse(json)).filter(([id, set]) => set?.type && isOp({ id, set }));
    return Object.fromEntries(items.map(([id, c]) => [id, normalize(c) as Item]));
  } catch {
    return {};
  }
}

/** 함께 복사한 서브보드 안의 카드가 아닌 것. 지금 보는 보드에 놓인다. */
const isOuter = (cards: Cards, id: string) => isCard(cards[id]) && !boardOf(cards, id);

/** 지금 보는 보드에 새 id로 (dx, dy)만큼 비껴 놓고 고른다. 서브보드 안의 카드는 새 서브보드 안 같은 자리에 둔다. */
function insert(cards: Cards, dx: number, dy: number) {
  const { at } = board.get();
  const ids = new Map(Object.keys(cards).map((id) => [id, newId()]));
  const idOf = (old: string) => (isCard(cards[old]) ? ids.get(old) : undefined);
  const ops = Object.entries(cards).flatMap(([old, c]): Op[] => {
    const id = ids.get(old)!;
    if (c.type === 'line') {
      const [from, to] = [idOf(c.from), idOf(c.to)];
      return from && to ? [{ id, set: { ...c, from, to } }] : [];
    }
    if (c.type === 'comment') {
      const on = idOf(c.on);
      return on ? [{ id, set: { ...c, on } }] : [];
    }
    if (!isOuter(cards, old)) return [{ id, set: { ...c, in: ids.get(boardOf(cards, old)!) } }];
    return [{ id, set: { ...c, in: at, x: Math.round(c.x + dx), y: Math.round(c.y + dy) } }];
  });
  edit(ops);
  select([...ids].flatMap(([old, id]) => (isOuter(cards, old) ? [id] : [])));
}

export function duplicate() {
  const cards = pickedCards();
  if (Object.keys(cards).length) insert(cards, STEP, STEP);
}

export function useClipboard(stage: RefObject<HTMLDivElement | null>) {
  const flow = useReactFlow();
  useEffect(() => {
    let last = ''; // 거듭 붙이면 조금씩 더 비끼게 센다
    let times = 0;
    // 글을 쓰거나 대화 글을 골라 두었으면 원래대로 글이 복사되고 붙는다
    const forText = (e: ClipboardEvent) => (e.target as Element).closest('#chat, textarea, input') || !getSelection()!.isCollapsed;

    const copy = (e: ClipboardEvent) => {
      const cards = pickedCards();
      if (forText(e) || !Object.keys(cards).length) return;
      e.preventDefault();
      e.clipboardData!.setData(TYPE, JSON.stringify(cards));
      e.clipboardData!.setData('text/plain', textOf(cards));
      last = '';
      if (e.type === 'cut') remove(Object.keys(cards));
    };

    const paste = (e: ClipboardEvent) => {
      const json = e.clipboardData!.getData(TYPE);
      if (!json || forText(e)) return;
      e.preventDefault();
      const cards = readCards(json);
      const places = Object.entries(cards).flatMap(([id, c]) => (isCard(c) && isOuter(cards, id) ? [c] : []));
      if (!places.length) return;
      times = json === last ? times + 1 : 1;
      last = json;
      const shift = STEP * times;
      const x = (Math.min(...places.map((c) => c.x)) + Math.max(...places.map((c) => c.x + c.w))) / 2;
      const y = (Math.min(...places.map((c) => c.y)) + Math.max(...places.map((c) => c.y + c.h))) / 2;
      const box = stage.current!.getBoundingClientRect();
      const { x: left, y: top } = flow.screenToFlowPosition({ x: box.left, y: box.top });
      const { x: right, y: bottom } = flow.screenToFlowPosition({ x: box.right, y: box.bottom });
      const seen = x + shift > left && x + shift < right && y + shift > top && y + shift < bottom;
      if (seen) insert(cards, shift, shift);
      else insert(cards, (left + right) / 2 - x + shift - STEP, (top + bottom) / 2 - y + shift - STEP);
    };

    addEventListener('copy', copy);
    addEventListener('cut', copy);
    addEventListener('paste', paste);
    return () => {
      removeEventListener('copy', copy);
      removeEventListener('cut', copy);
      removeEventListener('paste', paste);
    };
  }, [flow, stage]);
}
