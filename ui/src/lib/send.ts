// 쓴 말 보내기. 보드 사진을 찍느라 몇 초 걸릴 수 있어 쓴 순서대로 하나씩 보낸다.
import { board } from './board';
import { checkEditing, giveBack, join, takeDraft, withComments } from './draft';
import { flush } from './save';
import { chatAction, EMPTY, talk, type Draft, type Sending } from './talk';
import { captureBoard } from './view';

function send(words: Draft & Pick<Sending, 'id' | 'now'>) {
  const { sending } = talk.get();
  const selected = board.get().selected.join(', ') || null;
  talk.set({ sending: [...sending, { ...words, selected, at: board.get().at, since: Date.now() }] });
  if (sending.every((m) => m.sent)) sendAll();
}

async function sendAll() {
  for (let next; (next = talk.get().sending.find((m) => !m.sent)); ) {
    await flush(); // 방금 고친 카드도 AI가 보게 한다
    const view = await captureBoard().catch(() => false); // 사진을 못 찍어도 말은 보낸다
    const { id, now, images, docs, selected, at } = next;
    const words = { text: withComments(next), images, docs, view, at };
    if (!(await (id ? chatAction('edit', { id, ...words }) : chatAction('send', { ...words, now, selected })))) return takeBack();
    // 새 대화를 불러올 때 함께 치워서 말이 깜빡이지 않게 한다 (chat.ts)
    talk.set({ sending: talk.get().sending.map((m) => (m === next ? { ...m, sent: true } : m)) });
  }
}

/** 못 보낸 말과 그 뒤에 기다리던 말을 순서대로 입력칸에 되돌린다. */
function takeBack() {
  const { sending, editing } = talk.get();
  const [failed, ...rest] = sending.filter((m) => !m.sent);
  talk.set({ sending: sending.filter((m) => m.sent) });
  if (failed.id && !editing) {
    talk.set({ editing: { id: failed.id, saved: takeDraft() }, draft: join([failed]) });
    checkEditing();
  } else rest.unshift(failed);
  giveBack(rest);
}

export const say = (text: string) => send({ ...EMPTY, text });

export function submit(now = false) {
  const draft = takeDraft(); // 먼저 비워서 두 번 보내지 않게 한다
  if (!draft.text.trim() && !draft.images.length && !draft.docs.length && !draft.comments.length) return;
  const { editing } = talk.get();
  if (editing) talk.set({ editing: null, draft: editing.saved });
  send({ ...draft, id: editing?.id, now });
}

export async function stop() {
  const waiting = talk.get().chat?.queue ?? [];
  if (await chatAction('stop')) giveBack(waiting);
}
