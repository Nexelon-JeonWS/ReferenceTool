import { Fragment } from 'react';
import { Button } from '@/components/ui/button';
import { board } from '@/lib/board';
import { enter, pathTo } from '@/lib/subboards';

/** 서브보드 안에 있을 때 왼쪽 위에 보이는 길. 누르면 그 보드로 나간다. */
export function BoardPath() {
  const at = board.use((s) => s.at);
  const cards = board.use((s) => s.cards);
  if (!at) return null;
  const nameOf = (id: string) => cards[id].text || '서브보드';
  return (
    <nav
      aria-label="보드 길"
      className="absolute top-5 left-16 z-5 flex h-7 max-w-[calc(100%-5rem)] items-center overflow-hidden rounded-lg border bg-white px-1 text-sm shadow-md"
    >
      <Button variant="ghost" size="xs" className="text-sm" onClick={() => enter(null)}>
        전체
      </Button>
      {pathTo(cards, at).map((id) => (
        <Fragment key={id}>
          <span aria-hidden className="shrink-0 text-muted-foreground">›</span>
          {id === at ? (
            <b aria-current="page" title={nameOf(id)} className="max-w-60 truncate px-2">{nameOf(id)}</b>
          ) : (
            <Button variant="ghost" size="xs" title={nameOf(id)} className="max-w-40 min-w-0 shrink text-sm" onClick={() => enter(id)}>
              <span className="truncate">{nameOf(id)}</span>
            </Button>
          )}
        </Fragment>
      ))}
    </nav>
  );
}
