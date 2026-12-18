// 보드 파일: 읽기, 바꾸기, 바뀐 것 알아채기.
import fs from 'node:fs';
import path from 'node:path';
import { apply, isOp, normalize } from '../model.mjs';
import { writeJson } from './json.mjs';

export function openBoard(file, onChange) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) writeJson(file, { cards: {} });

  function read() {
    const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    if (!data?.cards || typeof data.cards !== 'object' || Array.isArray(data.cards)) {
      throw new Error('"cards": { ... } 가 없어요');
    }
    return data;
  }

  // 터미널의 AI가 파일을 직접 고쳐도 알아챈다
  let timer;
  const watcher = fs.watch(path.dirname(file), (_event, name) => {
    if (name && name !== path.basename(file)) return;
    clearTimeout(timer);
    timer = setTimeout(onChange, 50);
  });

  return {
    read,
    /** 늘 최신 파일 위에 바뀐 값만 얹는다. 그래야 AI가 방금 고친 다른 카드가 남는다. */
    apply(ops) {
      const data = read();
      for (const op of ops) apply(data.cards, op);
      writeJson(file, data);
    },
    /** 보드 AI의 변경을 넣고, 되돌리는 op들을 돌려준다. 어디에 둘지 안 적은 새 카드는 at(사용자가 보는 서브보드)에 둔다. */
    applyAi(ops, at = null) {
      const data = read();
      const undo = [];
      for (const { id, set } of ops.filter(isOp)) {
        const isNew = set?.type && !data.cards[id];
        const inverse = apply(data.cards, { id, set: isNew ? normalize({ in: at, ...set, by: 'ai' }) : set });
        if (inverse) undo.unshift(inverse);
      }
      if (undo.length) writeJson(file, data);
      return undo;
    },
    /** 카드를 통째로 바꾼다. 파일이 깨져 있어도 된다. */
    replace(cards) {
      let data = {};
      try {
        data = read();
      } catch {
        // 깨진 파일은 새로 쓴다
      }
      writeJson(file, { ...data, cards });
    },
    close: () => watcher.close(),
  };
}
