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

/** 문서면 보낼 종류, 아니면 빈 글. 윈도우는 .md의 종류를 모를 때가 있어 확장자로 본다. */
export const docType = ({ name }) =>
  /\.(md|markdown)$/i.test(name) ? 'text/markdown' : /\.txt$/i.test(name) ? 'text/plain' : '';

async function readText(file) {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('euc-kr').decode(bytes); // 옛 한국어 메모장 파일
  }
}

export async function upload(file) {
  const doc = docType(file);
  if (!doc && !file.type.startsWith('image/')) throw new Error('그림과 .md, .txt 파일만 돼요');
  const body = doc ? await readText(file) : file;
  const res = await fetch('/assets', { method: 'POST', headers: { 'content-type': doc || file.type }, body });
  if (!res.ok) throw new Error(await res.text());
  return res.text();
}
