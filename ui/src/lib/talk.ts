// AI와의 대화 상태와 서버 부르기.
import { showStatus, type Op } from './board';
import { message } from './files';
import { isSaving } from './save';
import { createStore } from './store';

type Doc = { src: string; name: string };
export type Message = { id?: string; by: 'me' | 'ai'; text: string; images?: string[]; docs?: Doc[]; choices?: string[]; undo?: Op[] };
type Window = { used: number; resetsAt: number };
export type Chat = {
  model: string;
  current: string;
  chats: { id: string; title: string }[];
  messages: Message[];
  queue: (Message & { id: string })[];
  usage: { weekly: Window | null; fiveHour: Window | null } | null;
  doing: { text: string; since: number } | null;
};
export type Comment = { quote: string; note: string };
export type Draft = { text: string; images: string[]; docs: Doc[]; comments: Comment[] };

export const EMPTY: Draft = { text: '', images: [], docs: [], comments: [] };

export const talk = createStore({
  chat: null as Chat | null,
  draft: EMPTY, // 쓰는 중인 말
  comment: null as Comment | null, // 의견을 쓰는 중인 댓글
  editing: null as { id: string; saved: Draft } | null, // 보낸 말을 고치는 중. saved는 그 전에 쓰던 말
});

export async function chatAction(name: string, body: object = {}) {
  if (!isSaving()) showStatus(''); // 지난 실패 알림을 지운다
  try {
    const res = await fetch(`/chat/${name}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(await res.text());
    return true;
  } catch (err) {
    showStatus(`AI 대화: ${message(err)}`);
    return false;
  }
}
