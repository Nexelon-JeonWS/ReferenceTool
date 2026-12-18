// 서버에서 대화를 불러온다.
import { showStatus } from './board';
import { checkEditing, setDraft } from './draft';
import { message } from './files';
import { talk, type Chat } from './talk';

let loadCount = 0;
export async function loadChat() {
  const turn = ++loadCount;
  try {
    const res = await fetch('/chat');
    if (!res.ok) throw new Error(await res.text());
    const chat: Chat = await res.json();
    if (turn !== loadCount) return; // 더 새로운 불러오기가 있다
    const { chat: old, sending } = talk.get();
    const before = old?.current;
    talk.set({ chat, sending: sending.filter((m) => !m.sent) });
    checkEditing();
    if (before && before !== chat.current) {
      talk.set({ comment: null });
      setDraft({ comments: [] });
    }
  } catch (err) {
    showStatus(`대화를 읽지 못했어요. (${message(err)})`);
  }
}

export { attachFiles } from './draft'; // 보드가 여기서 가져다 쓴다
