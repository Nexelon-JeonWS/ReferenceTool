// 화면 코드(app, chat)가 같이 쓰는 작은 도우미.

export const $ = (id) => document.getElementById(id);

export function showStatus(text) {
  $('status').textContent = text;
  $('status').hidden = !text;
}

export function make(tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

export function makeButton(text, onClick) {
  const el = make('button', '', text);
  el.type = 'button';
  el.addEventListener('click', onClick);
  return el;
}

export function picture(src) {
  const img = document.createElement('img');
  img.dataset.src = src;
  img.src = `/assets/${encodeURIComponent(src.replace('assets/', ''))}`;
  img.alt = '그림';
  img.draggable = false;
  return img;
}

export async function upload(file) {
  const res = await fetch('/assets', { method: 'POST', headers: { 'content-type': file.type }, body: file });
  if (!res.ok) throw new Error(await res.text());
  return res.text();
}
