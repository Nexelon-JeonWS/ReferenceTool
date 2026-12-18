// 카드에 다는 댓글: 카드 아래 개수 단추와, 누르면 카드 옆에 뜨는 창.
import { MessageCircle, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { board, colorOf, newId, type Cards, type Comment } from '@/lib/board';
import { edit } from '@/lib/history';
import { createStore } from '@/lib/store';

const popup = createStore({
  open: null as string | null, // 창이 열린 카드
  drafts: {} as Record<string, string>, // 카드마다 쓰던 글
});

export const openComments = (cardId: string) => popup.set({ open: cardId });

const commentsOn = (cards: Cards, cardId: string) =>
  Object.entries(cards).filter((entry): entry is [string, Comment] => entry[1].type === 'comment' && entry[1].on === cardId);

const ROOM = 340; // 창 폭과 둘레 빈틈

/** 창을 붙일 자리. 카드가 화면보다 크거나 밖에 있어도 창은 보드 안에 다 보이게 한다. */
function placeFor(card: Element) {
  const stage = document.querySelector('main')!.getBoundingClientRect();
  const box = card.getBoundingClientRect();
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
  const left = clamp(box.left, stage.left, stage.right);
  const top = clamp(box.top, stage.top, stage.bottom);
  const right = clamp(box.right, left, left - stage.left < ROOM ? stage.right - ROOM : stage.right);
  return new DOMRect(left, top, right - left, clamp(box.bottom, top, stage.bottom) - top);
}

function CommentList({ id }: { id: string }) {
  const comments = commentsOn(board.use((s) => s.cards), id);
  const draft = popup.use((s) => s.drafts[id] ?? '');
  const list = useRef<HTMLUListElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const setDraft = (text: string) => popup.set({ drafts: { ...popup.get().drafts, [id]: text } });

  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [comments.length]);
  useLayoutEffect(() => input.current!.focus(), []);
  // 보드가 누르기를 중간에 막아서 Popover는 바깥 누르기를 모른다. 먼저 듣고 닫는다
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (!(e.target as Element).closest('[data-comments]')) popup.set({ open: null });
    };
    addEventListener('pointerdown', down, true);
    return () => removeEventListener('pointerdown', down, true);
  }, []);

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    // 숫자로만 된 id는 cards에서 맨 앞으로 가서 순서가 바뀐다
    edit([{ id: `c-${newId()}`, set: { type: 'comment', by: 'me', on: id, text, color: null } }]);
    setDraft('');
  };

  return (
    <>
      {comments.length > 0 && (
        <ul ref={list} aria-label="카드 댓글" className="grid max-h-60 grid-cols-1 gap-2 overflow-y-auto [scrollbar-width:thin]">
          {comments.map(([commentId, c]) => (
            <li key={commentId} data-color={colorOf(c)} className="flex items-start gap-2 rounded-lg bg-(--fill) py-1.5 pr-1 pl-2.5 text-sm">
              <b className="shrink-0 text-(--ink)">{c.by === 'me' ? '나' : 'AI'}</b>
              <span className="min-w-0 flex-1 break-keep whitespace-pre-wrap wrap-anywhere">{c.text}</span>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="댓글 지우기"
                onClick={() => {
                  edit([{ id: commentId, set: null }]);
                  input.current!.focus();
                }}
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Textarea
        ref={input}
        rows={2}
        aria-label="카드에 달 댓글"
        placeholder="댓글을 쓰고 Enter"
        className="max-h-32 min-h-0 resize-none"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          add();
        }}
      />
    </>
  );
}

export function CardComments({ id }: { id: string }) {
  const count = board.use((s) => commentsOn(s.cards, id).length);
  const open = popup.use((s) => s.open === id);
  const card = useRef<HTMLSpanElement>(null);
  const place = useRef({ getBoundingClientRect: () => placeFor(card.current!) });
  return (
    <Popover.Root open={open} onOpenChange={(now) => popup.set({ open: now ? id : null })}>
      <span ref={card} className="pointer-events-none absolute inset-0" />
      <Popover.Anchor virtualRef={place} />
      {count > 0 && (
        <Popover.Trigger
          data-comments
          aria-label={`댓글 ${count}개`}
          onDoubleClick={(e) => e.stopPropagation()} // 카드 글 고치기가 열리지 않게
          className="nodrag nopan absolute -bottom-3 left-2 flex h-6 items-center gap-1 rounded-full border border-(--line) bg-white px-2 text-xs font-bold text-(--ink) outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <MessageCircle className="size-3.5" /> {count}
        </Popover.Trigger>
      )}
      <Popover.Portal>
        <Popover.Content
          data-comments
          side="right"
          align="start"
          sideOffset={10}
          collisionPadding={8}
          collisionBoundary={document.querySelector('main')}
          updatePositionStrategy="always" // 보드를 옮기거나 확대해도 따라간다
          aria-label="카드 댓글 창"
          onOpenAutoFocus={(e) => e.preventDefault()} // 지우기 단추가 아니라 쓰는 칸에 초점을 둔다
          onEscapeKeyDown={(e) => e.isComposing && e.preventDefault()}
          // 창은 카드 밖에 그려도 React 이벤트는 카드로 올라간다. 보드가 누르기와 자판을 먹지 않게 막는다
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="z-30 grid w-80 gap-2 rounded-xl border bg-white p-3 shadow-lg outline-none"
        >
          <CommentList id={id} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
