import { ArrowUp, Paperclip, Square } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { MODELS } from '../../../model.mjs';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { board } from '@/lib/board';
import { attachFiles, cancelEdit, setDraft, toMessage } from '@/lib/draft';
import { stop, submit } from '@/lib/send';
import { chatAction, talk } from '@/lib/talk';
import { Attachments } from './Attachments';
import { Queue } from './Queue';
import { Usage } from './Usage';

const MOD = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl';

export function Composer() {
  const chat = talk.use((s) => s.chat);
  const text = talk.use((s) => s.draft.text);
  const sending = talk.use((s) => s.sending);
  const editing = talk.use((s) => s.editing);
  const picked = board.use((s) => s.selected.length);
  const input = useRef<HTMLTextAreaElement>(null);
  const files = useRef<HTMLInputElement>(null);

  // 단추를 누른 뒤처럼 초점이 없을 때도 Esc가 되게 창 전체에서 듣는다
  const editingId = editing?.id;
  useEffect(() => {
    if (!editingId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' || e.isComposing || (e.target as Element).closest('[role=listbox], [role=dialog], [data-comment], [data-rail], main')) return;
      e.stopPropagation();
      cancelEdit();
      input.current!.focus();
    };
    addEventListener('keydown', onKey, true); // 보드의 Esc보다 먼저 듣는다
    return () => removeEventListener('keydown', onKey, true);
  }, [editingId]);

  const about = picked > 1 ? `고른 ${picked}개에 대해 말하기` : picked ? '고른 카드에 대해 말하기' : 'AI에게 말하기';
  let placeholder = `${about} (그림은 ${MOD}+V)`;
  if (chat?.doing) placeholder = `Enter는 답이 끝난 뒤에, ${MOD}+Enter는 바로 보내요`;
  if (editing) placeholder = '고친 말을 써 주세요';

  return (
    <div className="@container shrink-0 border-t pt-3">
      <Queue queue={[...(chat?.queue ?? []), ...(chat?.doing ? sending.filter((m) => !m.id).map(toMessage) : [])]} />
      <form
        className="grid grid-cols-1 gap-2 px-3 pb-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {editing && (
          <p className="flex items-center justify-between text-sm font-medium text-accent-foreground">
            보낸 말을 고치는 중
            <Button type="button" variant="ghost" size="sm" onClick={cancelEdit}>취소</Button>
          </p>
        )}
        <Attachments />
        <div className="rounded-2xl border border-input bg-white transition-shadow focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30">
          <Textarea
            id="chat-input"
            ref={input}
            rows={3}
            aria-label="AI에게 할 말"
            placeholder={placeholder}
            className="max-h-[20vh] min-h-20 resize-none border-0 bg-transparent px-3.5 pt-3 text-[15px] shadow-none focus-visible:ring-0"
            value={text}
            onChange={(e) => setDraft({ text: e.target.value })}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return; // 한글 조합 중 Enter는 보내지 않는다
              if (e.code === 'Escape') e.currentTarget.blur();
              if (e.key !== 'Enter' || e.shiftKey) return;
              e.preventDefault();
              submit(e.ctrlKey || e.metaKey);
            }}
          />
          <div className="flex items-center gap-1 p-2">
            <Button type="button" variant="ghost" size="icon" title="파일 붙이기 (그림, .md, .txt)" aria-label="파일 붙이기" onClick={() => files.current!.click()}>
              <Paperclip />
            </Button>
            <input
              id="chat-files"
              ref={files}
              type="file"
              accept="image/*,.md,.markdown,.txt"
              multiple
              hidden
              onChange={(e) => {
                attachFiles([...(e.target.files ?? [])]);
                e.target.value = ''; // 뺐던 파일을 다시 골라도 알아채게 한다
              }}
            />
            {/* 목록 부품은 빈 값을 못 써서 기본 모델을 default로 부른다 */}
            <Select value={chat?.model || 'default'} onValueChange={(v) => chatAction('model', { model: v === 'default' ? '' : v })}>
              <SelectTrigger size="sm" aria-label="모델" className="min-w-0 border-0 hover:bg-muted">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" side="top" align="start">
                {Object.entries(MODELS).map(([value, label]) => (
                  <SelectItem key={value} value={value || 'default'} className="py-2 pl-2.5">{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="flex-1" />
            {chat?.doing && (
              <Button type="button" variant="destructive" title="멈추기" onClick={stop}>
                <Square className="fill-current" /> <span className="@max-[340px]:sr-only">멈추기</span>
              </Button>
            )}
            <Button size="icon" title="보내기 (Enter)" aria-label="보내기">
              <ArrowUp />
            </Button>
          </div>
        </div>
        <div className="flex justify-end gap-3 empty:hidden">
          <Usage usage={chat?.usage ?? null} />
        </div>
      </form>
    </div>
  );
}
