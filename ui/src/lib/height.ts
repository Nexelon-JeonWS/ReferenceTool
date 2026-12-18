// 다른 보드의 카드는 화면에 없어서, 글이 길어 늘어난 높이를 안 보이는 칸에 글을 넣어 잰다.
import type { Card } from './board';

function textHeight(text: string, width: number, size = 15) {
  const probe = document.createElement('div');
  probe.className = 'invisible absolute wrap-anywhere whitespace-pre-wrap';
  Object.assign(probe.style, { width: `${Math.max(width, size)}px`, fontSize: `${size}px` });
  probe.textContent = text;
  document.body.append(probe);
  const height = probe.offsetHeight;
  probe.remove();
  return height;
}

/** 화면에 보일 카드의 높이 */
export function heightOf({ type, text, w, h, rows }: Card) {
  if (type === 'section' || type === 'board' || type === 'link') return h;
  if (type === 'image') return text ? h + textHeight(text, w - 26) + 18 : h;
  if (type === 'table') {
    // shortcut: 칸의 폭이 모두 같다고 본다. 표가 다른 카드와 겹쳐 보이면 진짜 표를 그려서 잰다
    const lines = rows!.map((row) => Math.max(36, ...row.map((cell) => textHeight(cell, w / row.length - 22) + 13)));
    return Math.max(h, lines.reduce((sum, line) => sum + line, 12) + (text ? textHeight(text, w - 28, 17) + 20 : 0));
  }
  const pad = type === 'ellipse' ? 26 : type === 'text' ? 4 : 15;
  return Math.max(h, textHeight(text, w - 2 * pad, type === 'text' ? 30 : 15) + 2 * pad);
}
