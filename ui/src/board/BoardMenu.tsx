import { Menu } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Export } from './Export';
import { Snapshots } from './Snapshots';

/** 보드 왼쪽 위 메뉴: 되돌아갈 지점, 기획서로 내보내기 */
export function BoardMenu() {
  const [open, setOpen] = useState(false);
  // 보드가 누르기를 중간에 막아서 Popover는 바깥 누르기를 모른다. 먼저 듣고 닫는다
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (!(e.target as Element).closest('[data-board-menu]')) setOpen(false);
    };
    addEventListener('pointerdown', down, true);
    return () => removeEventListener('pointerdown', down, true);
  }, []);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      {/* 고른 카드 막대(z-10)가 왼쪽 위에 오면 막대가 위에 보인다 */}
      <Popover.Trigger asChild>
        <Button data-board-menu variant="outline" size="icon-lg" title="보드 메뉴" aria-label="보드 메뉴" className="absolute top-4 left-4 z-5 shadow-md">
          <Menu className="size-[18px]" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          data-board-menu
          align="start"
          sideOffset={8}
          collisionPadding={8}
          aria-label="보드 메뉴"
          onEscapeKeyDown={(e) => e.isComposing && e.preventDefault()}
          onKeyDown={(e) => e.stopPropagation()} // 카드 자판이 먹지 않게
          className="z-30 grid w-88 gap-3 rounded-xl border bg-white p-3 shadow-lg outline-none"
        >
          <Snapshots close={() => setOpen(false)} />
          <hr />
          <Export />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
