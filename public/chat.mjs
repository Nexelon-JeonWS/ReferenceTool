// 오른쪽 AI 대화창.
import { closeComment, getComments, isCommenting, setComments, takeComments, withComments } from './comments.mjs';
import { $, docType, make, makeButton, picture, showStatus, upload } from './dom.mjs';
import { MODELS } from './model.mjs';

let images = []; // 아직 안 보낸 그림
let docs = []; // 아직 안 보낸 문서
let editing = null; // 보낸 말을 고치는 중이면 { id, saved }. saved는 그 전에 쓰던 말
let chat = { messages: [], queue: [] };
let shownMessages = '';
let shownBubbles = []; // 그려 둔 말풍선의 내용
let board; // { flush, selected, undo }: 보드 쪽(app.mjs)에서 넘겨준다

export function connectBoard(hooks) {
  board = hooks;
}

export async function attachFiles(files) {
  try {
    for (const file of files) {
      const src = await upload(file);
      if (docType(file)) docs = [...docs, { src, name: file.name }];
      else images = [...images, src];
      renderAttached();
    }
  } catch (err) {
    showStatus(`파일을 붙이지 못했어요. (${err.message})`);
  }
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

async function say(body) {
  await board.flush(); // 방금 고친 카드도 AI가 보게 한다
  return chatAction('send', { ...body, selected: board.selected() });
}

// ---------- 쓰는 중인 말 { text, images, docs, comments } ----------

const readDraft = () => ({ text: $('chat-input').value, images, docs, comments: getComments() });

function setDraft(draft) {
  $('chat-input').value = draft.text;
  ({ images, docs } = draft);
  setComments(draft.comments);
  renderAttached();
}

function takeDraft() {
  const draft = { ...readDraft(), comments: takeComments() };
  setDraft({ text: '', images: [], docs: [], comments: [] });
  return draft;
}

/** 보내지 못한 말을 쓰던 말 앞에 되돌려 놓는다. 고치는 중이면 고친 뒤에 나온다. */
function giveBack(drafts) {
  const all = [...drafts, editing ? editing.saved : readDraft()];
  const joined = {
    text: all.map((d) => d.text).filter(Boolean).join('\n'),
    images: all.flatMap((d) => d.images ?? []),
    docs: all.flatMap((d) => d.docs ?? []),
    comments: all.flatMap((d) => d.comments ?? []),
  };
  if (editing) editing.saved = joined;
  else setDraft(joined);
}

function setEditing(value) {
  editing = value;
  $('editing').hidden = !editing;
  renderPlaceholder();
}

const lastMine = () => chat.messages.findLast((m) => m.by === 'me');

function startEdit() {
  const { id, text, images = [], docs = [] } = lastMine();
  if (editing?.id !== id) {
    setEditing({ id, saved: takeDraft() });
    setDraft({ text, images, docs, comments: [] });
  }
  $('chat-input').focus();
}

function cancelEdit() {
  const { saved } = editing;
  const { comments } = takeDraft(); // 고치는 동안 단 댓글은 남긴다
  setEditing(null);
  setDraft({ ...saved, comments: [...saved.comments, ...comments] });
}

/** 고치던 말이 더는 마지막 말이 아니면 새로 보낼 말로 남긴다. */
function checkEditing() {
  if (!editing || lastMine()?.id === editing.id) return;
  const { saved } = editing;
  const edited = takeDraft();
  setEditing(null);
  setDraft(saved);
  giveBack([edited]);
  showStatus('대화가 바뀌어서 앞말을 고칠 수 없어요. 쓰던 글은 입력칸에 있어요.');
}

async function submit(now = false) {
  const { text, images, docs, comments } = readDraft();
  if (!text.trim() && !images.length && !docs.length && !comments.length && !$('comment-note').value.trim()) return;
  const draft = takeDraft(); // 먼저 비워서 두 번 보내지 않게 하고, 실패하면 되돌린다
  const body = { text: withComments(draft.text, draft.comments), images, docs };
  if (!editing) {
    if (!(await say({ ...body, now }))) giveBack([draft]);
    return;
  }
  const { id, saved } = editing;
  setEditing(null);
  setDraft(saved);
  await board.flush();
  if (await chatAction('edit', { id, ...body })) return;
  if (editing) return giveBack([draft]); // 그사이 다시 고치기를 눌렀다
  setEditing({ id, saved: takeDraft() });
  setDraft(draft);
  checkEditing();
}

const MOD = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl';

export function renderPlaceholder() {
  let text = `${board.selected() ? '고른 카드에 대해 말하기' : 'AI에게 말하기'} (그림은 ${MOD}+V)`;
  if (chat.doing) text = `Enter는 답이 끝난 뒤에, ${MOD}+Enter는 바로 보내요`;
  if (editing) text = '고친 말을 써 주세요';
  $('chat-input').placeholder = text;
}

// ---------- 그리기 ----------

function renderAttached() {
  const chip = (label, content, remove) => {
    const button = makeButton('', () => {
      remove();
      renderAttached();
    });
    button.append(content);
    button.setAttribute('aria-label', `${label} 빼기`);
    return button;
  };
  $('attachments').replaceChildren(
    ...images.map((src) => chip('붙인 그림', picture(src), () => (images = images.filter((other) => other !== src)))),
    ...docs.map((doc) => chip(doc.name, make('span', 'doc', doc.name), () => (docs = docs.filter((other) => other !== doc)))),
  );
}

async function copy(text, button) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = '복사했어요';
    setTimeout(() => (button.textContent = '복사'), 1500);
  } catch (err) {
    showStatus(`복사하지 못했어요. (${err.message})`);
  }
}

