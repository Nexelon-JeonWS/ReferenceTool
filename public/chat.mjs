// 오른쪽 AI 대화창.
import { MODELS } from './model.mjs';
import { $, make, makeButton, picture, showStatus } from './dom.mjs';

let attached = []; // 아직 안 보낸 그림
let chat = { messages: [], queue: [] };
let shownMessages = '';
let board; // { flush, selected, undo }: 보드 쪽(app.mjs)에서 넘겨준다

export function connectBoard(hooks) {
  board = hooks;
}

export function attachImage(src) {
  attached.push(src);
  renderAttached();
}

async function chatAction(name, body = {}) {
  try {
    const res = await fetch(`/chat/${name}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(await res.text());
    return true;
  } catch (err) {
    showStatus(`AI 대화: ${err.message}`);
    return false;
  }
}

async function say(text, images = []) {
  await board.flush(); // 방금 고친 카드도 AI가 보게 한다
  return chatAction('send', { text, selected: board.selected(), images });
}

function renderAttached() {
  $('attachments').replaceChildren(
    ...attached.map((src) => {
      const button = makeButton('', () => {
        attached = attached.filter((other) => other !== src);
        renderAttached();
      });
      button.append(picture(src));
      button.setAttribute('aria-label', '붙인 그림 빼기');
      return button;
    }),
  );
}

function renderMessages() {
  const nodes = chat.messages.map(({ by, text, images = [] }) => {
    const el = make('div', `message ${by}`, text);
    el.prepend(...images.map(picture));
    return el;
  });
  const { undo, choices } = chat.messages.at(-1) ?? {};
  if (choices?.length) {
    const box = make('div', 'choices', '');
    box.append(...choices.map((choice) => makeButton(choice, () => say(choice))));
    nodes.push(box);
  }
  if (undo?.length) {
    const button = makeButton(`카드 ${undo.length}장 바꾼 것 되돌리기`, () => {
      board.undo(undo);
      button.disabled = true;
    });
    nodes.push(button);
  }
  if (!nodes.length) {
    nodes.push(make('div', 'hint', '보드를 같이 보는 AI예요. 카드를 고르고 말하면 그 카드 얘기로 알아들어요.'));
  }
  $('messages').replaceChildren(...nodes);
  $('messages').scrollTop = $('messages').scrollHeight;
}

function renderDoing() {
  $('doing').hidden = !chat.doing;
  if (!chat.doing) return;
  const seconds = Math.max(0, Math.round((Date.now() - chat.doing.since) / 1000));
  $('doing').textContent = `${chat.doing.text} · ${seconds}초`;
}
setInterval(renderDoing, 1000);

export async function loadChat() {
  try {
    const res = await fetch('/chat');
    if (!res.ok) throw new Error(await res.text());
    chat = await res.json();
  } catch (err) {
    showStatus(`대화를 읽지 못했어요. (${err.message})`);
    return;
  }
  const key = JSON.stringify([chat.current, chat.messages]);
  if (key !== shownMessages) renderMessages(); // 하는 일만 바뀌었을 때는 읽던 자리를 지킨다
  shownMessages = key;
  renderDoing();
  $('queue').replaceChildren(
    ...chat.queue.map(({ id, text }) => {
      const row = make('div', '', '');
      row.append(make('span', '', `다음: ${text || '그림'}`), makeButton('빼기', () => chatAction('unqueue', { id })));
      return row;
    }),
  );
  $('chat-list').replaceChildren(...chat.chats.map(({ id, title }) => new Option(title, id)).reverse());
  if (chat.chats.length === 1) {
    const none = new Option('지난 대화가 아직 없어요');
    none.disabled = true;
    $('chat-list').append(none);
  }
  $('chat-list').value = chat.current;
  $('chat-list').disabled = !!chat.doing;
  $('chat-new').disabled = !!chat.doing;
  $('chat-model').value = chat.model;
  $('chat-stop').hidden = !chat.doing;
}

/** 보내지 못한 말을 입력칸에 되돌려 놓는다. */
function giveBack(items) {
  $('chat-input').value = [...items.map((m) => m.text), $('chat-input').value].filter(Boolean).join('\n');
  attached = [...items.flatMap((m) => m.images), ...attached];
  renderAttached();
}

$('chat-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('chat-input').value;
  const images = attached;
  if (!text.trim() && !images.length) return;
  $('chat-input').value = ''; // 먼저 비워서 두 번 보내지 않게 하고, 실패하면 되돌린다
  attached = [];
  renderAttached();
  if (!(await say(text, images))) giveBack([{ text, images }]);
});

$('chat-input').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return; // 한글 조합 중 Enter는 보내지 않는다
  e.preventDefault();
  $('chat-form').requestSubmit();
});

$('chat-stop').addEventListener('click', async () => {
  const waiting = chat.queue;
  if (await chatAction('stop')) giveBack(waiting);
});
$('chat-new').addEventListener('click', () => chatAction('new'));
$('chat-list').addEventListener('change', (e) => chatAction('open', { id: e.target.value }));
$('chat-model').append(...Object.entries(MODELS).map(([value, label]) => new Option(label, value)));
$('chat-model').addEventListener('change', (e) => chatAction('model', { model: e.target.value }));
$('chat-toggle').addEventListener('click', () => {
  const closed = document.body.classList.toggle('chat-closed');
  $('chat-toggle').setAttribute('aria-expanded', !closed);
});
