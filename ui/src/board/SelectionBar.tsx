import { useViewportStore } from '@xyflow/react';
import { MessageCirclePlus, Pencil, Trash2 } from 'lucide-react';
import { COLORS } from '../../../model.mjs';
import { Button } from '@/components/ui/button';
import { board, colorOf, isCard, startEditing, type Color } from '@/lib/board';
import { removeSelected } from '@/lib/cards';
import { edit } from '@/lib/history';
import { AskButtons } from './AskButtons';
import { openComments } from './CardComments';
import type { CardNode } from './CardNode';
import { MoveMenu } from './MoveMenu';
import { TableButtons } from './TableCard';

/** 고른 카드 위에 뜨는 막대. 위에 자리가 없으면 아래에 뜨고, 화면 밖으로는 안 나간다. */
export function SelectionBar({ nodes }: { nodes: CardNode[] }) {
  const selected = board.use((s) => s.selected);
  const cards = board.use((s) => s.cards);
  const editing = board.use((s) => s.editing);
  const [left, top, zoom] = useViewportStore((s) => s.transform);
  const height = useViewportStore((s) => s.height);
  const picked = selected.filter((id) => cards[id]);
  const places = picked.filter((id) => isCard(cards[id]));
  const only = picked.length === 1 ? cards[picked[0]] : null;
  // 선만 골랐으면 잇고 있는 두 카드 위에 띄운다
  const first = cards[picked[0]];
  const ids = new Set(places.length ? places : first?.type === 'line' ? [first.from, first.to] : []);
  const around = nodes.filter((n) => ids.has(n.id));
  if (!around.length || editing || around.some((n) => n.dragging || n.resizing)) return null;

  const x = (Math.min(...around.map((n) => n.position.x)) + Math.max(...around.map((n) => n.position.x + n.data.card.w))) / 2;
  const above = top + Math.min(...around.map((n) => n.position.y)) * zoom - 58;
  const below = top + Math.max(...around.map((n) => n.position.y + (n.measured?.height ?? n.data.card.h))) * zoom + 18;
  return (
    <div className="pointer-events-none absolute inset-x-2 top-2 bottom-24 z-10 @max-[766px]:bottom-32 [container-type:size]">
      <div
        role="group"
        aria-label="고른 카드"
        className="pointer-events-auto absolute flex w-max max-w-full flex-wrap items-center gap-1 rounded-xl border bg-white p-1 shadow-lg"
        style={{
          // translate의 %는 막대 크기, cqw와 cqh는 보드 크기다
          translate: `clamp(0px, ${left + x * zoom - 8}px - 50%, 100cqw - 100%) clamp(0px, ${(above >= 8 || below > height - 136 ? above : below) - 8}px, 100cqh - 100%)`,
        }}
      >
        {(Object.entries(COLORS) as [Color, string][]).map(([name, label]) => (
          <button
            key={name}
            type="button"
            title={label}
            aria-label={`색: ${label}`}
            aria-pressed={picked.every((id) => colorOf(cards[id]) === name)}
            onClick={() => edit(picked.map((id) => ({ id, set: { color: name } })))}
            data-color={name}
            className="size-6 rounded-full border-2 border-(--line) bg-(--fill) outline-offset-1 outline-primary focus-visible:outline-2 aria-pressed:outline-2"
          />
        ))}
        <span className="mx-1 h-5 w-px bg-border" />
        {only?.type === 'table' && <TableButtons id={picked[0]} rows={only.rows!} />}
        {only ? (
          <Button variant="ghost" size="icon-sm" title="글 고치기 (Enter)" aria-label="글 고치기" onClick={() => startEditing(picked[0])}>
            <Pencil />
          </Button>
        ) : (
          <span className="px-1 text-sm font-medium">{picked.length}개</span>
        )}
        {only && places.length > 0 && (
          <Button variant="ghost" size="icon-sm" title="댓글 달기" aria-label="댓글" onClick={() => openComments(picked[0])}>
            <MessageCirclePlus />
          </Button>
        )}
        {places.length > 0 && <MoveMenu />}
        <AskButtons />
        <Button variant="ghost" size="icon-sm" title="지우기 (Delete)" aria-label="고른 것 지우기" onClick={removeSelected}>
          <Trash2 />
        </Button>
      </div>
    </div>
  );
}
