// AI가 답을 쓰는 모양을 보고 고치는 창.
import { PencilRuler } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { chatAction } from '@/lib/talk';

export function AnswerFormat({ format, defaultFormat }: { format: string; defaultFormat: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null); // 고치던 글. 닫아도 남는다
  const text = draft ?? format;

  const save = async () => {
    // 비워서 보내면 서버가 처음 형식으로 되돌린다
    if (!(await chatAction('format', { text: text === defaultFormat ? '' : text }))) return;
    setDraft((now) => (now === draft ? null : now));
    setOpen(false);
  };

  return (
    // modal이 아니면 보드를 눌러도 안 닫힌다 (보드가 누르기를 중간에 막는다)
    <Popover.Root modal open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button variant="outline" size="icon-lg" title="답변 형식" aria-label="답변 형식">
          <PencilRuler />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={8}
          aria-label="답변 형식"
          onEscapeKeyDown={(e) => e.isComposing && e.preventDefault()}
          onKeyDown={(e) => {
            e.stopPropagation(); // 단추에 초점이 있을 때 보드가 자판을 먹지 않게
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) save();
          }}
          className="z-30 grid w-96 max-w-[calc(100vw-16px)] gap-2 rounded-xl border bg-white p-3 shadow-lg outline-none"
        >
          <p className="text-sm break-keep text-muted-foreground">AI가 답을 쓰는 모양이에요. 고치면 다음 답부터 바뀌어요</p>
          <Textarea aria-label="답변 형식 글" className="max-h-[50vh] min-h-40 resize-none [scrollbar-width:thin]" value={text} onChange={(e) => setDraft(e.target.value)} />
          <div className="flex justify-end gap-2">
            {text !== defaultFormat && <Button variant="ghost" onClick={() => setDraft(defaultFormat)}>처음대로</Button>}
            <Button disabled={text === format} onClick={save}>저장</Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
