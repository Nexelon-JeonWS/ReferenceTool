import { cn } from 'cn';
import { Layers, LogIn } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { board, isCard, type Card } from '@/lib/board';
import { cardsIn, enter } from '@/lib/subboards';
import { Editor } from './Editor';

/** 서브보드 카드의 속: 이름, 안의 카드 수, 들어가기 단추 */
export function SubBoardCard({ id, card, far }: { id: string; card: Card; far: boolean }) {
  const editing = board.use((s) => s.editing === id);
  const cards = board.use((s) => s.cards);
  const count = useMemo(() => Object.values(cardsIn(cards, id)).filter(isCard).length, [cards, id]);
  return (
    <div className="absolute inset-0 flex flex-col justify-between gap-1 overflow-hidden rounded-[inherit] p-3.5 text-(--ink)">
      <div className={cn('flex min-h-0 gap-2 leading-tight font-bold', far ? 'text-[30px]' : 'text-[19px]')}>
        {!far && <Layers className="size-5.5 shrink-0" />}
        {editing ? (
          <Editor id={id} card={card} label="서브보드 이름" />
        ) : (
          <span className={cn(far ? 'line-clamp-2' : 'line-clamp-3', !card.text && 'opacity-50')}>{card.text || '서브보드'}</span>
        )}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-2 text-sm">
        <span className="truncate">카드 {count}장</span>
        <Button
          variant="outline"
          size="xs"
          className="nodrag nopan text-foreground"
          onClick={(e) => {
            e.stopPropagation(); // 들어간 뒤에 이 카드가 골라지지 않게
            enter(id);
          }}
        >
          <LogIn /> 들어가기
        </Button>
      </div>
    </div>
  );
}
