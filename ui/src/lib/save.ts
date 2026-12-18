// 보드를 서버에서 불러오고, 바꾼 것을 모아서 보낸다.
import { apply, normalize } from '../../../model.mjs';
import { board, setCards, showStatus, type Cards, type Op } from './board';
import { message } from './files';

let queue: Op[] = []; // 아직 안 보낸 변경
let sending: Op[] = []; // 보내는 중인 변경
let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null;

export const isSaving = () => queue.length + sending.length > 0;

/** 조금 모았다가 보낸다. 같은 카드(표는 같은 칸)를 이어서 바꾸면 한 변경으로 합친다. */
export function save({ id, set, cell }: Op) {
  const last = queue.at(-1);
  if (last?.id === id && String(last.cell) === String(cell) && last.set && set) Object.assign(last.set, set);
  else queue.push({ id, set: set && { ...set }, cell });
  scheduleFlush();
}

function scheduleFlush(ms = 200) {
  timer ??= setTimeout(flush, ms);
}

/** 남은 변경을 모두 보낸다. 이미 보내는 중이면 그것까지 기다린다. */
export function flush() {
  clearTimeout(timer);
  timer = undefined;
  running ??= send().finally(() => (running = null));
  return running;
}

async function send() {
  while (queue.length) {
    sending = queue;
    queue = [];
    try {
      const res = await fetch('/ops', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(sending),
      });
      if (!res.ok) throw new Error(await res.text());
      sending = [];
      showStatus('');
    } catch (err) {
      queue = [...sending, ...queue];
      sending = [];
      showStatus(`아직 저장하지 못했어요. 다시 해 볼게요. (${message(err)})`);
      scheduleFlush(1000);
      return;
    }
  }
}

let loadCount = 0;
export async function loadBoard() {
  const turn = ++loadCount;
  try {
    const res = await fetch('/board');
    if (!res.ok) throw new Error(await res.text());
    const data: { cards: Record<string, unknown> } = await res.json();
    if (turn !== loadCount) return; // 더 새로운 불러오기가 있다
    const cards = Object.fromEntries(Object.entries(data.cards).map(([id, c]) => [id, normalize(c)])) as Cards;
    for (const op of [...sending, ...queue]) apply(cards, op); // 아직 저장 안 된 내 수정은 위에 얹는다
    setCards(cards);
    board.set({ loaded: true, ...(!queue.length && { status: '' }) });
  } catch (err) {
    showStatus(`보드를 읽지 못했어요. (${message(err)})`);
  }
}
