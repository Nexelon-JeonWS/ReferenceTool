import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { putCells } from '../../../model.mjs';
import { board, type Card, type Cell, type Item, type Line } from '@/lib/board';
import { change, remember } from '@/lib/history';

type Props = {
  id: string;
  card: Card | Line;
  cell?: Cell; // 있으면 글 대신 표의 그 칸을 고친다
  label?: string;
  className?: string;
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste?: (e: ClipboardEvent<HTMLTextAreaElement>) => void;
};

/** 카드나 선의 글을 고치는 칸. 쓰는 대로 저장하고, 나가면 되돌리기 한 번으로 남긴다. */
export function Editor({ id, card, cell, label = '카드 글', className = '', onKeyDown, onPaste }: Props) {
  const [text, setText] = useState(cell ? (card as Card).rows![cell[0]][cell[1]] : card.text);
  const before = useRef(text);
  const last = useRef<Item>(card);
  const put = (value: string) => (cell ? { rows: putCells((last.current as Card).rows!, cell, [[value]]) } : { text: value });

  const write = (value: string) => {
    setText(value);
    // 카드 전체를 보낸다: 그사이 AI가 이 카드를 지웠어도 내가 쓴 글은 남는다
    last.current = board.get().cards[id] ?? last.current;
    last.current = { ...last.current, ...put(value) } as Item;
    change([{ id, set: last.current, cell }]);
  };

  const finish = () => {
    board.set({ editing: null, cell: null });
    if (text === before.current && !(card.type === 'text' && !text.trim())) return;
    if (!board.get().cards[id]) write(text); // 다 쓴 뒤에 AI가 지웠다
    last.current = board.get().cards[id];
    if (card.type === 'text' && !text.trim()) {
      const [gone] = change([{ id, set: null }]); // 빈 글은 안 보여서 남기지 않는다
      if (before.current) remember([{ id, set: { ...gone.set, text: before.current } as Card }]);
    } else remember([{ id, set: put(before.current), cell }]);
  };

  // AI가 선을 지우면 이 칸이 blur 없이 사라진다. 그때도 끝낸다
  const end = useRef(finish);
  end.current = finish;
  useEffect(() => () => {
    const now = board.get();
    if (now.editing === id && now.cell === (cell ?? null)) end.current();
  }, []);

  return (
    <textarea
      autoFocus
      rows={1}
      aria-label={label}
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={(e) => write(e.target.value)}
      onBlur={finish}
      onPaste={onPaste}
      onKeyDown={(e) => {
        if (e.code === 'Escape' && !e.nativeEvent.isComposing) e.currentTarget.blur();
        onKeyDown?.(e);
      }}
      className={`nodrag nopan nowheel block field-sizing-content w-full resize-none bg-transparent outline-none select-text ${className}`}
    />
  );
}
