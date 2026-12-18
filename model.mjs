// 카드 규칙. 서버와 화면이 같이 쓴다 (DOM 없음).

/** 카드 종류별 기본 크기 [w, h] */
export const SIZES = {
  note: [200, 160],
  rect: [240, 160],
  ellipse: [200, 140],
  text: [320, 40],
  image: [320, 240],
  table: [480, 160],
  link: [320, 180],
  section: [800, 600],
  board: [280, 160],
};

/** 자리와 크기 없이 다른 카드에 붙는 것: line은 두 카드(from, to)를 잇고, comment는 카드(on)에 단 댓글이다. */
const LINKS = { line: ['from', 'to'], comment: ['on'] };

const isType = (type) => Object.hasOwn(LINKS, type) || Object.hasOwn(SIZES, type);

/** 카드 색. 없으면(null) 사용자는 노랑, AI는 파랑이다. */
export const COLORS = { yellow: '노랑', blue: '파랑', green: '초록', pink: '분홍', purple: '보라', gray: '회색' };

/** 대화창에서 고르는 모델. 열쇠는 claude --model에 넘기는 이름이다. */
export const MODELS = { '': '기본 모델', opus: 'Opus · 깊게', sonnet: 'Sonnet · 균형', haiku: 'Haiku · 빠르게' };

/** 보드 옆 assets 폴더의 파일만 쓴다 (바깥 주소 금지). */
export const isAsset = (src) => typeof src === 'string' && /^assets\/[^/\\]+$/.test(src);

/** 링크 카드의 주소. 누르면 열리므로 웹 주소만 된다. */
export const isLink = (url) => typeof url === 'string' && /^https?:\/\/\S+$/i.test(url) && URL.canParse(url);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);

/** 표의 칸들. 첫 줄은 제목 줄이다. 줄마다 칸 수를 맞춘다. */
function toRows(rows) {
  const list = Array.isArray(rows) ? rows.filter(Array.isArray) : [];
  const width = Math.max(1, ...list.map((row) => row.length));
  return (list.length ? list : [[]]).map((row) => Array.from({ length: width }, (_, i) => String(row[i] ?? '')));
}

/**
 * rows의 at 칸부터 block을 얹은 새 칸들. 모자란 줄과 칸은 늘린다.
 * @param {string[][]} rows
 * @param {[row: number, column: number]} at
 * @param {string[][]} block
 */
export function putCells(rows, [top, left], block) {
  const height = Math.max(rows.length, top + block.length);
  const width = Math.max(rows[0].length, left + Math.max(...block.map((row) => row.length)));
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => block[y - top]?.[x - left] ?? rows[y]?.[x] ?? ''),
  );
}

/** AI가 손으로 쓴 카드는 값이 빠질 수 있어서 기본값을 채운다. */
export function normalize(card) {
  const c = isObject(card) ? card : {};
  const type = isType(c.type) ? c.type : 'note';
  const base = {
    ...c,
    type,
    by: c.by === 'me' ? 'me' : 'ai',
    text: String(c.text ?? ''),
    color: Object.hasOwn(COLORS, c.color) ? c.color : null,
  };
  if (Object.hasOwn(LINKS, type)) return { ...base, ...Object.fromEntries(LINKS[type].map((k) => [k, String(c[k] ?? '')])) };
  return {
    ...base,
    x: num(c.x, 0),
    y: num(c.y, 0),
    w: num(c.w, SIZES[type][0]),
    h: num(c.h, SIZES[type][1]),
    in: typeof c.in === 'string' && c.in ? c.in : null,
    ...((type === 'image' || type === 'link' || 'src' in c) && { src: isAsset(c.src) ? c.src : '' }),
    ...(type === 'table' && { rows: toRows(c.rows) }),
    ...(type === 'link' && { url: isLink(c.url) ? c.url : '' }),
  };
}

