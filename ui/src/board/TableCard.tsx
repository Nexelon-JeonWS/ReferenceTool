import { cn } from 'cn';
import type { ClipboardEvent, KeyboardEvent } from 'react';
import { putCells } from '../../../model.mjs';
import { Button } from '@/components/ui/button';
import { board, startEditing, type Cell, type Table } from '@/lib/board';
import { edit } from '@/lib/history';
import { readCells } from './cells';
import { Editor } from './Editor';

/** 더블클릭한 곳의 표 칸. 칸이 아니면 null이고, 그러면 표 이름을 고친다. */
export function cellAt(target: Element): Cell | null {
  const cell = target.closest<HTMLTableCellElement>('.react-flow__node td, .react-flow__node th');
  return cell && [(cell.parentElement as HTMLTableRowElement).rowIndex, cell.cellIndex];
}

const tableNow = (id: string) => board.get().cards[id] as Table | undefined;

/** Tab은 다음 칸(끝에서는 새 줄), Enter는 아래 칸으로 간다. */
function moveCell(e: KeyboardEvent<HTMLTextAreaElement>, id: string, [row, column]: Cell) {
  if (e.shiftKey || (e.code !== 'Tab' && e.code !== 'Enter' && e.code !== 'NumpadEnter')) return;
  e.preventDefault();
  if (e.nativeEvent.isComposing) return;
  e.currentTarget.blur(); // 쓰던 칸을 되돌리기 한 번으로 남긴다
  const rows = tableNow(id)?.rows;
  if (!rows) return;
  if (e.code !== 'Tab') {
    if (row + 1 < rows.length) startEditing(id, [row + 1, column]);
  } else if (column + 1 < rows[0].length) startEditing(id, [row, column + 1]);
  else {
    if (row + 1 >= rows.length) edit([{ id, set: { rows: putCells(rows, [row + 1, 0], [['']]) } }]);
    startEditing(id, [row + 1, 0]);
  }
}

/** 엑셀에서 복사한 칸들은 이 칸부터 채운다. */
function pasteCells(e: ClipboardEvent<HTMLTextAreaElement>, id: string, cell: Cell) {
  const text = e.clipboardData.getData('text/plain');
  if (!/[\t\n]/.test(text)) return;
  e.preventDefault();
  e.currentTarget.blur();
  const table = tableNow(id);
  if (!table) return;
  edit([{ id, set: { rows: putCells(table.rows, cell, readCells(text)) } }]);
}

export function TableCard({ id, card, far }: { id: string; card: Table; far: boolean }) {
  const editing = board.use((s) => s.editing === id);
  const cell = board.use((s) => (s.editing === id ? s.cell : null));
  const { text } = card;
  // 고치는 중인 칸은 AI가 줄이나 칸을 줄여도 남긴다
  const rows = cell ? putCells(card.rows, cell, [[card.rows[cell[0]]?.[cell[1]] ?? '']]) : card.rows;
  const big = far && !editing;
  const naming = editing && !cell;
  const lines = Math.max(1, Math.floor(((card.h - 90) / (rows.length - 1 || 1) - 16) / 30)); // 멀리서 한 칸에 보일 줄 수

  return (
    <>
      <div className={cn('flex flex-1 flex-col pb-3', big && 'invisible')}>
        {(text || naming) && (
          <div className="px-3 pt-3 pb-2 text-[17px] leading-snug font-bold text-(--ink)">
            {naming ? <Editor id={id} card={card} label="표 이름" /> : text}
          </div>
        )}
        <div className="flex flex-1 overflow-hidden rounded-t-[10px]">
          <table className="w-full border-collapse text-left text-sm">
            <tbody>
              {rows.map((row, y) => (
                <tr key={y} className={cn(y === 0 && 'bg-(--fill) font-semibold text-(--ink)')}>
                  {row.map((value, x) => {
                    const Tag = y === 0 ? 'th' : 'td';
                    const writing = cell?.[0] === y && cell[1] === x;
                    return (
                      <Tag
                        key={x}
                        className={cn(
                          'h-9 min-w-12 border border-(--line)/35 px-2.5 py-1.5 align-top first:border-l-0 last:border-r-0',
                          y === 0 && !text && 'border-t-0',
                          writing && 'bg-white outline-2 -outline-offset-2 outline-primary',
                        )}
                      >
                        {writing ? (
                          <Editor id={id} card={{ ...card, rows }} cell={cell} label="표 칸" onKeyDown={(e) => moveCell(e, id, cell)} onPaste={(e) => pasteCells(e, id, cell)} />
                        ) : (
                          value
                        )}
                      </Tag>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {big && (
        // 멀리서는 글을 키우고 줄 높이에 들어가는 만큼만 보인다. 크기가 안 흔들리게 원래 표는 자리만 남긴다
        <div className="absolute inset-0 flex flex-col overflow-hidden rounded-[10px] leading-tight font-bold text-(--ink)">
          {text && <p className="truncate px-3 py-2 text-[27px]">{text}</p>}
          {rows.map((row, y) => (
            <div key={y} className={cn('flex min-h-10 border-t border-(--line)/35', y === 0 ? 'bg-(--fill)' : 'flex-1 font-medium text-foreground')}>
              {row.map((value, x) => (
                <div key={x} className="min-w-0 flex-1 border-l border-(--line)/35 p-2 text-[24px] first:border-l-0">
                  <p className="line-clamp-1 break-keep" style={{ WebkitLineClamp: y === 0 ? 1 : lines }}>{value}</p>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/** 고른 표의 줄과 칸을 더하고 빼는 단추 */
export function TableButtons({ id, rows }: { id: string; rows: string[][] }) {
  const set = (next: string[][]) => edit([{ id, set: { rows: next } }]);
  const buttons = [
    ['줄', rows.length, () => set([...rows, rows[0].map(() => '')]), () => set(rows.slice(0, -1))],
    ['칸', rows[0].length, () => set(rows.map((row) => [...row, ''])), () => set(rows.map((row) => row.slice(0, -1)))],
  ] as const;
  return buttons.map(([name, count, add, remove]) => (
    <span key={name} className="flex items-center text-sm font-medium">
      <Button variant="ghost" size="icon-sm" title={`마지막 ${name} 빼기`} aria-label={`${name} 빼기`} disabled={count < 2} onClick={remove}>−</Button>
      {name} {count}
      <Button variant="ghost" size="icon-sm" title={`${name} 더하기`} aria-label={`${name} 더하기`} onClick={add}>+</Button>
    </span>
  ));
}
