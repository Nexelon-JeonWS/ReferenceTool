import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { apply, isOp, normalize } from './public/model.mjs';
import { createBoardServer } from './server.mjs';

test('되돌리기 op를 적용하면 처음으로 돌아간다', () => {
  const start = { a: normalize({ type: 'note', text: '처음' }) };
  for (const op of [
    { id: 'a', set: { x: 50 } },
    { id: 'a', set: null },
    { id: 'b', set: normalize({ type: 'rect' }) },
  ]) {
    const cards = structuredClone(start);
    apply(cards, apply(cards, op));
    assert.deepEqual(cards, start);
  }
});

test('지워진 카드를 옮겨도 반쪽 카드가 생기지 않는다', () => {
  const cards = {};
  assert.equal(apply(cards, { id: 'a', set: { x: 1 } }), null);
  assert.deepEqual(cards, {});
});

test('이상한 변경은 거른다', () => {
  assert.ok(isOp({ id: 'a', set: { x: 1 } }));
  assert.ok(isOp({ id: '한글', set: null }));
  // AI가 그림 경로를 잘못 쓴 카드도 사용자가 고쳐서 저장할 수 있다
  assert.ok(isOp({ id: 'a', set: normalize({ type: 'image', src: 'https://evil.example/a.png' }) }));
  for (const bad of [null, { id: '' }, { id: 'a' }, { id: '__proto__', set: null }, { id: 'a', set: { x: '1' } }, { id: 'a', set: { type: 'x' } }, { id: 'a', set: { src: 'https://evil.example/a.png' } }, { id: 'a', set: { src: 'assets/../board.json' } }]) {
    assert.ok(!isOp(bad), JSON.stringify(bad));
  }
});

test('서버: AI가 고친 다른 카드를 지키고, 깨진 파일은 덮어쓰지 않는다', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-'));
  const file = path.join(dir, 'board.json');
  let got;
  let release;
  const fakeAi = async ({ signal, onProgress, ...context }) => {
    got = structuredClone(context);
    const { messages } = context;
    onProgress('생각하고 있어요');
    if (messages.at(-1).text === '천천히') await new Promise((done) => (release = done));
    if (messages.at(-1).text === '기다려') await new Promise((_, stop) => signal.addEventListener('abort', stop));
    return {
      reply: '했어요',
      choices: ['A', 'B'],
      ops: [
        { id: 'new', set: { type: 'note', by: 'me', x: 1, y: 2, text: '새 카드' } },
        { id: 'm1', set: { text: 'AI가 고침' } },
        { id: 'bad', set: { x: '1' } },
      ],
    };
  };
  const server = createBoardServer(file, fakeAi);
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => {
    server.close();
    server.closeAllConnections();
    fs.rmSync(dir, { recursive: true });
  });
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (ops, headers = {}) => fetch(`${url}/ops`, { method: 'POST', headers, body: JSON.stringify(ops) });

  // BOM이 붙은 파일도 읽는다 (PowerShell로 쓰면 붙는다)
  fs.writeFileSync(file, `\uFEFF${JSON.stringify({ cards: { ai1: { type: 'note', text: 'AI 글' } } })}`);
  assert.equal((await post([{ id: 'm1', set: normalize({ by: 'me', text: '내 글' }) }])).status, 200);
  const { cards } = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(cards.ai1.text, 'AI 글');
  assert.equal(cards.m1.text, '내 글');

  assert.equal((await post([{ id: 'm1', set: null }], { origin: 'http://evil.example' })).status, 403);
  assert.equal((await post([{ id: 'm1' }])).status, 400);

  // 대화: AI의 변경이 보드에 들어가고, undo를 적용하면 처음으로 돌아간다
  const act = (name, body = {}) => fetch(`${url}/chat/${name}`, { method: 'POST', body: JSON.stringify(body) });
  const say = (text, more) => act('send', { text, ...more });
  const state = async () => (await fetch(`${url}/chat`)).json();
  const chat = async () => {
    for (;;) {
      const now = await state();
      if (!now.doing) return now.messages.at(-1);
    }
  };
  const board = () => JSON.parse(fs.readFileSync(file, 'utf8')).cards;
  const before = board();
  assert.equal((await say(' ')).status, 400);
  assert.equal((await say('고쳐 줘')).status, 200);
  const { text, undo, choices } = await chat();
  assert.equal(text, '했어요');
  assert.deepEqual(choices, ['A', 'B']);
  assert.deepEqual(got.cards, before);
  assert.equal(board().new.by, 'ai'); // AI가 뭐라고 적든 새 카드는 AI 것
  assert.equal(board().m1.by, 'me');
  assert.equal(board().m1.text, 'AI가 고침');
  assert.ok(!board().bad);
  assert.equal((await post(undo)).status, 200);
  assert.deepEqual(board(), before);

  // 멈추기: 보드는 그대로, 대기 중이던 말은 보내지 않는다
  await say('기다려');
  await say('또');
  assert.equal((await state()).doing.text, '생각하고 있어요');
  await act('stop');
  assert.equal((await chat()).text, '멈췄어요.');
  assert.ok(!JSON.stringify(await state()).includes('또'));
  assert.deepEqual(board(), before);

  // 대기열: 답하는 동안 보낸 말은 모아서 다음에 한 번에 보낸다
  await say('천천히');
  for (const words of ['하나', '둘', '뺄 말']) await say(words);
  assert.equal((await act('new')).status, 400);
  await act('unqueue', { id: (await state()).queue[2].id });
  release();
  await chat();
  assert.deepEqual(got.messages.slice(-3).map((m) => m.text), ['했어요', '하나', '둘']);

  // 새 대화와 지난 대화, 모델
  const old = (await state()).current;
  await act('new');
  await act('model', { model: 'haiku' });
  assert.equal((await act('model', { model: '--settings' })).status, 400);
  await say('새 얘기');
  await chat();
  assert.deepEqual(got.messages.map((m) => m.text), ['새 얘기']);
  assert.equal(got.model, 'haiku');
  await act('open', { id: old });
  assert.equal((await state()).messages[0].text, '고쳐 줘');

  // 그림: 넣은 그대로 돌아오고, 그림이 아니거나 폴더 밖이면 막는다
  const put = (type, body) => fetch(`${url}/assets`, { method: 'POST', headers: { 'content-type': type }, body });
  const src = await (await put('image/png', 'PNG')).text();
  assert.equal(await (await fetch(`${url}/${src}`)).text(), 'PNG');
  assert.equal((await put('image/svg+xml', '<svg/>')).status, 400);
  assert.equal((await fetch(`${url}/assets/..%5Cboard.json`)).status, 404);
  await say('', { images: [src] });
  await chat();
  assert.deepEqual(got.messages.at(-1).images, [src]);
  assert.equal((await say('', { images: ['C:/secret.png'] })).status, 400);

  fs.writeFileSync(file, '{ 고치는 중');
  assert.equal((await post([{ id: 'm1', set: null }])).status, 500);
  assert.equal(fs.readFileSync(file, 'utf8'), '{ 고치는 중');
});
