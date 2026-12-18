// 웹 주소로 링크 카드를 만든다.
import type { XYPosition } from '@xyflow/react';
import { SIZES } from '../../../model.mjs';
import { board, showStatus } from './board';
import { addCard } from './cards';
import { message } from './files';
import { change } from './history';

/** 카드를 먼저 놓고, 제목과 그림은 오는 대로 채운다. */
export async function addLink(url: string, point: XYPosition) {
  const [w, h] = SIZES.link;
  const id = addCard({ type: 'link', url, text: url, x: Math.round(point.x - w / 2), y: Math.round(point.y - h / 2) });
  try {
    const res = await fetch('/link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) });
    if (!res.ok) throw new Error(await res.text());
    const { text, src }: { text: string; src: string } = await res.json();
    const card = board.get().cards[id];
    if (card?.type !== 'link') return; // 그사이 지웠다
    // 되돌리기 한 번에 카드가 사라지게, 채운 것은 기록에 남기지 않는다
    change([{ id, set: card.text === url ? { text, src } : { src } }]);
  } catch (err) {
    showStatus(`링크의 제목과 그림을 가져오지 못했어요. (${message(err)})`);
  }
}
