import { useReactFlow, useViewportStore } from '@xyflow/react';
import { BoxSelect, Circle, Frame, Layers, Maximize, MessageSquare, MousePointer2, Redo2, Square, StickyNote, Table, Trash2, Type, Undo2, ZoomIn, ZoomOut, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { board, type Tool } from '@/lib/board';
import { removeSelected } from '@/lib/cards';
import { redo, undo } from '@/lib/history';
import { FIT } from './view';

const TOOLS: [Tool, string, string, LucideIcon][] = [
  ['select', '선택', '선택 (V)', MousePointer2],
  ['box', '여러 개', '끌어서 여러 개 고르기 (M, 또는 Shift+끌기)', BoxSelect],
  ['note', '메모', '메모 (N)', StickyNote],
  ['rect', '네모', '네모 (R)', Square],
  ['ellipse', '원', '원 (O)', Circle],
  ['text', '글', '글 (T)', Type],
  ['table', '표', '표 (B)', Table],
  ['section', '구역', '구역 (S)', Frame],
  ['board', '서브보드', '서브보드 (F)', Layers],
];

function Tip({ text, children }: { text: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  );
}

const Gap = () => <span className="mx-1 h-7 w-px shrink-0 bg-border" />;

export function Toolbar({ chatOpen, toggleChat }: { chatOpen: boolean; toggleChat: () => void }) {
  const tool = board.use((s) => s.tool);
  const canUndo = board.use((s) => s.canUndo);
  const canRedo = board.use((s) => s.canRedo);
  const picked = board.use((s) => s.selected.length > 0);
  const zoom = useViewportStore((s) => s.transform[2]);
  const flow = useReactFlow();

  const icon = (label: string, keys: string, Icon: LucideIcon, onClick: () => void, enabled = true) => (
    <Tip text={keys ? `${label} (${keys})` : label}>
      {/* 꺼진 단추에도 설명이 뜨게 감싼다 */}
      <span>
        <Button variant="ghost" size="icon-lg" aria-label={label} disabled={!enabled} onClick={onClick}>
          <Icon className="size-[18px]" />
        </Button>
      </span>
    </Tip>
  );

  return (
    // 대화창을 넓혀 보드가 좁아지면 글씨를 숨기고, 그래도 좁으면 두 줄이 된다
    <div className="@container pointer-events-none absolute inset-x-2 bottom-4 z-10 flex justify-center">
      <div
        role="toolbar"
        aria-label="도구"
        className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-0.5 rounded-2xl border bg-white p-1.5 shadow-[0_6px_24px_rgb(0_0_0/12%)]"
      >
        {TOOLS.map(([name, label, tip, Icon]) => (
          <Tip key={name} text={tip}>
            <button
              type="button"
              aria-label={label}
              aria-pressed={tool === name}
              onClick={() => board.set({ tool: name })}
              className="flex min-w-13 shrink-0 @max-[900px]:min-w-9 flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-xs font-medium whitespace-nowrap text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-primary aria-pressed:text-white"
            >
              <Icon className="size-5" />
              <span className="@max-[900px]:hidden">{label}</span>
            </button>
          </Tip>
        ))}
        <Gap />
        {icon('되돌리기', 'Ctrl+Z', Undo2, undo, canUndo)}
        {icon('다시', 'Ctrl+Shift+Z', Redo2, redo, canRedo)}
        {icon('지우기', 'Delete', Trash2, removeSelected, picked)}
        <Gap />
        {icon('작게 보기', '', ZoomOut, () => flow.zoomOut())}
        <output className="w-11 shrink-0 text-center text-sm font-medium tabular-nums">{Math.round(zoom * 100)}%</output>
        {icon('크게 보기', '', ZoomIn, () => flow.zoomIn())}
        {icon('전체 보기', '1', Maximize, () => flow.fitView(FIT))}
        <Gap />
        <Button variant={chatOpen ? 'secondary' : 'default'} size="lg" aria-controls="chat" aria-expanded={chatOpen} onClick={toggleChat}>
          <MessageSquare /> AI 대화
        </Button>
      </div>
    </div>
  );
}
