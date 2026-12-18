// 보드의 카드 모양과 지금 상태. 저장은 save.ts, 되돌리기는 history.ts, 만들고 지우기는 cards.ts에 있다.
import { createStore } from './store';

export type Shape = 'note' | 'rect' | 'ellipse' | 'text' | 'image' | 'table' | 'link' | 'section' | 'board';
export type Color = 'yellow' | 'blue' | 'green' | 'pink' | 'purple' | 'gray';
export type Tool = 'select' | 'box' | Exclude<Shape, 'image' | 'link'>;
type Base = { by: 'me' | 'ai'; text: string; color: Color | null };
export type Card = Base & { type: Shape; x: number; y: number; w: number; h: number; src?: string; rows?: string[][]; url?: string; in?: string | null };
export type Table = Card & { type: 'table'; rows: string[][] };
export type Line = Base & { type: 'line'; from: string; to: string };
export type Comment = Base & { type: 'comment'; on: string };
export type Item = Card | Line | Comment;
export type Cards = Record<string, Item>;
export type Cell = [row: number, column: number];
/** cell이 있으면 set.rows에서 그 칸만 표에 얹는다. */
export type Op = { id: string; set: Partial<Card> | Partial<Line> | Partial<Comment> | null; cell?: Cell };

export const board = createStore({
  cards: {} as Cards,
  loaded: false,
  at: null as string | null, // 보고 있는 서브보드. 전체 보드면 null
  selected: [] as string[], // 카드와 선의 id
  editing: null as string | null, // 글을 고치는 중인 카드나 선
  cell: null as Cell | null, // 표를 고치는 중이면 그 칸. 없으면 표 이름
  tool: 'select' as Tool,
  canUndo: false,
  canRedo: false,
  status: '',
});

export const showStatus = (status: string) => board.set({ status });
// 숫자만 있는 열쇠는 객체에서 맨 앞으로 가서 순서가 바뀐다. 그래서 글자로 시작한다
export const newId = () => `c${crypto.randomUUID().slice(0, 8)}`;
export const colorOf = ({ color, by }: Base): Color => color ?? (by === 'me' ? 'yellow' : 'blue');
/** 자리와 크기가 있는 것. 선과 댓글은 아니다. */
export const isCard = (item?: Item): item is Card => !!item && item.type !== 'line' && item.type !== 'comment';

export const select = (selected: string[]) => board.set({ selected });

export function startEditing(id: string, cell: Cell | null = null) {
  if (!board.get().cards[id]) return;
  board.set({ selected: [id], editing: id, cell });
}

export function setCards(cards: Cards) {
  const { selected, editing, at } = board.get();
  const left = selected.filter((id) => cards[id] || id === editing);
  board.set({ cards, at: at && cards[at]?.type === 'board' ? at : null, selected: left.length === selected.length ? selected : left });
}
