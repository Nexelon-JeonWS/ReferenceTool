// 쓰는 중인 말: 붙이기, 댓글, 보낸 말 고치기. 보내기는 send.ts가 한다.
import { showStatus } from './board';
import { docType, message, upload } from './files';
import { EMPTY, talk, type Draft, type Message, type Sending } from './talk';

export const setDraft = (patch: Partial<Draft>) => talk.set({ draft: { ...talk.get().draft, ...patch } });

export async function attachFiles(files: File[]) {
  for (const file of files) {
    try {
      const src = await upload(file);
      const { images, docs } = talk.get().draft;
      setDraft(docType(file) ? { docs: [...docs, { src, name: file.name }] } : { images: [...images, src] });
    } catch (err) {
      showStatus(`파일을 붙이지 못했어요. (${message(err)})`);
    }
  }
}

// ---------- 댓글 ----------

/** 쓰던 의견을 쌓고 창을 닫는다. */
export function addComment() {
  const { comment, draft } = talk.get();
  if (!comment) return;
  const note = comment.note.trim();
  talk.set({ comment: null });
  if (note) setDraft({ comments: [...draft.comments, { quote: comment.quote, note }] });
}

export function withComments({ text, comments }: Draft) {
  const quoted = comments.map(({ quote, note }) => `${quote.replace(/^/gm, '> ')}\n${note}`);
  return [text.trim(), ...quoted].filter(Boolean).join('\n\n');
}

/** 보내는 중인 말을 대화에 보일 모양으로 */
export const toMessage = (m: Sending): Message => ({ by: 'me', text: withComments(m), images: m.images, docs: m.docs });

// ---------- 보낸 말 고치기 ----------

export function takeDraft() {
  addComment(); // 쓰던 의견도 같이 간다
  const { draft } = talk.get();
  talk.set({ draft: EMPTY });
  return draft;
}

export function join(drafts: Partial<Draft>[]): Draft {
  return {
    text: drafts.map((d) => d.text).filter(Boolean).join('\n'),
    images: drafts.flatMap((d) => d.images ?? []),
    docs: drafts.flatMap((d) => d.docs ?? []),
    comments: drafts.flatMap((d) => d.comments ?? []),
  };
}

/** 보내지 못한 말을 쓰던 말 앞에 되돌려 놓는다. 고치는 중이면 고친 뒤에 나온다. */
export function giveBack(drafts: Partial<Draft>[]) {
  const { editing, draft } = talk.get();
  if (editing) talk.set({ editing: { ...editing, saved: join([...drafts, editing.saved]) } });
  else talk.set({ draft: join([...drafts, draft]) });
}

const lastMine = () => talk.get().chat?.messages.findLast((m) => m.by === 'me');

export function startEdit() {
  const mine = lastMine();
  if (!mine?.id) return;
  if (talk.get().editing?.id !== mine.id) {
    const saved = takeDraft();
    talk.set({ editing: { id: mine.id, saved }, draft: join([mine]) });
  }
  document.getElementById('chat-input')!.focus();
}

export function cancelEdit() {
  const { editing } = talk.get();
  if (!editing) return;
  const { comments } = takeDraft(); // 고치는 동안 단 댓글은 남긴다
  talk.set({ editing: null, draft: join([editing.saved, { comments }]) });
}

/** 고치던 말이 더는 마지막 말이 아니면 새로 보낼 말로 남긴다. */
export function checkEditing() {
  const { editing } = talk.get();
  if (!editing || lastMine()?.id === editing.id) return;
  const edited = takeDraft();
  talk.set({ editing: null, draft: join([edited, editing.saved]) });
  showStatus('대화가 바뀌어서 앞말을 고칠 수 없어요. 쓰던 글은 입력칸에 있어요.');
}
