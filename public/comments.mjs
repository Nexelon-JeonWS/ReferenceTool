// AI 답의 글을 골라 다는 댓글. 보낼 때 할 말 뒤에 붙는다.
import { $, make, makeButton } from './dom.mjs';

let comments = []; // { quote, note }
let quote = ''; // 지금 의견을 쓰는 글
let dragging = false;

/** 끌어서 고른 글 중 AI 답에 든 부분. 고르다 답 밖으로 나가도 답 안쪽만 쓴다. */
function pickedText() {
  const selection = getSelection();
  if (selection.isCollapsed) return '';
  const range = selection.getRangeAt(0);
  return [...document.querySelectorAll('#messages .ai .text')]
    .filter((el) => range.intersectsNode(el))
    .map((el) => {
      const part = range.cloneRange();
      if (!el.contains(range.startContainer)) part.setStart(el, 0);
      if (!el.contains(range.endContainer)) part.setEnd(el, el.childNodes.length);
      return part.toString().trim();
    })
    .filter(Boolean)
    .join('\n');
}

/** 답을 고르거나 의견을 쓰는 중인가 */
export const isCommenting = () => !$('comment-form').hidden || !!pickedText();

function placeButton() {
  const button = $('comment-add');
  button.hidden = dragging || !pickedText();
  if (button.hidden) return;
  const box = $('messages').getBoundingClientRect();
  const picked = getSelection().getRangeAt(0).getBoundingClientRect();
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  button.style.left = `${clamp(picked.left, box.left + 8, box.right - button.offsetWidth - 24)}px`;
  button.style.top = `${clamp(picked.top - button.offsetHeight - 4, box.top + 4, box.bottom - button.offsetHeight - 4)}px`;
}

const quoted = (text) => text.replace(/^/gm, '> ');

export function withComments(text, list) {
  return [text.trim(), ...list.map((c) => `${quoted(c.quote)}\n${c.note}`)].filter(Boolean).join('\n\n');
}

export const getComments = () => comments;

export function setComments(list) {
  comments = list;
  $('comments').replaceChildren(
    ...comments.map((comment) => {
      const row = make('div', '', '');
      const words = make('span', '', comment.note);
      words.prepend(make('q', '', comment.quote));
      const remove = makeButton('빼기', () => setComments(comments.filter((other) => other !== comment)));
      remove.setAttribute('aria-label', '댓글 빼기');
      row.append(words, remove);
      return row;
    }),
  );
}

export function closeComment() {
  $('comment-form').hidden = true;
  $('comment-note').value = '';
}

/** 쓰던 의견을 쌓고 창을 닫는다. */
function addComment() {
  const note = $('comment-note').value.trim();
  if (note) setComments([...comments, { quote, note }]);
  closeComment();
}

/** 쌓인 댓글을 꺼내고 비운다. 쓰던 의견도 넣는다. */
export function takeComments() {
  addComment();
  const taken = comments;
  setComments([]);
  return taken;
}

document.addEventListener('pointerdown', (e) => {
  dragging = e.target !== $('comment-add');
  placeButton();
});
for (const type of ['pointerup', 'pointercancel']) {
  document.addEventListener(type, () => {
    dragging = false;
    placeButton();
  });
}
document.addEventListener('selectionchange', placeButton);
$('messages').addEventListener('scroll', placeButton);

$('comment-add').addEventListener('mousedown', (e) => e.preventDefault()); // 고른 글이 풀리지 않게
$('comment-add').addEventListener('click', () => {
  const picked = pickedText();
  addComment(); // 다른 글에 쓰던 의견이 있으면 먼저 쌓는다
  quote = picked;
  $('comment-quote').textContent = quote;
  $('comment-form').hidden = false;
  $('comment-note').focus();
  placeButton();
});
$('comment-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!$('comment-note').value.trim()) return;
  addComment();
  $('chat-input').focus();
});
$('comment-cancel').addEventListener('click', closeComment);
$('comment-form').addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  if (e.code === 'Escape') {
    e.stopPropagation();
    closeComment();
    $('chat-input').focus();
  } else if (e.key === 'Enter' && !e.shiftKey && e.target === $('comment-note')) {
    e.preventDefault();
    $('comment-form').requestSubmit();
  }
});
