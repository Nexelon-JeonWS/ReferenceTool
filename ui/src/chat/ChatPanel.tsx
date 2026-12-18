import { cn } from 'cn';
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { chatAction, talk } from '@/lib/talk';
import { AnswerFormat } from './AnswerFormat';
import { Comments } from './Comments';
import { Composer } from './Composer';
import { MessageRail } from './MessageRail';
import { Messages } from './Messages';
import { ResizeHandle } from './ResizeHandle';

function Doing({ text, since }: { text: string; since: number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <p className="flex items-center gap-2 px-4 pb-3 text-sm text-muted-foreground">
      <span className="size-2 shrink-0 animate-pulse rounded-full bg-primary" />
      <span className="truncate" title={text}>{text}</span>
      <span className="ml-auto shrink-0 tabular-nums">{Math.max(0, Math.round((Date.now() - since) / 1000))}초</span>
    </p>
  );
}

export function ChatPanel({ open }: { open: boolean }) {
  const chat = talk.use((s) => s.chat);
  const sending = talk.use((s) => s.sending);
  const doing = chat?.doing ?? (sending.length ? { text: '보내고 있어요', since: sending[0].since } : null);
  return (
    // 접어도 쓰던 글과 읽던 자리를 잃지 않게 숨기기만 한다
    <aside id="chat" aria-label="AI 대화" className={cn('relative shrink-0 flex-col border-l bg-white', open ? 'flex' : 'hidden')}>
      <ResizeHandle />
      <header className="flex items-center gap-2 border-b p-3">
        <Select value={chat?.current ?? ''} disabled={!chat || !!doing} onValueChange={(id) => chatAction('open', { id })}>
          <SelectTrigger aria-label="지난 대화" className="h-9! min-w-0 flex-1 font-semibold">
            <SelectValue placeholder="대화를 불러오고 있어요" />
          </SelectTrigger>
          <SelectContent position="popper" align="start" className="max-h-96 w-(--radix-select-trigger-width)">
            {chat?.chats.toReversed().map(({ id, title }) => (
              <SelectItem key={id} value={id} className="py-2 pl-2.5 *:min-w-0">
                <span className="truncate">{title}</span>
              </SelectItem>
            ))}
            {chat?.chats.length === 1 && <p className="px-2.5 py-2 text-sm text-muted-foreground">지난 대화가 아직 없어요</p>}
          </SelectContent>
        </Select>
        <Button variant="outline" size="lg" disabled={!chat || !!doing} onClick={() => chatAction('new')}>
          <Plus /> 새 대화
        </Button>
        {chat && <AnswerFormat format={chat.format} defaultFormat={chat.defaultFormat} />}
      </header>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {chat && <Messages chat={chat} />}
        {chat && <MessageRail messages={chat.messages} />}
      </div>
      {doing && <Doing {...doing} />}
      <Comments />
      <Composer />
    </aside>
  );
}
