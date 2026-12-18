// 아직 안 보낸 말: 붙이기, 댓글, 보내기, 고치기.
import { board, showStatus } from './board';
import { docType, message, upload } from './files';
import { flush } from './save';
import { chatAction, EMPTY, talk, type Draft } from './talk';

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

function withComments({ text, comments }: Draft) {
  const quoted = comments.map(({ quote, note }) => `${quote.replace(/^/gm, '> ')}\n${note}`);
  return [text.trim(), ...quoted].filter(Boolean).join('\n\n');
}

// ---------- 보내기와 고치기 ----------

export async function say(body: object) {
  await flush(); // 방금 고친 카드도 AI가 보게 한다
  return chatAction('send', { ...body, selected: board.get().selected.join(', ') || null });
}

function takeDraft() {
  addComment(); // 쓰던 의견도 같이 간다
  const { draft } = talk.get();
  talk.set({ draft: EMPTY });
  return draft;
}

function join(drafts: Partial<Draft>[]): Draft {
  return {
    text: drafts.map((d) => d.text).filter(Boolean).join('\n'),
    images: drafts.flatMap((d) => d.images ?? []),
    docs: drafts.flatMap((d) => d.docs ?? []),
    comments: drafts.flatMap((d) => d.comments ?? []),
  };
}

/** 보내지 못한 말을 쓰던 말 앞에 되돌려 놓는다. 고치는 중이면 고친 뒤에 나온다. */
function giveBack(drafts: Partial<Draft>[]) {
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

export async function submit(now = false) {
  const draft = takeDraft(); // 먼저 비워서 두 번 보내지 않게 하고, 실패하면 되돌린다
  const { images, docs, comments } = draft;
  if (!draft.text.trim() && !images.length && !docs.length && !comments.length) return;
  const body = { text: withComments(draft), images, docs };
  const { editing } = talk.get();
  if (!editing) {
    if (!(await say({ ...body, now }))) giveBack([draft]);
    return;
  }
  talk.set({ editing: null, draft: editing.saved });
  await flush();
  if (await chatAction('edit', { id: editing.id, ...body })) return;
  if (talk.get().editing) return giveBack([draft]); // 그사이 다시 고치기를 눌렀다
  talk.set({ editing: { id: editing.id, saved: takeDraft() }, draft });
  checkEditing();
}

export async function stop() {
  const waiting = talk.get().chat?.queue ?? [];
  if (await chatAction('stop')) giveBack(waiting);
}
