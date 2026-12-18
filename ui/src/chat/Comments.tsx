// AI 답의 글을 골라 다는 댓글. 보낼 때 할 말 뒤에 붙는다.
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { addComment, setDraft } from '@/lib/draft';
import { talk } from '@/lib/talk';
import { PickButton } from './PickButton';

const focusInput = () => document.getElementById('chat-input')?.focus();

function CommentForm({ quote, note }: { quote: string; note: string }) {
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => input.current!.focus(), [quote]);
  const finish = () => {
    if (!note.trim()) return;
    addComment();
    focusInput();
  };
  const cancel = () => {
    talk.set({ comment: null });
    focusInput();
  };
  return (
    <form
      data-comment
      className="sticky bottom-0 mx-3 mb-3 grid gap-2 rounded-xl bg-accent p-3"
      onSubmit={(e) => {
        e.preventDefault();
        finish();
      }}
    >
      <q className="line-clamp-3 border-l-3 border-primary/50 pl-2 text-sm whitespace-pre-wrap text-muted-foreground [quotes:none]">{quote}</q>
      <Textarea
        ref={input}
        rows={2}
        aria-label="고른 글에 대한 의견"
        placeholder="이 글에 대한 의견"
        className="min-h-0 resize-none bg-white text-[15px]"
        value={note}
        onChange={(e) => talk.set({ comment: { quote, note: e.target.value } })}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.code === 'Escape') {
            cancel();
          } else if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            finish();
          }
        }}
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={cancel}>취소</Button>
        <Button>댓글 달기</Button>
      </div>
    </form>
  );
}

export function Comments() {
  const comment = talk.use((s) => s.comment);
  const comments = talk.use((s) => s.draft.comments);
  return (
    <>
      <PickButton />
      <div className="max-h-[35vh] overflow-y-auto [scrollbar-width:thin]">
        {comments.length > 0 && (
          <ul aria-label="보낼 댓글" className="grid grid-cols-1 gap-1.5 px-3 pb-3">
            {comments.map((c, i) => (
              <li key={i} className="flex items-center gap-2 rounded-lg bg-accent py-1.5 pr-1 pl-3 text-sm">
                <span className="min-w-0 flex-1">
                  <q className="block truncate text-muted-foreground [quotes:none]">{c.quote}</q>
                  <span className="block truncate font-medium">{c.note}</span>
                </span>
                <Button variant="ghost" size="icon-sm" aria-label="댓글 빼기" onClick={() => setDraft({ comments: comments.filter((other) => other !== c) })}>
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {comment && <CommentForm {...comment} />}
      </div>
    </>
  );
}
