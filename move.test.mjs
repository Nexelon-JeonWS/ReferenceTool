// 화면의 카드 옮기기 (ui/src/lib/move.ts). 화면 코드는 vite로 읽는다.
import assert from 'node:assert/strict';
import path from 'node:path';
import test, { after, beforeEach } from 'node:test';
import { createServer } from 'vite';
import { normalize } from './model.mjs';

// 저장은 서버 대신 여기서 받고, 글 높이는 모두 20으로 본다
globalThis.fetch = async () => new Response('');
globalThis.document = { createElement: () => ({ style: {}, offsetHeight: 20, remove() {} }), body: { append() {} } };

const vite = await createServer({
  configFile: false,
  root: 'ui',
  resolve: { alias: { '@': path.resolve('ui/src') } },
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
  logLevel: 'error',
});
after(() => vite.close());
const load = (name) => vite.ssrLoadModule(`/src/lib/${name}.ts`);
const { board } = await load('board');
const { withInside } = await load('sections');
const { undo, clearHistory } = await load('history');
const { remove } = await load('cards');
const { bundle, canMoveTo, moveTo, unbundle } = await load('move');

const card = (type, x, y, more) => normalize({ type, by: 'me', x, y, ...more });
const cards = () => board.get().cards;
const place = (id) => [cards()[id].in, cards()[id].x, cards()[id].y];
const start = (all, at = null, selected = []) => board.set({ cards: all, at, selected, editing: null });
beforeEach(clearHistory);

/** 한 번 되돌리면 처음과 같은지 본다. back은 지웠다가 되살린 것들로, 저희끼리의 순서도 같아야 한다. */
function undone(all, back = []) {
  undo();
  assert.deepEqual(cards(), all);
  const order = (from) => Object.keys(from).filter((id) => back.includes(id));
  assert.deepEqual(order(cards()), order(all));
  assert.equal(board.get().canUndo, false);
}

const area = () => ({
  area: card('section', 0, 0, { text: '구역', color: 'green' }),
  small: card('section', 300, 300, { w: 240, h: 240 }),
  a: card('note', 60, 80), b: card('note', 320, 340), out: card('note', 2000, 0),
  sub: card('board', 2000, 500, { text: '참고' }), deep: card('board', 100, 100, { in: 'sub' }),
  other: card('section', 300, 300, { w: 240, h: 240, in: 'sub' }), // small과 좌표가 같지만 다른 보드다
  n: card('note', 320, 340, { in: 'sub' }),
  l: normalize({ type: 'line', from: 'area', to: 'out' }), t: normalize({ type: 'comment', on: 'n' }),
});

test('구역: 좌표가 겹쳐도 다른 보드의 구역과 카드는 따라오지 않는다', () => {
  assert.deepEqual([...withInside(area(), ['area'])].sort(), ['a', 'area', 'b', 'small']);
  assert.deepEqual([...withInside(area(), ['other'])].sort(), ['n', 'other']);
});

test('옮기기: 빈 보드에는 있던 자리, 카드가 있으면 그 아래. 자기 안으로는 못 간다', () => {
  const all = area();
  start(all, null, ['area']);
  moveTo('deep');
  assert.deepEqual(['area', 'small', 'a', 'b', 'out', 'n'].map((id) => place(id)), [['deep', 0, 0], ['deep', 300, 300], ['deep', 60, 80], ['deep', 320, 340], [null, 2000, 0], ['sub', 320, 340]]);
  assert.deepEqual([board.get().at, board.get().selected], [null, []]);
  undone(all);

  start(all, null, ['area', 'out']);
  moveTo('sub');
  // sub의 맨 왼쪽은 100, 맨 아래는 300 + 240
  assert.deepEqual([place('area'), place('a'), place('out')], [['sub', 100, 600], ['sub', 160, 680], ['sub', 2100, 600]]);
  undone(all);

  start(all, null, ['sub']);
  for (const to of ['sub', 'deep', 'a', '없음', null]) assert.equal(canMoveTo(all, ['sub'], to), false, to);
  moveTo('deep');
  assert.equal(cards(), all);
});

test('묶기와 풀기: 되돌아오고, 카드를 옮겼으면 그 자리로 나온다', () => {
  const all = area();
  start(all, null, ['a', 'out', 'l']);
  bundle();
  const id = board.get().editing;
  assert.deepEqual([cards()[id].type, ...place(id)], ['board', null, 60, 0]);
  assert.deepEqual([place('a'), place('out')], [[id, 60, 80], [id, 2000, 0]]);
  unbundle(id);
  assert.deepEqual([place('a'), place('out')], [[null, 60, 80], [null, 2000, 0]]);
  assert.deepEqual({ ...cards()[id], text: '' }, card('section', 30, -60, { w: 2200, h: 330 }));

  start(all, null, ['area']);
  bundle();
  assert.equal(board.get().editing, null);
  assert.deepEqual(cards().area, { ...all.area, type: 'board', w: 280, h: 160 });
  assert.deepEqual(['a', 'small', 'b', 'n'].map((key) => cards()[key].in), ['area', 'area', 'area', 'sub']);
  unbundle('area');
  assert.deepEqual(['area', 'a', 'small', 'b'].map(place), [[null, 0, 0], [null, 60, 80], [null, 300, 300], [null, 320, 340]]);

  start({ ...all, sub: { ...all.sub, x: 5000 } });
  unbundle('sub');
  assert.deepEqual([place('sub'), place('deep'), place('n')], [[null, 4970, 440], [null, 5000, 500], [null, 5220, 740]]);
});

test('지우기: 서브보드는 안의 것까지, 구역은 구역만', () => {
  const all = area();
  start(all);
  remove(['sub']);
  assert.deepEqual(Object.keys(cards()), ['area', 'small', 'a', 'b', 'out', 'l']);
  undone(all, ['sub', 'deep', 'other', 'n', 't']);
  remove(['area']);
  assert.deepEqual(Object.keys(cards()), Object.keys(all).filter((id) => id !== 'area' && id !== 'l'));
  undone(all, ['area', 'l']);
});

test('되돌리기와 다시: 보던 보드에서 카드가 나가면 그대로 있고, 다른 보드의 일이면 그리로 간다', async () => {
  const { redo } = await load('history');
  clearHistory();
  board.set({ at: null, selected: ['a'], cards: { s: card('board', 0, 0), a: card('note', 400, 0) } });
  moveTo('s');
  undo();
  assert.deepEqual([cards().a.in, board.get().at], [null, null]);
  redo();
  assert.deepEqual([cards().a.in, board.get().at], ['s', null]);
  board.set({ at: 's', selected: ['a'] });
  remove(['a']);
  board.set({ at: null });
  undo();
  assert.equal(board.get().at, 's');
});