export function isOp(op) {
  if (!isObject(op) || typeof op.id !== 'string' || !op.id || op.id === '__proto__') return false;
  const { set, cell } = op;
  if (set === null) return true;
  return (
    isObject(set) &&
    ['x', 'y', 'w', 'h'].every((k) => !(k in set) || Number.isFinite(set[k])) &&
    ['text', 'from', 'to', 'on'].every((k) => !(k in set) || typeof set[k] === 'string') &&
    (set.in == null || typeof set.in === 'string') &&
    (!set.src || isAsset(set.src)) &&
    (!set.url || isLink(set.url)) &&
    (set.type !== 'link' || 'url' in set) &&
    (!set.color || Object.hasOwn(COLORS, set.color)) &&
    (!('type' in set) || isType(set.type)) &&
    (!('rows' in set) || (Array.isArray(set.rows) && set.rows.every((row) => Array.isArray(row) && row.every((cell) => typeof cell === 'string')))) &&
    (set.type !== 'table' || 'rows' in set) &&
    (!Object.hasOwn(LINKS, set.type) || LINKS[set.type].every((k) => k in set)) &&
    (cell === undefined ||
      (Array.isArray(cell) && cell.length === 2 && cell.every(Number.isInteger) && typeof set.rows?.[cell[0]]?.[cell[1]] === 'string'))
  );
}

/**
 * cards에 op를 적용하고 되돌리는 op를 돌려준다. 바뀐 게 없으면 null.
 * cell: [줄, 칸]이 있으면 이미 있는 표에는 그 칸만 얹는다. 그사이 AI가 바꾼 다른 칸이 남는다.
 * @param {Record<string, any>} cards
 * @param {{ id: string, set: any, cell?: [row: number, column: number] }} op
 */
export function apply(cards, { id, set, cell }) {
  const old = cards[id];
  if (!set) {
    if (!old) return null;
    delete cards[id];
    return { id, set: old };
  }
  if (!old && !set.type) return null; // 그사이 지워진 카드를 옮긴 경우: 되살리지 않는다
  if (set && cell && old?.type === 'table') {
    const [y, x] = cell;
    const { rows } = normalize(old);
    cards[id] = { ...old, rows: putCells(rows, cell, [[set.rows[y][x]]]) };
    return { id, cell, set: { rows: putCells(rows, cell, [[rows[y]?.[x] ?? '']]) } };
  }
  cards[id] = { ...old, ...set };
  if (!old) return { id, set: null };
  // 없던 값(color)은 null로 적어야 JSON으로 보내도 되돌아간다
  const before = normalize(old);
  return { id, set: Object.fromEntries(Object.keys(set).map((k) => [k, before[k]])) };
}

/** 카드가 들어 있는 서브보드(board 카드)의 id. 전체 보드면 null. 없는 서브보드를 적었거나 자기 안에 들어가 있으면, 카드가 안 보이게 되지 않도록 전체로 본다. */
export function boardOf(cards, id) {
  const parent = cards[id].in;
  const seen = new Set();
  for (let at = parent; cards[at]?.type === 'board' && !seen.has(at); at = cards[at].in) {
    if (at === id) return null;
    seen.add(at);
  }
  return seen.has(parent) ? parent : null;
}

/** 카드가 들어 있는 구역의 id. 같은 보드에서 가운데가 들어가면 그 구역 것이고, 겹치면 작은 구역 것이다. 없으면 null. */
export function sectionOf(cards, id) {
  const { type, x, y, w, h } = cards[id];
  if (type === 'section' || !Number.isFinite(x)) return null;
  const [cx, cy] = [x + w / 2, y + h / 2];
  const at = boardOf(cards, id);
  const found = Object.entries(cards)
    .filter(([key, s]) => s.type === 'section' && cx >= s.x && cx <= s.x + s.w && cy >= s.y && cy <= s.y + s.h && boardOf(cards, key) === at)
    .sort(([, a], [, b]) => a.w * a.h - b.w * b.h);
  return found[0]?.[0] ?? null;
}
