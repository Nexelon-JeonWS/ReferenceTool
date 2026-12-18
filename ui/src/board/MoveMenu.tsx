import { Layers } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { board, isCard } from '@/lib/board';
import { bundle, canMoveTo, moveTo, onlySection, unbundle } from '@/lib/move';
import { pathTo } from '@/lib/subboards';

/** 고른 카드를 서브보드로 묶고, 옮기고, 푸는 목록 */
export function MoveMenu() {
  const [open, setOpen] = useState(false);
  // 보드가 누르기를 중간에 막아서 메뉴는 바깥 누르기를 모른다. 먼저 듣고 닫는다
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (!(e.target as Element).closest('[data-move-menu]')) setOpen(false);
    };
    addEventListener('pointerdown', down, true);
    return () => removeEventListener('pointerdown', down, true);
  }, []);
  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenu.Trigger asChild>
        <Button data-move-menu variant="ghost" size="sm" className="px-1.5" title="서브보드로 묶거나 옮기기">
          <Layers /> 서브보드
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          data-move-menu
          align="start"
          sideOffset={8}
          collisionPadding={8}
          onKeyDown={(e) => e.stopPropagation()} // 카드 자판이 먹지 않게
          className="z-30 max-h-[min(20rem,var(--radix-dropdown-menu-content-available-height))] max-w-80 min-w-48 overflow-y-auto rounded-xl border bg-white p-1 shadow-lg outline-none"
        >
          <Items />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** 열려 있는 동안에만 갈 수 있는 곳을 센다. */
function Items() {
  const cards = board.use((s) => s.cards);
  const selected = board.use((s) => s.selected);
  const picked = selected.filter((id) => isCard(cards[id]));
  const only = picked.length === 1 ? picked[0] : null;
  const name = (id: string) => cards[id].text.trim() || '서브보드';
  const places = Object.keys(cards).filter((id) => canMoveTo(cards, picked, id));
  const item = (label: string, run: () => void, key = label) => (
    <DropdownMenu.Item key={key} onSelect={run} className="cursor-pointer truncate rounded-lg px-2.5 py-1.5 text-sm outline-none focus:bg-accent focus:text-accent-foreground">
      {label}
    </DropdownMenu.Item>
  );
  const canLeave = canMoveTo(cards, picked, null);
  return (
    <>
      {item(onlySection(cards, selected) ? '서브보드로 바꾸기' : '새 서브보드로 묶기', bundle)}
      {only && cards[only].type === 'board' && item('구역으로 풀기', () => unbundle(only))}
      {(canLeave || places.length > 0) && (
        <DropdownMenu.Label className="mt-1 border-t px-2.5 pt-2 pb-1 text-xs text-muted-foreground">옮길 곳</DropdownMenu.Label>
      )}
      {canLeave && item('전체 보드로', () => moveTo(null))}
      {places.map((id) => item(pathTo(cards, id).map(name).join(' › '), () => moveTo(id), id))}
    </>
  );
}
