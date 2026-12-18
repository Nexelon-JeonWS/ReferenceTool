import { useReactFlow } from '@xyflow/react';
import { useState, type PointerEvent } from 'react';
import { SIZES } from '../../../model.mjs';
import { board, startEditing } from '@/lib/board';
import { addCard } from '@/lib/cards';

const EMPTY_ROWS = Array(3).fill(Array(3).fill(''));

/** 메모나 도형 도구로 눌러서 놓거나 끌어서 그린다. */
export function useDrawing() {
  const flow = useReactFlow();
  const [drawing, setDrawing] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const startDrawing = (e: PointerEvent) => {
    const { tool } = board.get();
    const target = e.target as Element;
    if (tool === 'select' || tool === 'box' || e.button !== 0 || !target.closest('.react-flow__renderer') || target.closest('textarea')) return;
    const start = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    const at = { x: Math.round(start.x), y: Math.round(start.y) };
    const sizeAt = (now: globalThis.PointerEvent) => {
      if (Math.hypot(now.clientX - e.clientX, now.clientY - e.clientY) < 4) return null; // 손떨림은 클릭으로 본다
      const to = flow.screenToFlowPosition({ x: now.clientX, y: now.clientY });
      return { w: Math.max(20, Math.round(to.x - start.x)), h: Math.max(20, Math.round(to.y - start.y)) };
    };
    const move = (now: globalThis.PointerEvent) => {
      const size = sizeAt(now);
      setDrawing(size && { ...at, ...size });
    };
    const end = (now: globalThis.PointerEvent) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      setDrawing(null);
      // 이어서 오는 click이 빈 곳을 누른 것으로 되어 고르기를 풀기 때문에 그 뒤에 놓는다
      setTimeout(() => {
        board.set({ tool: 'select' });
        if (now.type === 'pointercancel') return;
        const [w, h] = SIZES[tool];
        const id = addCard({ type: tool, ...at, w, h, ...sizeAt(now), ...(tool === 'table' && { rows: EMPTY_ROWS }) });
        if (tool === 'note' || tool === 'text' || tool === 'section' || tool === 'board') startEditing(id);
      });
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  };
  return { drawing, startDrawing };
}
