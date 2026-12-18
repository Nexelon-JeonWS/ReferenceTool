// 되돌아갈 지점: 보드의 카드를 통째로 남겨 두고, 그때로 돌아간다.
import fs from 'node:fs';
import path from 'node:path';
import { writeJson } from './json.mjs';

const KEEP_AUTO = 30; // 저절로 남긴 것은 이만큼만. 이름 붙인 것은 지우지 않는다

export function openSnapshots(dir, board) {
  const fileOf = (id) => path.join(dir, `${id}.json`);
  const load = (id) => JSON.parse(fs.readFileSync(fileOf(id), 'utf8'));
  /** 새것부터 */
  const ids = () =>
    (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
      .flatMap((name) => name.match(/^(\d+)\.json$/)?.[1] ?? [])
      .sort((a, b) => b - a);

  function save(name, auto = false) {
    const { cards } = board.read();
    const [last] = ids();
    if (auto && last && JSON.stringify(load(last).cards) === JSON.stringify(cards)) return;
    fs.mkdirSync(dir, { recursive: true });
    writeJson(fileOf(Math.max(Date.now(), Number(last ?? 0) + 1)), { name, auto, cards });
    for (const id of ids().filter((id) => load(id).auto).slice(KEEP_AUTO)) fs.unlinkSync(fileOf(id));
  }

  return {
    save,
    list: () =>
      ids().map((id) => {
        const { name, auto, cards } = load(id);
        return { id, at: Number(id), name, auto, count: Object.values(cards).filter((c) => !['line', 'comment'].includes(c.type)).length };
      }),
    /** 그때로 돌아간다. 지금 모습도 남겨서 다시 올 수 있다. 없는 지점이면 이유를 돌려준다. */
    restore(id) {
      if (!ids().includes(id)) return '없는 지점이에요';
      const { cards } = load(id);
      try {
        save('돌아가기 전', true);
      } catch {
        // 보드 파일이 깨져서 못 읽어도 돌아갈 수는 있어야 한다
      }
      board.replace(cards);
    },
  };
}
