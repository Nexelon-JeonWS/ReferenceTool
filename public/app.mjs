import { attachFiles, connectBoard, loadChat, renderPlaceholder } from './chat.mjs';
import { $, picture, showStatus, upload } from './dom.mjs';
import { apply, normalize } from './model.mjs';

const stage = $('stage');
const world = $('world');
const toolButtons = document.querySelectorAll('[data-tool]');

let cards = {};
let selected = null;
let editing = null; // 글을 고치는 중인 카드 id
let tool = 'select';
let drag = null;
const view = { x: 0, y: 0, zoom: 1 };
const elements = new Map();

// ---------- 저장과 불러오기 ----------

let queue = []; // 아직 안 보낸 변경
let sending = []; // 보내는 중인 변경
let flushTimer = null;

function scheduleFlush(ms = 200) {
  flushTimer ??= setTimeout(() => {
    flushTimer = null;
    flush();
  }, ms);
}

async function flush() {
  if (sending.length || !queue.length) return;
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
    if (queue.length) scheduleFlush();
  } catch (err) {
    queue = [...sending, ...queue];
    sending = [];
    showStatus(`아직 저장하지 못했어요. 다시 해 볼게요. (${err.message})`);
    scheduleFlush(1000);
  }
}

let loadCount = 0;
async function load() {
  const turn = ++loadCount;
  try {
    const res = await fetch('/board');
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    if (turn !== loadCount) return; // 더 새로운 불러오기가 있다
    const next = Object.fromEntries(Object.entries(data.cards).map(([id, c]) => [id, normalize(c)]));
    for (const op of [...sending, ...queue]) apply(next, op); // 아직 저장 안 된 내 수정은 위에 얹는다
    if (drag?.id && cards[drag.id]) next[drag.id] = cards[drag.id];
    cards = next;
    if (!queue.length) showStatus('');
    render();
  } catch (err) {
    showStatus(`보드를 읽지 못했어요. (${err.message})`);
  }
}

// ---------- 바꾸기와 되돌리기 ----------

const undoStack = [];
const redoStack = [];

function change(op) {
  const inverse = apply(cards, op);
  if (!inverse) return null;
  const last = queue.at(-1);
  if (last?.id === op.id && last.set && op.set) Object.assign(last.set, op.set);
  else queue.push({ id: op.id, set: op.set && { ...op.set } });
  scheduleFlush();
  render();
  return inverse;
}

function remember(inverse) {
  if (!inverse) return;
  undoStack.push(inverse);
  redoStack.length = 0;
  render();
}

function stepHistory(from, to) {
  let inverse = null;
  while (from.length && !inverse) inverse = change(from.pop()); // 이미 사라진 카드의 기록은 건너뛴다
  if (inverse) to.push(inverse);
  render();
}

function removeSelected() {
  if (selected) remember(change({ id: selected, set: null }));
}

// ---------- 그리기 ----------

function createElement(id) {
  const el = document.createElement('div');
  el.dataset.id = id;
  el.tabIndex = 0;
  el.append(document.createElement('div'), document.createElement('span'));
  el.firstChild.className = 'content';
  el.lastChild.className = 'handle';
  el.addEventListener('focus', () => select(id));
  elements.set(id, el);
  world.append(el);
  return el;
}

function render() {
  for (const [id, el] of elements) {
    if (cards[id] || id === editing) continue;
    el.remove();
    elements.delete(id);
  }
  if (selected && !cards[selected] && selected !== editing) selected = null;

  for (const [id, c] of Object.entries(cards)) {
    const el = elements.get(id) ?? createElement(id);
    el.className = `card ${c.type} ${c.by}${id === selected ? ' selected' : ''}`;
    el.style.left = `${c.x}px`;
    el.style.top = `${c.y}px`;
    el.style.width = `${c.w}px`;
    el.style.minHeight = `${c.h}px`; // 글이 길면 카드가 늘어난다
    if (c.type === 'image') {
      const img = el.querySelector('img');
      if (!img) el.prepend(picture(c.src));
      else if (img.dataset.src !== c.src) img.replaceWith(picture(c.src));
    }
    if (id !== editing) el.querySelector('.content').textContent = c.text;
  }

  $('undo').disabled = !undoStack.length;
  $('redo').disabled = !redoStack.length;
  $('delete').disabled = !selected;
  renderPlaceholder();
}

