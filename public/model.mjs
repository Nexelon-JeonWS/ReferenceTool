// 카드 데이터 규칙. 서버와 화면이 같이 쓴다 (DOM 안 씀).
// 바꾸기(op) = { id, set }. set은 바꿀 값만 담고, null이면 지운다.

export const SIZES = {
  note: [200, 160],
  rect: [240, 160],
  ellipse: [160, 160],
  text: [200, 40],
  image: [320, 240],
};

/** 대화창에서 고르는 모델. 열쇠는 claude --model에 넘기는 이름이다. */
export const MODELS = { '': '기본 모델', opus: 'Opus · 깊게', sonnet: 'Sonnet · 균형', haiku: 'Haiku · 빠르게' };

/** 보드 옆 assets 폴더의 그림만 쓴다 (바깥 주소 금지). */
export const isAsset = (src) => typeof src === 'string' && /^assets\/[^/\\]+$/.test(src);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);

/** AI가 손으로 쓴 카드는 값이 빠질 수 있어서 기본값을 채운다. */
export function normalize(card) {
  const c = isObject(card) ? card : {};
  const type = Object.hasOwn(SIZES, c.type) ? c.type : 'note';
  return {
    ...c,
    type,
    by: c.by === 'me' ? 'me' : 'ai',
    x: num(c.x, 0),
    y: num(c.y, 0),
    w: num(c.w, SIZES[type][0]),
    h: num(c.h, SIZES[type][1]),
    text: String(c.text ?? ''),
    ...((type === 'image' || 'src' in c) && { src: isAsset(c.src) ? c.src : '' }),
  };
}

export function isOp(op) {
  if (!isObject(op) || typeof op.id !== 'string' || !op.id || op.id === '__proto__') return false;
  const { set } = op;
  if (set === null) return true;
  return (
    isObject(set) &&
    ['x', 'y', 'w', 'h'].every((k) => !(k in set) || Number.isFinite(set[k])) &&
    (!set.src || isAsset(set.src)) &&
    (!('text' in set) || typeof set.text === 'string') &&
    (!('type' in set) || Object.hasOwn(SIZES, set.type))
  );
}

/** cards에 op를 적용하고 되돌리는 op를 돌려준다. 바뀐 게 없으면 null. */
export function apply(cards, { id, set }) {
  const old = cards[id];
  if (!set) {
    if (!old) return null;
    delete cards[id];
    return { id, set: old };
  }
  if (!old && !set.type) return null; // 그사이 지워진 카드를 옮긴 경우: 되살리지 않는다
  cards[id] = { ...old, ...set };
  return { id, set: old ? Object.fromEntries(Object.keys(set).map((k) => [k, old[k]])) : null };
}
