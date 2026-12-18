import { useReactFlow } from '@xyflow/react';
import { useEffect } from 'react';
import { board, isCard, select, startEditing, type Tool } from '@/lib/board';
import { moveSelected, removeSelected } from '@/lib/cards';
import { redo, undo } from '@/lib/history';
import { cardsIn } from '@/lib/subboards';
import { duplicate } from './clipboard';
import { FIT } from './view';

// 한글 자판에서도 되도록 글자(e.key)가 아니라 자판 위치(e.code)로 읽는다
const TOOL_KEYS: Record<string, Tool> = { KeyV: 'select', KeyM: 'box', KeyN: 'note', KeyR: 'rect', KeyO: 'ellipse', KeyT: 'text', KeyB: 'table', KeyS: 'section', KeyF: 'board' };
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] };

export function useKeys() {
  const flow = useReactFlow();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as Element;
      if (e.defaultPrevented || e.altKey || target.closest('#chat, textarea, input, [role=listbox]')) return;
      const { selected, cards, at } = board.get();
      if (e.ctrlKey || e.metaKey) {
        if (e.code === 'KeyZ' && !e.shiftKey) undo();
        else if (e.code === 'KeyY' || e.code === 'KeyZ') redo();
        else if (e.code === 'KeyA') select(Object.keys(cardsIn(cards, at)).filter((id) => isCard(cards[id])));
        else if (e.code === 'KeyD') duplicate();
        else return;
      } else if (TOOL_KEYS[e.code]) board.set({ tool: TOOL_KEYS[e.code] });
      else if (e.code === 'Digit1') flow.fitView(FIT);
      else if (e.code === 'Escape') {
        board.set({ tool: 'select' });
        select([]);
      } else if (!selected.length || !getSelection()!.isCollapsed) return; // 대화 글을 고르는 중엔 카드를 안 건드린다
      else if (e.code === 'Delete' || e.code === 'Backspace') removeSelected();
      else if (e.code === 'Enter' && selected.length === 1 && !target.closest('button')) startEditing(selected[0]);
      else if (ARROWS[e.code]) moveSelected(...ARROWS[e.code]);
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [flow]);
}
