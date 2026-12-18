// 구역과 그 안의 카드.
import { boardOf, sectionOf } from '../../../model.mjs';
import { isCard, type Cards } from './board';

/** ids와, 그중 구역에 든 카드와 작은 구역까지 모두. 구역을 옮기거나 복사할 때 함께 간다. */
export function withInside(cards: Cards, ids: string[]) {
  const all = new Set(ids);
  const sections = Object.entries(cards).flatMap(([id, c]) => (isCard(c) && c.type === 'section' ? [{ id, ...c }] : []));
  // 도는 중에 더한 작은 구역도 이어서 본다
  for (const id of all) {
    const big = sections.find((s) => s.id === id);
    if (!big) continue;
    for (const s of sections) {
      if (boardOf(cards, s.id) !== boardOf(cards, big.id)) continue; // 자리는 보드마다 따로다
      const [x, y] = [s.x + s.w / 2, s.y + s.h / 2];
      if (s.w * s.h < big.w * big.h && x >= big.x && x <= big.x + big.w && y >= big.y && y <= big.y + big.h) all.add(s.id);
    }
  }
  if (!sections.some((s) => all.has(s.id))) return all;
  for (const id of Object.keys(cards)) {
    const section = sectionOf(cards, id);
    if (section && all.has(section)) all.add(id);
  }
  return all;
}
