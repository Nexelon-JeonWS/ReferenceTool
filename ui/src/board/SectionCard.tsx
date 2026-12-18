import { useViewportStore } from '@xyflow/react';
import { cn } from 'cn';
import { board, type Card } from '@/lib/board';
import { Editor } from './Editor';

/** 구역의 속: 이름 줄. 구역은 이 줄만 잡힌다. */
export function SectionCard({ id, card, far }: { id: string; card: Card; far: boolean }) {
  const editing = board.use((s) => s.editing === id);
  const zoom = useViewportStore((s) => (far ? s.transform[2] : 1));
  return (
    // 멀리서는 커진 이름이 안의 카드에 가리지 않게 틀 위로 올린다
    <div
      className={cn('pointer-events-auto absolute inset-x-0 px-4 leading-tight font-bold text-(--ink)', far ? 'bottom-full' : 'top-0 py-2.5')}
      style={{ fontSize: far ? 15 / zoom : 19 }}
    >
      {editing ? <Editor id={id} card={card} label="구역 이름" /> : <p className={card.text ? 'truncate' : 'opacity-50'}>{card.text || '구역'}</p>}
    </div>
  );
}