function renderView() {
  world.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`;
  world.style.setProperty('--zoom', view.zoom);
  stage.style.backgroundSize = `${24 * view.zoom}px ${24 * view.zoom}px`;
  stage.style.backgroundPosition = `${view.x}px ${view.y}px`;
  $('zoom').textContent = `${Math.round(view.zoom * 100)}%`;
}

function fit() {
  const all = Object.entries(cards).map(([id, c]) => ({ ...c, h: elements.get(id).offsetHeight }));
  const left = Math.min(...all.map((c) => c.x));
  const top = Math.min(...all.map((c) => c.y));
  const width = Math.max(...all.map((c) => c.x + c.w)) - left;
  const height = Math.max(...all.map((c) => c.y + c.h)) - top;
  view.zoom = all.length ? clampZoom(Math.min((stage.clientWidth - 120) / width, (innerHeight - 200) / height, 1)) : 1;
  view.x = all.length ? (stage.clientWidth - width * view.zoom) / 2 - left * view.zoom : stage.clientWidth / 2;
  view.y = all.length ? (innerHeight - height * view.zoom) / 2 - top * view.zoom : innerHeight / 2;
  renderView();
}

// ---------- 조작 ----------

const clampZoom = (z) => Math.min(4, Math.max(0.1, z));
const toWorld = (e) => ({ x: (e.clientX - view.x) / view.zoom, y: (e.clientY - view.y) / view.zoom });

function select(id) {
  if (selected === id) return;
  selected = id;
  render();
}

function setTool(name) {
  tool = name;
  stage.classList.toggle('placing', tool !== 'select');
  for (const b of toolButtons) b.setAttribute('aria-pressed', b.dataset.tool === tool);
}

function startEdit(id) {
  if (editing === id || !cards[id]) return;
  select(id);
  editing = id;
  let lastCard = cards[id];
  const before = lastCard.text;
  const area = document.createElement('textarea');
  area.value = before;
  area.setAttribute('aria-label', '카드 글');
  area.addEventListener('input', () => {
    // 카드 전체를 보낸다: 그사이 AI가 이 카드를 지웠어도 내가 쓴 글은 남는다.
    lastCard = { ...(cards[id] ?? lastCard), text: area.value };
    change({ id, set: lastCard });
  });
  area.addEventListener('blur', () => {
    editing = null;
    if (cards[id]?.type === 'text' && !area.value.trim()) {
      const inverse = change({ id, set: null }); // 빈 글은 안 보여서 남기지 않는다
      if (before) remember({ id, set: { ...inverse.set, text: before } });
    } else if (area.value !== before) remember({ id, set: { text: before } });
    render();
  });
  elements.get(id).querySelector('.content').replaceChildren(area);
  area.focus();
  area.select();
}

stage.addEventListener('pointerdown', (e) => {
  if (drag || e.target.closest('textarea')) return;
  getSelection().empty(); // 대화창에서 고른 글이 남아 있으면 카드 단축키가 막힌다
  if (editing) document.activeElement.blur();
  const id = e.target.closest('.card')?.dataset.id;
  const start = toWorld(e);

  if (e.button === 1 || (e.button === 0 && tool === 'select' && !id)) {
    if (e.button === 0) select(null);
    drag = { mode: 'pan', dx: e.clientX - view.x, dy: e.clientY - view.y };
    stage.classList.add('panning');
  } else if (e.button !== 0) {
    return;
  } else if (tool !== 'select') {
    const newId = crypto.randomUUID().slice(0, 8);
    cards[newId] = normalize({ type: tool, by: 'me', x: Math.round(start.x), y: Math.round(start.y) });
    drag = { mode: 'create', id: newId, start, from: cards[newId] };
  } else {
    select(id);
    drag = { mode: e.target.closest('.handle') ? 'resize' : 'move', id, start, from: cards[id] };
  }
  stage.setPointerCapture(e.pointerId);
});

/** 끌고 있는 지금 위치에서 카드의 새 값 */
function dragResult(e) {
  const { mode, start, from } = drag;
  const now = toWorld(e);
  const dx = now.x - start.x;
  const dy = now.y - start.y;
  if (Math.hypot(dx, dy) * view.zoom < 4) return null; // 손떨림은 클릭으로 본다
  if (mode === 'move') return { x: Math.round(from.x + dx), y: Math.round(from.y + dy) };
  const base = mode === 'create' ? { w: 0, h: 0 } : from;
  const w = Math.max(20, Math.round(base.w + dx));
  if (from.type === 'image') return { w, h: Math.round((w * from.h) / from.w) }; // 그림은 비율을 지킨다
  return { w, h: Math.max(20, Math.round(base.h + dy)) };
}

stage.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (drag.mode === 'pan') {
    view.x = e.clientX - drag.dx;
    view.y = e.clientY - drag.dy;
    renderView();
    return;
  }
  cards[drag.id] = { ...cards[drag.id], ...(dragResult(e) ?? drag.from) };
  render();
});

function endDrag(e) {
  if (!drag) return;
  const { mode, id, from } = drag;
  const set = mode === 'pan' || e.type === 'pointercancel' ? null : dragResult(e);
  drag = null;
  stage.classList.remove('panning');
  if (mode === 'pan') return;

  if (mode === 'create') {
    delete cards[id];
    setTool('select');
    if (e.type !== 'pointercancel') {
      remember(change({ id, set: { ...from, ...set } }));
      select(id);
      if (from.type === 'note' || from.type === 'text') startEdit(id);
    }
  } else {
    const { x, y, w, h } = from;
    cards[id] = { ...cards[id], x, y, w, h }; // 끌기 전으로 돌려놓고 한 번의 변경으로 남긴다
    if (set) remember(change({ id, set }));
  }
  render();
}
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);

stage.addEventListener('dblclick', (e) => {
  // 끌기용 포인터 캡처 때문에 e.target이 stage로 올 수 있어 좌표로 찾는다.
  const id = document.elementFromPoint(e.clientX, e.clientY)?.closest('.card')?.dataset.id;
  if (id) startEdit(id);
});

stage.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const pixels = e.deltaY * (e.deltaMode === 1 ? 33 : 1);
    const zoom = clampZoom(view.zoom * Math.exp(-pixels * (e.ctrlKey ? 0.01 : 0.0015)));
    const p = toWorld(e); // 커서 아래 지점이 그대로 있게 한다
    view.zoom = zoom;
    view.x = e.clientX - p.x * zoom;
    view.y = e.clientY - p.y * zoom;
    renderView();
  },
  { passive: false },
);

// 한글 자판에서도 되도록 글자(e.key)가 아니라 자판 위치(e.code)로 읽는다.
const TOOL_KEYS = { KeyV: 'select', KeyN: 'note', KeyR: 'rect', KeyO: 'ellipse', KeyT: 'text' };
const ARROWS = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] };

addEventListener('keydown', (e) => {
  if (e.target.closest('textarea, select')) {
    if (e.code === 'Escape' && !e.isComposing) e.target.blur();
    return;
  }
  if (drag || e.altKey) return;
  if (e.ctrlKey || e.metaKey) {
    if (e.code === 'KeyZ' && !e.shiftKey) stepHistory(undoStack, redoStack);
    else if (e.code === 'KeyY' || e.code === 'KeyZ') stepHistory(redoStack, undoStack);
    else return;
  } else if (TOOL_KEYS[e.code]) setTool(TOOL_KEYS[e.code]);
  else if (e.code === 'Digit1') fit();
  else if (e.code === 'Escape') {
    setTool('select');
    select(null);
  } else if (!selected || e.target.closest('button') || !getSelection().isCollapsed) return; // 대화 글을 고르는 중엔 카드를 안 건드린다
  else if (e.code === 'Delete' || e.code === 'Backspace') removeSelected();
  else if (e.code === 'Enter') startEdit(selected);
  else if (ARROWS[e.code]) {
    const [dx, dy] = ARROWS[e.code];
    const { x, y } = cards[selected];
    remember(change({ id: selected, set: { x: x + dx, y: y + dy } }));
  } else return;
  e.preventDefault();
});

for (const b of toolButtons) b.addEventListener('click', () => setTool(b.dataset.tool));
$('undo').addEventListener('click', () => stepHistory(undoStack, redoStack));
$('redo').addEventListener('click', () => stepHistory(redoStack, undoStack));
$('delete').addEventListener('click', removeSelected);
$('fit').addEventListener('click', fit);

// ---------- 그림 ----------

/** 붙여넣거나 끌어다 놓은 파일: 보드에 놓은 그림은 카드로 놓고, 나머지는 할 말에 붙인다. */
async function addFiles(files, target, point) {
  const forBoard = (file) => file.type.startsWith('image/') && !target.closest('#chat');
  attachFiles(files.filter((file) => !forBoard(file)));
  try {
    for (const file of files.filter(forBoard)) {
      const { width, height } = await createImageBitmap(file);
      const scale = Math.min(1, 360 / width);
      const w = Math.round(width * scale);
      const h = Math.round(height * scale);
      const src = await upload(file);
      const id = crypto.randomUUID().slice(0, 8);
      const at = { x: Math.round(point.x - w / 2), y: Math.round(point.y - h / 2) };
      remember(change({ id, set: normalize({ type: 'image', by: 'me', src, w, h, ...at }) }));
      select(id);
      point = { x: point.x + 30, y: point.y + 30 }; // 여러 장이면 조금씩 비껴 놓는다
    }
  } catch (err) {
    showStatus(`그림을 넣지 못했어요. (${err.message})`);
  }
}

addEventListener('paste', (e) => {
  const files = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
  // 엑셀 등에서 복사하면 글과 그림이 같이 온다. 글을 쓰던 중이면 글을 붙인다.
  if (!files.length || (e.target.closest('textarea') && e.clipboardData.types.includes('text/plain'))) return;
  e.preventDefault();
  addFiles(files, e.target, toWorld({ clientX: stage.clientWidth / 2, clientY: innerHeight / 2 }));
});

// 막지 않으면 놓은 파일로 페이지가 넘어간다
addEventListener('dragover', (e) => {
  if (e.dataTransfer.types.includes('Files')) e.preventDefault();
});
addEventListener('drop', (e) => {
  if (!e.dataTransfer.files.length) return;
  e.preventDefault();
  addFiles([...e.dataTransfer.files], e.target, toWorld(e));
});

addEventListener('beforeunload', (e) => {
  if (queue.length || sending.length) e.preventDefault(); // 저장 전에 닫으면 물어본다
});

// ---------- 시작 ----------

connectBoard({
  flush,
  selected: () => selected,
  undo: (ops) => ops.forEach((op) => remember(change(op))),
});
setTool('select');
loadChat(); // 실시간 연결(events)이 늦거나 막혀도 대화창은 채운다
await load();
fit();
const events = new EventSource('/events');
events.onopen = () => {
  load(); // 서버가 꺼졌다 켜진 뒤에도 다시 맞춘다
  loadChat();
};
events.addEventListener('board', load);
events.addEventListener('chat', loadChat);
events.onerror = () => showStatus('서버와 끊겼어요. node server.mjs가 켜져 있는지 보세요.');
