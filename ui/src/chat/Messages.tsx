import { Sparkles } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useLayoutEffect, useRef } from 'react';
import { toMessage } from '@/lib/draft';
import { talk, type Chat } from '@/lib/talk';
import { Choices, UndoCards } from './AnswerButtons';
import { Bubble } from './Bubble';
import { pickedText } from './PickButton';

/** 답을 고르거나 의견을 쓰는 중인가 */
const isCommenting = () => !!talk.get().comment || !!pickedText();

export function Messages({ chat }: { chat: Chat }) {
  const { current } = chat;
  const sending = talk.use((s) => s.sending);
  let { messages } = chat;
  for (const m of sending) {
    if (!m.id && chat.doing) continue; // 기다리는 말 쪽에 보인다
    const old = messages.findIndex((other) => m.id && other.id === m.id);
    messages = [...(old < 0 ? messages : messages.slice(0, old)), toMessage(m)];
  }
  const box = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const height = useRef(0);
  const last = messages.at(-1);
  const lastMine = messages.findLastIndex((m) => m.by === 'me');

  // 새 말이 오면 맨 아래로 간다. 답을 고르거나 의견을 쓰는 중이면 읽던 자리를 지킨다
  const key = `${current} ${messages.length} ${last?.text}`;
  useLayoutEffect(() => {
    if (!isCommenting()) box.current!.scrollTop = box.current!.scrollHeight;
  }, [key]);
  // 대기열 때문에 높이가 줄거나 그림이 늦게 떠도 맨 아래는 맨 아래에 둔다
  const stay = () => {
    if (atBottom.current && !isCommenting()) box.current!.scrollTop = box.current!.scrollHeight;
  };
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => {
      height.current = box.current!.clientHeight;
      stay();
    });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  return (
    <div
      ref={box}
      id="messages"
      role="log"
      onLoadCapture={stay}
      onScroll={({ currentTarget: el }) => {
        // 높이가 막 바뀌었으면 stay가 자리를 맞춘 뒤에 다시 본다
        if (el.clientHeight === height.current) atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 5;
      }}
      className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-4 pr-7 [scrollbar-width:thin]"
    >
      <AnimatePresence key={current} initial={false}>
        {messages.map((m, i) => (
          <Bubble key={i} {...m} canEdit={i === lastMine && !sending.length} />
        ))}
      </AnimatePresence>
      {!!last?.choices?.length && <Choices key={`${key} 고르기`} choices={last.choices} />}
      {!!last?.undo?.length && <UndoCards key={key} undo={last.undo} />}
      {!messages.length && (
        <div className="m-auto max-w-64 text-center break-keep text-muted-foreground">
          <Sparkles className="mx-auto mb-3 size-8 text-primary" />
          <b className="mb-1 block text-foreground">보드를 같이 보는 AI예요</b>
          카드를 고르고 말하면 그 카드 얘기로 알아들어요.
        </div>
      )}
    </div>
  );
}
