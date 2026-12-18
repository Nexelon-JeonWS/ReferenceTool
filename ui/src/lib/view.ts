// 지금 보는 보드를 사진으로 찍어 서버에 둔다. AI가 배치를 눈으로 본다.
import { getViewportForBounds, type Rect } from '@xyflow/react';
import { getFontEmbedCSS, toBlob } from 'html-to-image';
import { board, isCard } from './board';
import { cardsIn } from './subboards';

const LONG = 1600; // 긴 변
const WAIT = 2000;
const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='; // 아직 안 온 그림 자리
const HIDDEN = '.react-flow__handle, .react-flow__resize-control, .react-flow__nodesselection, textarea';

let styles = '';
const thumbs: Record<string, string> = {}; // 그림 주소마다 작게 줄인 것
let last = ''; // 서버에 있는 사진의 보드와 카드들
let turn = 0;

async function readStyles() {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((rule) => !(rule instanceof CSSFontFaceRule));
  return [await getFontEmbedCSS(document.body), ...rules.map((rule) => rule.cssText)].join('\n');
}

async function shrink({ src, naturalWidth }: HTMLImageElement) {
  // 화면의 img로 바로 만들면 그림을 푸는 동안 화면이 멈춘다
  const bitmap = await createImageBitmap(await (await fetch(src)).blob(), { resizeWidth: Math.min(800, naturalWidth) });
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
  return canvas.toDataURL('image/webp');
}

/** 화면 밖에서 베낀 보드. 원래 그림과 계산된 모양을 다 베끼면 화면이 멈춰서, 줄인 그림과 CSS를 쓴다. */
function copyOf(viewport: HTMLElement, transform: string) {
  const { font, color } = getComputedStyle(viewport);
  const copy = document.createElement('div');
  copy.className = 'react-flow';
  Object.assign(copy.style, { font, color });
  copy.append(viewport.cloneNode(true));
  for (const el of copy.querySelectorAll(HIDDEN)) el.remove();
  for (const img of copy.querySelectorAll('img')) img.src = thumbs[img.src] ?? EMPTY; // 바로 바꿔야 원래 그림을 또 받지 않는다
  (copy.firstElementChild as HTMLElement).style.transform = transform;
  return copy;
}

/** 카드가 다 들어가는 네모. 높이는 글에 따라 늘어나서 화면에서 잰다. */
function boundsOf(viewport: HTMLElement): Rect {
  const boxes = [...viewport.querySelectorAll<HTMLElement>('.react-flow__node')].flatMap((el) => {
    const card = board.get().cards[el.dataset.id!];
    return isCard(card) ? [{ ...card, right: card.x + el.offsetWidth, bottom: card.y + el.offsetHeight }] : [];
  });
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, width: Math.max(...boxes.map((b) => b.right)) - x, height: Math.max(...boxes.map((b) => b.bottom)) - y };
}

const seen = () => JSON.stringify([board.get().at, board.get().cards]);

async function shoot() {
  const { cards, at } = board.get();
  const mine = ++turn;
  const viewport = document.querySelector<HTMLElement>('.react-flow__viewport');
  if (!viewport || !Object.values(cardsIn(cards, at)).some(isCard)) return false;
  if (seen() === last) return true;
  const images = [...viewport.querySelectorAll('img')].filter((img) => img.complete && img.naturalWidth);
  await Promise.all(images.map(async (img) => (thumbs[img.src] ??= await shrink(img))));
  styles ||= await readStyles();

  const now = seen();
  const bounds = boundsOf(viewport);
  // 둘레 빈틈. 멀리서 볼수록 크게 쓰는 구역 이름이 구역 위로 나온다
  const edge = Math.max(60, 20 / new DOMMatrix(getComputedStyle(viewport).transform).a);
  const scale = Math.min(1, LONG / (Math.max(bounds.width, bounds.height) + 2 * edge));
  const width = Math.round((bounds.width + 2 * edge) * scale);
  const height = Math.round((bounds.height + 2 * edge) * scale);
  const { x, y, zoom } = getViewportForBounds(bounds, width, height, 0, 1, `${edge * scale}px`);
  const copy = copyOf(viewport, `translate(${x}px, ${y}px) scale(${zoom})`);
  const png = await toBlob(copy, { width, height, pixelRatio: 1, backgroundColor: '#f4f5f7', fontEmbedCSS: styles });
  if (!png || mine !== turn) return false; // 그사이 새로 찍기 시작했다
  const res = await fetch('/view', { method: 'POST', body: png });
  if (!res.ok) return false;
  last = now;
  return true;
}

/** 찍어서 올렸으면 true. 안 되거나 오래 걸리면 false: 말 보내기를 막지 않는다. */
export function captureBoard() {
  return Promise.race([shoot().catch(() => false), new Promise<boolean>((done) => setTimeout(done, WAIT, false))]);
}