function makeBubble({ by, text, images = [], docs = [] }) {
  const el = make('div', `message ${by}`, '');
  const actions = make('div', 'actions', '');
  if (text) actions.append(makeButton('복사', (e) => copy(text, e.target)));
  if (by === 'me') {
    const edit = makeButton('고치기', startEdit);
    edit.className = 'edit';
    actions.append(edit);
  }
  el.append(...images.map(picture), ...docs.map(({ name }) => make('div', 'doc', name)), make('div', 'text', text), actions);
  return el;
}

function renderMessages() {
  const box = $('messages');
  const bubbles = chat.messages.map(({ by, text, images, docs }) => JSON.stringify([by, text, images, docs]));
  // 그대로인 말풍선은 다시 그리지 않는다: 다시 그리면 고르던 글이 풀린다
  let same = 0;
  while (same < bubbles.length && bubbles[same] === shownBubbles[same]) same++;
  while (box.children.length > same) box.lastElementChild.remove();
  shownBubbles = bubbles;
  const nodes = chat.messages.slice(same).map(makeBubble);
  const { undo, choices } = chat.messages.at(-1) ?? {};
  if (choices?.length) {
    const box = make('div', 'choices', '');
    box.append(...choices.map((choice) => makeButton(choice, () => say({ text: choice }))));
    nodes.push(box);
  }
  if (undo?.length) {
    const button = makeButton(`카드 ${undo.length}장 바꾼 것 되돌리기`, () => {
      board.undo(undo);
      button.disabled = true;
    });
    nodes.push(button);
  }
  if (!chat.messages.length) {
    nodes.push(make('div', 'hint', '보드를 같이 보는 AI예요. 카드를 고르고 말하면 그 카드 얘기로 알아들어요.'));
  }
  box.append(...nodes);
  const edits = [...box.querySelectorAll('.edit')];
  for (const button of edits) button.hidden = button !== edits.at(-1); // 마지막 내 말만 고칠 수 있다
}

function renderUsage() {
  const { weekly, fiveHour } = chat.usage ?? {};
  const windows = [['주간', weekly], ['5시간', fiveHour]].filter(([, w]) => w);
  const when = (ms) =>
    new Date(ms).toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const el = $('chat-usage');
  el.hidden = !windows.length;
  el.textContent = windows.map(([name, { used }]) => `${name} ${Math.round(used)}%`).join(' · ');
  el.title = windows.map(([name, { resetsAt }]) => `${name} 사용량은 ${when(resetsAt)}에 초기화돼요`).join('\n');
  el.classList.toggle('high', windows.some(([, { used }]) => used >= 80));
}

function renderDoing() {
  $('doing').hidden = !chat.doing;
  if (!chat.doing) return;
  const seconds = Math.max(0, Math.round((Date.now() - chat.doing.since) / 1000));
  $('doing').textContent = `${chat.doing.text} · ${seconds}초`;
}
setInterval(renderDoing, 1000);

let loadCount = 0;
export async function loadChat() {
  const turn = ++loadCount;
  const before = chat.current;
  try {
    const res = await fetch('/chat');
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    if (turn !== loadCount) return; // 더 새로운 불러오기가 있다
    chat = data;
  } catch (err) {
    showStatus(`대화를 읽지 못했어요. (${err.message})`);
    return;
  }
  const box = $('messages');
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 5;
  checkEditing();
  if (chat.current !== before) {
    setComments([]);
    closeComment();
  }
  const key = JSON.stringify([chat.current, chat.messages]);
  const changed = key !== shownMessages;
  if (changed) renderMessages();
  shownMessages = key;
  renderDoing();
  renderUsage();
  renderPlaceholder();
  $('queue').replaceChildren(
    ...chat.queue.map(({ id, text, docs }) => {
      const row = make('div', '', '');
      row.append(make('span', '', `다음: ${text || docs?.[0]?.name || '그림'}`), makeButton('빼기', () => chatAction('unqueue', { id })));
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
  // 하는 일만 바뀌었을 때는 읽던 자리를 지킨다. 대기열 등으로 칸이 줄어도 맨 아래는 맨 아래에 둔다
  if ((changed || atBottom) && !isCommenting()) box.scrollTop = box.scrollHeight;
}

$('chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  submit();
});

$('chat-input').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return; // 한글 조합 중 Enter는 보내지 않는다
  e.preventDefault();
  submit(e.ctrlKey || e.metaKey);
});

$('edit-cancel').addEventListener('click', cancelEdit);
// 단추를 누른 뒤처럼 초점이 없을 때도 되게 문서 전체에서 듣는다
document.addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' || e.isComposing || !editing || e.target.closest('select, #stage')) return;
  e.stopPropagation();
  cancelEdit();
  $('chat-input').focus();
});

$('chat-attach').addEventListener('click', () => $('chat-files').click());
$('chat-files').addEventListener('change', (e) => {
  attachFiles([...e.target.files]);
  e.target.value = ''; // 뺐던 파일을 다시 골라도 알아채게 한다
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
