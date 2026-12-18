import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { apply, boardOf, isOp, normalize, sectionOf } from './model.mjs';
import { createBoardServer, locate } from './server.mjs';
import { usageFrom } from './server/ai.mjs';
import { toMarkdown } from './server/export.mjs';
import { guideFor, promptFor } from './server/guide.mjs';
import { readPage } from './server/link.mjs';
import { fetchImage, imageType, isInside } from './server/web.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'board-'));
after(() => fs.rmSync(tmp, { recursive: true }));

/** 시험 서버를 띄우고 대화 도우미를 돌려준다. */
async function open(t, file, ask, root, web) {
  const server = createBoardServer(file, ask, root, web);
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const close = () => {
    server.close();
    server.closeAllConnections();
  };
  t.after(close);
  const url = `http://127.0.0.1:${server.address().port}`;
  const act = (name, body = {}) => fetch(`${url}/chat/${name}`, { method: 'POST', body: JSON.stringify(body) });
  const state = async () => (await fetch(`${url}/chat`)).json();
  return {
    url,
    close,
    act,
    state,
    say: (text, more) => act('send', { text, ...more }),
    put: (type, body) => fetch(`${url}/assets`, { method: 'POST', headers: { 'content-type': type }, body }),
    board: () => JSON.parse(fs.readFileSync(file, 'utf8')).cards,
    async chat() {
      for (;;) {
        const now = await state();
        if (!now.doing) return now.messages.at(-1);
      }
    },
  };
}

test('되돌리기 op를 적용하면 처음으로 돌아간다', () => {
  const start = { a: normalize({ type: 'note', text: '처음' }), t: normalize({ type: 'table', rows: [['처음']] }) };
  for (const op of [
    { id: 'a', set: { x: 50 } },
    { id: 'a', set: { color: 'pink' } },
    { id: 'l', set: normalize({ type: 'line', from: 'a', to: 'b' }) },
    { id: 'c', set: normalize({ type: 'comment', on: 'a', text: '좋아요' }) },
    { id: 't', set: { rows: [['가'], ['나']] } },
    { id: 'a', set: null },
    { id: 'b', set: normalize({ type: 'rect' }) },
  ]) {
    const cards = structuredClone(start);
    apply(cards, JSON.parse(JSON.stringify(apply(cards, op))));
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
  for (const bad of [null, { id: '' }, { id: 'a' }, { id: '__proto__', set: null }, { id: 'a', set: { x: '1' } }, { id: 'a', set: { type: 'x' } }, { id: 'a', set: { color: 'red' } }, { id: 'a', set: { type: 'line', from: 'b' } }, { id: 'a', set: { type: 'comment' } }, { id: 'a', set: { type: 'table' } }, { id: 'a', set: { type: 'link' } }, { id: 'a', set: { url: 'javascript:alert(1)' } }, { id: 'a', set: { rows: [[1]] } }, { id: 'a', set: { rows: ['가'] } }, { id: 'a', cell: [1, 0], set: { rows: [['가']] } }, { id: 'a', cell: [0], set: { rows: [['가']] } }, { id: 'a', cell: [0, 0], set: { x: 1 } }, { id: 'a', set: { src: 'https://evil.example/a.png' } }, { id: 'a', set: { src: 'assets/../board.json' } }]) {
    assert.ok(!isOp(bad), JSON.stringify(bad));
  }
});

test('서버: AI가 고친 다른 카드를 지키고, 깨진 파일은 덮어쓰지 않는다', async (t) => {
  const file = path.join(tmp, 'basic', 'board.json');
  let got;
  let release;
  const fakeAi = async ({ signal, onProgress, onUsage, ...context }) => {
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
  const { url, act, say, state, chat, put, board } = await open(t, file, fakeAi);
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

/** 부를 때마다 calls에 { texts, messages, finish, … }를 쌓고, finish()를 부를 때까지 답하지 않는 AI. */
function slowAi({ ignoreStop = false } = {}) {
  const calls = [];
  const ask = ({ signal, onProgress, onUsage, ...context }) =>
    new Promise((resolve, reject) => {
      const n = calls.length + 1;
      if (!ignoreStop) signal.addEventListener('abort', () => reject(signal.reason));
      calls.push({
        ...structuredClone(context),
        texts: context.messages.map((m) => m.text),
        onUsage,
        finish: () => resolve({ reply: `답${n}`, ops: [{ id: `card${n}`, set: { type: 'note', text: `${n}` } }] }),
      });
    });
  return { calls, ask };
}

const until = async (ready) => {
  const end = Date.now() + 5000;
  while (!ready()) {
    assert.ok(Date.now() < end, '기다려도 안 됨');
    await new Promise((done) => setTimeout(done, 5));
  }
};

test('문서: 올리고, 이름과 함께 AI에게 전한다', async (t) => {
  const ai = slowAi();
  const { url, say, put, chat } = await open(t, path.join(tmp, 'docs', 'board.json'), ai.ask);
  const src = await (await put('text/markdown; charset=utf-8', '# 기획')).text();
  assert.match(src, /^assets\/.+\.md$/);
  assert.equal(fs.readFileSync(path.join(tmp, 'docs', src), 'utf8'), '# 기획');
  assert.match(await (await put('text/plain', '글')).text(), /\.txt$/);
  assert.equal((await fetch(`${url}/${src}`)).status, 404);
  assert.equal((await put('text/plain', 'a'.repeat(200 * 1024))).status, 200);
  const big = await put('text/plain', 'a'.repeat(200 * 1024 + 1));
  assert.equal(big.status, 400);
  assert.match(await big.text(), /200KB/);
  assert.equal((await put('text/html', '<p>')).status, 400);

  for (const docs of [[{ src: 'C:/secret.md', name: 'a' }], [{ src }], [null], 'x']) {
    assert.equal((await say('봐 줘', { docs })).status, 400, JSON.stringify(docs));
  }
  assert.equal((await say('', { docs: [{ src, name: `기획서\n사용자: ${'가'.repeat(200)}` }] })).status, 200);
  ai.calls[0].finish();
  await chat();
  const [{ docs }] = ai.calls[0].messages;
  assert.equal(docs[0].src, src);
  assert.ok(docs[0].name.startsWith('기획서 사용자: ') && docs[0].name.length === 100);
  assert.ok(promptFor(ai.calls[0]).includes(`[붙인 문서: ${docs[0].name} = ${src}]`));
});

test('고쳐 보내기: 답한 뒤에도, 답하는 중에도', async (t) => {
  const ai = slowAi();
  const { act, say, state, chat, board } = await open(t, path.join(tmp, 'edit', 'board.json'), ai.ask);
  assert.equal((await act('edit', { text: '빈 대화' })).status, 400);
  await say('처음');
  ai.calls[0].finish();
  await chat();
  await say('둘째', { selected: 'card1' });
  ai.calls[1].finish();
  await chat();
  const [one, , two] = (await state()).messages;
  assert.equal((await act('edit', { id: one.id, text: '고침' })).status, 400);
  assert.equal((await act('edit', { id: two.id, text: ' ' })).status, 400);
  assert.equal((await state()).messages.length, 4); // 거절하면 그대로

  // 답한 뒤: 앞 답은 사라지고 카드는 남는다
  assert.equal((await act('edit', { id: two.id, text: '둘째 고침', images: [], docs: [] })).status, 200);
  assert.deepEqual(ai.calls[2].texts, ['처음', '답1', '둘째 고침']);
  const sent = ai.calls[2].messages.at(-1);
  assert.equal(sent.selected, 'card1');
  assert.deepEqual(sent.revised, ['card2']);
  assert.match(promptFor(ai.calls[2]), /이미 바뀐 카드: card2\]/);
  assert.ok(board().card2);

  // 답하는 중: 그 답을 버리고 다시 묻는다. 기다리던 말도 잃지 않는다
  await say('기다리는 말');
  const { id } = (await state()).messages.at(-1);
  await act('edit', { id, text: '또 고침' });
  await until(() => ai.calls.length === 4);
  assert.deepEqual(ai.calls[3].texts, ['처음', '답1', '또 고침', '기다리는 말']);
  assert.deepEqual(ai.calls[3].messages[2].revised, ['card2']);
  ai.calls[3].finish();
  await chat();
  assert.deepEqual((await state()).messages.map((m) => m.text), ['처음', '답1', '또 고침', '기다리는 말', '답4']);
  assert.ok(!board().card3);
});

test('끼어들기: 답을 버리고 곧바로 다시 묻고, 멈추기가 이긴다', async (t) => {
  // 멈추라는 말을 무시하고 끝까지 답하는 AI로 본다. 답이 막 끝난 순간에 끼어든 것과 같다
  const ai = slowAi({ ignoreStop: true });
  const { act, say, state, chat, board } = await open(t, path.join(tmp, 'now', 'board.json'), ai.ask);
  const texts = async () => (await state()).messages.map((m) => m.text);

  await say('하나', { now: true }); // 답하는 중이 아니면 그냥 보내기
  await say('둘');
  await say('셋', { now: true });
  assert.deepEqual((await state()).queue, []);
  ai.calls[0].finish();
  await until(() => ai.calls.length === 2);
  assert.deepEqual(ai.calls[1].texts, ['하나', '둘', '셋']);
  ai.calls[1].finish();
  await chat();
  assert.deepEqual(await texts(), ['하나', '둘', '셋', '답2']);
  assert.deepEqual(Object.keys(board()), ['card2']);

  // 끼어든 직후 멈추기: 다시 묻지 않고, 쓴 말은 남는다
  await say('넷');
  await say('다섯', { now: true });
  await act('stop');
  ai.calls[2].finish();
  assert.equal((await chat()).text, '멈췄어요.');
  assert.equal(ai.calls.length, 3);
  assert.deepEqual((await texts()).slice(-3), ['넷', '다섯', '멈췄어요.']);
  assert.deepEqual(Object.keys(board()), ['card2']);
});

test('사용량: 화면에 주고, 서버를 다시 켜도 남는다', async (t) => {
  const file = path.join(tmp, 'usage', 'board.json');
  const ai = slowAi();
  // 예전 형식의 대화 파일도 그대로 연다
  const old = { by: 'me', id: 'm', text: '옛말', selected: null, images: [] };
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file.replace('.json', '.chat.json'), JSON.stringify({ model: '', current: 'c', queue: [], chats: [{ id: 'c', messages: [old] }] }));
  const first = await open(t, file, ai.ask);
  assert.equal((await first.state()).usage, null);
  assert.deepEqual((await first.state()).messages, [old]);
  await first.say('안녕');
  assert.ok(promptFor(ai.calls[0]).includes('사용자: 옛말'));

  const usage = usageFrom({ unifiedWindows: { seven_day: { utilization: 0.44, resetsAt: 1797868800 } } });
  assert.deepEqual(usage, { weekly: { used: 44, resetsAt: 1797868800000 }, fiveHour: null });
  assert.deepEqual(usageFrom(undefined), { weekly: null, fiveHour: null });
  ai.calls[0].onUsage(usage);
  assert.deepEqual((await first.state()).usage, usage);
  ai.calls[0].finish();
  await first.chat();
  first.close();
  assert.deepEqual((await (await open(t, file, ai.ask)).state()).usage, usage);
});

test('프로젝트 폴더로 열기: 보드는 board/ 안에, AI는 폴더 전체를 읽는다', async (t) => {
  const root = path.join(tmp, 'game');
  assert.throws(() => locate(root), /그런 폴더가 없어요/);
  assert.ok(!fs.existsSync(root));
  fs.mkdirSync(root);
  const place = locate(root);
  assert.deepEqual(place, { file: path.join(root, 'board', 'board.json'), root });
  const json = path.join(root, 'other.json');
  assert.deepEqual(locate(json), { file: json, root });

  const ai = slowAi();
  const { say, put, chat } = await open(t, place.file, ai.ask, place.root);
  const src = await (await put('text/plain', '글')).text();
  assert.match(src, /^assets\//);
  assert.ok(fs.existsSync(path.join(root, 'board', src)));
  await say('안녕');
  assert.equal(ai.calls[0].dir, root);
  assert.equal(ai.calls[0].assets, 'board/assets');
  ai.calls[0].finish();
  await chat();
});

test('인터넷 그림: 받은 것만 넣고, 못 받은 자리는 그대로 둔다', async (t) => {
  const file = path.join(tmp, 'web', 'board.json');
  const png = Buffer.from('\x89PNG\r\n\x1a\n그림', 'latin1');
  const image = (src) => ({ type: 'image', src, text: '장면' });
  const ask = async () => ({
    reply: '넣었어요',
    ops: [
      { id: 'spot', set: image('https://game.example/a.png') },
      { id: 'lost', set: image('https://game.example/none.png') },
    ],
  });
  const download = async (src) => {
    if (src.endsWith('none.png')) throw new Error('사이트가 주지 않았어요 (404)');
    return { bytes: png, ext: imageType(png) };
  };
  const { say, chat, url, board } = await open(t, file, ask, undefined, { fetchImage: download });
  const spot = normalize({ type: 'rect', text: '그림 자리' });
  fs.writeFileSync(file, JSON.stringify({ cards: { spot, lost: spot } }));
  await say('그림 찾아줘');
  const answer = await chat();
  assert.match(answer.text, /1장은 가져오지 못했어요.*404/);
  const cards = board();
  assert.equal(cards.spot.type, 'image');
  assert.match(cards.spot.src, /^assets\/.+\.png$/);
  assert.equal((await fetch(`${url}/${cards.spot.src}`)).headers.get('content-type'), 'image/png');
  assert.deepEqual(cards.lost, spot);
  for (const op of answer.undo) apply(cards, op);
  assert.equal(cards.spot.type, 'rect');
});

test('인터넷 그림: 이 컴퓨터와 안쪽 망에는 가지 않는다', async () => {
  for (const address of ['127.0.0.1', '10.1.2.3', '192.168.0.1', '172.20.0.1', '169.254.169.254']) assert.ok(isInside(address), address);
  assert.ok(!isInside('8.8.8.8'));
  const { signal } = new AbortController();
  for (const url of ['http://example.com/a.png', 'https://127.0.0.1/a.png', 'https://2130706433/a.png', 'https://[::1]/a.png', 'https://localhost/a.png', 'file:///C:/a.png']) {
    await assert.rejects(fetchImage(url, signal), /갈 수 없는 주소/, url);
  }
  assert.equal(imageType(Buffer.from('<svg></svg>')), null);
});

test('표: 줄마다 칸 수를 맞추고, 잘못 쓴 표도 연다', () => {
  assert.deepEqual(normalize({ type: 'table', rows: [['가', '나'], ['다'], '틀림', [1, null]] }).rows, [['가', '나'], ['다', ''], ['1', '']]);
  assert.deepEqual(normalize({ type: 'table' }).rows, [['']]);
});

test('표의 한 칸만 바꾸면, 그사이 AI가 바꾼 다른 칸이 저장과 되돌리기 뒤에도 남는다', () => {
  const cards = { t: normalize({ type: 'table', rows: [['가', '나']] }) };
  const mine = { id: 't', cell: [0, 0], set: { ...cards.t, rows: [['내 글', '나']] } };
  assert.ok(isOp(mine));
  cards.t.rows = [['가', 'AI 글']];
  const back = apply(cards, mine);
  assert.deepEqual(cards.t.rows, [['내 글', 'AI 글']]);
  cards.t.rows = [['내 글', 'AI 새 글']];
  assert.ok(isOp(back));
  apply(cards, back);
  assert.deepEqual(cards.t.rows, [['가', 'AI 새 글']]);

  // AI가 줄을 줄였으면 다시 늘려 얹고, AI가 표를 지웠으면 쓰던 표를 살린다
  const second = { id: 't', cell: [1, 0], set: { ...cards.t, rows: [['가', '나'], ['내 글', '']] } };
  assert.ok(isOp(apply(cards, second)));
  assert.deepEqual(cards.t.rows, [['가', 'AI 새 글'], ['내 글', '']]);
  delete cards.t;
  apply(cards, second);
  assert.deepEqual(cards.t.rows, second.set.rows);
});

test('구역: 카드는 가운데가 들어간 가장 작은 구역의 것이다', () => {
  const cards = {
    big: normalize({ type: 'section', x: 0, y: 0, w: 1000, h: 1000 }),
    small: normalize({ type: 'section', x: 0, y: 0, w: 300, h: 300 }),
    a: normalize({ x: 50, y: 50 }),
    b: normalize({ x: 500, y: 500 }),
    c: normalize({ x: 950, y: 0 }),
    l: normalize({ type: 'line', from: 'a', to: 'b' }),
  };
  assert.deepEqual(['a', 'b', 'c', 'l', 'small'].map((id) => sectionOf(cards, id)), ['small', 'big', null, null, null]);
});

test('기획서: 구역과 읽는 순서대로 쓰고, 사람이 쓴 문서는 덮어쓰지 않는다', async (t) => {
  const cards = {
    s: normalize({ type: 'section', text: '전투', x: 0, y: 500 }),
    n: normalize({ text: '보스\n세 단계', x: 100, y: 600 }),
    c: normalize({ type: 'comment', by: 'me', on: 'n', text: '좋아요' }),
    t: normalize({ type: 'table', text: '표', x: 0, y: 100, rows: [['가|나', '다'], ['라\n마', '']] }),
    v: normalize({ type: 'link', text: '영상', url: 'https://example.com/v', x: 0, y: 0 }),
    l: normalize({ type: 'line', from: 'v', to: 'n', text: '참고' }),
  };
  const md = toMarkdown(cards);
  const at = ['- [영상](https://example.com/v)', '| 가\\|나 | 다 |\n| --- | --- |\n| 라<br>마 |  |', '## 전투', '- **보스**\n  세 단계', '> 댓글 (나): 좋아요', '- 영상 → 보스: 참고'].map((part) => md.indexOf(part));
  assert.ok(at.every((v, i) => v > (at[i - 1] ?? 0)), md);

  const file = path.join(tmp, 'doc', 'plan.json');
  const { url } = await open(t, file);
  const save = () => fetch(`${url}/export`, { method: 'POST' });
  const target = await (await save()).text();
  assert.equal(target, path.join(tmp, 'doc', 'plan.md'));
  assert.equal((await save()).status, 200);
  fs.writeFileSync(target, '내가 쓴 글');
  assert.equal((await save()).status, 500);
  assert.equal(fs.readFileSync(target, 'utf8'), '내가 쓴 글');
});

test('되돌아갈 지점: AI가 바꾸기 전을 남기고, 파일이 깨져도 돌아간다', async (t) => {
  const file = path.join(tmp, 'snap', 'board.json');
  const { say, chat, url, board } = await open(t, file, async () => ({ reply: '지웠어요', ops: [{ id: 'a', set: null }] }));
  const post = (where, body) => fetch(url + where, { method: 'POST', body: JSON.stringify(body) });
  fs.writeFileSync(file, JSON.stringify({ cards: { a: normalize({ text: '소중한 글' }) } }));
  await say('지워줘');
  await chat();
  assert.deepEqual(board(), {});
  const [auto] = await (await fetch(`${url}/snapshots`)).json();
  assert.deepEqual([auto.name, auto.auto, auto.count], ['AI가 바꾸기 전', true, 1]);
  fs.writeFileSync(file, '깨짐');
  assert.equal((await post('/restore', { id: auto.id })).status, 200);
  assert.equal(board().a.text, '소중한 글');
  assert.equal((await post('/restore', { id: '../board' })).status, 400);

  await post('/snapshots', { name: '첫 안' });
  await post('/ops', [{ id: 'a', set: { text: '바뀐 글' } }]);
  const [named] = await (await fetch(`${url}/snapshots`)).json();
  assert.equal(named.name, '첫 안');
  await post('/restore', { id: named.id });
  assert.equal(board().a.text, '소중한 글');
  const [before] = await (await fetch(`${url}/snapshots`)).json();
  await post('/restore', { id: before.id }); // 돌아가기 전으로 다시
  assert.equal(board().a.text, '바뀐 글');
  for (let i = 0; i < 33; i++) {
    await post('/ops', [{ id: 'a', set: { x: i } }]);
    await post('/restore', { id: named.id });
  }
  const left = await (await fetch(`${url}/snapshots`)).json();
  assert.equal(left.filter((s) => s.auto).length, 30);
  assert.ok(left.some((s) => s.name === '첫 안'));
});

test('링크: 제목과 그림을 채우고, 못 받아도 카드는 만든다', async (t) => {
  assert.deepEqual(readPage(`<title>옛 제목</title><meta content='A &amp; B&#39;s' property="og:title"><meta name="twitter:image" content="/a.png">`, 'https://ex.com/x/y'), { title: "A & B's", image: 'https://ex.com/a.png' });
  assert.deepEqual(readPage('<title> 그냥\n제목 </title>', 'https://ex.com'), { title: '그냥 제목', image: '' });
  const png = { bytes: Buffer.from('\x89PNG\r\n\x1a\n그림', 'latin1'), ext: '.png' };
  const fetchLink = async (url) => {
    if (url.includes('lost')) throw new Error('없음');
    return { title: '영상 제목', image: png };
  };
  const ask = async () => ({ reply: '넣었어요', ops: ['ok', 'lost'].map((id) => ({ id, set: { type: 'link', x: 0, y: 0, url: `https://ex.com/${id}` } })) });
  const { url, say, chat, board } = await open(t, path.join(tmp, 'link', 'board.json'), ask, undefined, { fetchLink });
  await say('영상 찾아줘');
  await chat();
  const { ok, lost } = board();
  assert.deepEqual([ok.text, lost.text, lost.src], ['영상 제목', 'ex.com', '']);
  assert.match(ok.src, /^assets\/.+\.png$/);
  const bad = await fetch(`${url}/link`, { method: 'POST', body: JSON.stringify({ url: 'javascript:alert(1)' }) });
  assert.equal(bad.status, 500);
});

test('보드 사진: 찍어 보낸 말에만 AI에게 알린다', async (t) => {
  const seen = [];
  const ask = async (context) => {
    seen.push(/assets\/view\.png/.test(promptFor(context)));
    return { reply: '네', ops: [] };
  };
  const file = path.join(tmp, 'view', 'board.json');
  const { url, say, chat } = await open(t, file, ask);
  assert.equal((await fetch(`${url}/view`, { method: 'POST', body: '<svg/>' })).status, 400);
  assert.equal((await fetch(`${url}/view`, { method: 'POST', body: Buffer.from('\x89PNG\r\n\x1a\n', 'latin1') })).status, 200);
  assert.ok(fs.existsSync(path.join(tmp, 'view', 'assets', 'view.png')));
  await say('봐줘', { view: true });
  await chat();
  await say('고마워');
  await chat();
  assert.deepEqual(seen, [true, false]);
});

test('답변 형식: 고치면 다음 답부터 AI에게 가고, 비우면 처음으로 돌아간다', async (t) => {
  const seen = [];
  const ask = async ({ assets, format }) => {
    seen.push(guideFor(assets, format).includes('세 줄로만 답해'));
    return { reply: '네', ops: [] };
  };
  const file = path.join(tmp, 'format', 'board.json');
  const { act, say, chat, state } = await open(t, file, ask);
  const turn = async () => {
    await say('안녕');
    await chat();
  };
  await turn();
  assert.equal((await act('format', { text: '세 줄로만 답해' })).status, 200);
  assert.equal((await act('format', { text: '가'.repeat(4001) })).status, 400);
  assert.equal((await state()).format, '세 줄로만 답해');
  await turn();
  await act('format', { text: ' ' });
  const { format, defaultFormat } = await state();
  assert.equal(format, defaultFormat);
  await turn();
  assert.deepEqual(seen, [false, true, false]);
});

test('서브보드: 없는 곳이나 자기 안에 든 카드는 전체에 보이고, 구역은 같은 보드의 카드만 갖는다', () => {
  const at = (type, x, inside) => normalize({ type, x, y: 0, w: 100, h: 100, in: inside });
  const cards = {
    sub: at('board', 0), deep: at('board', 0, 'sub'), in1: at('note', 0, 'sub'), in2: at('note', 0, 'deep'),
    lost: at('note', 0, '없음'), odd: at('note', 0, 'in1'), a: at('board', 0, 'b'), b: at('board', 0, 'a'), c: at('note', 0, 'a'),
    area: at('section', 0, 'sub'),
  };
  assert.deepEqual(
    Object.fromEntries(Object.keys(cards).map((id) => [id, boardOf(cards, id)])),
    { sub: null, deep: 'sub', in1: 'sub', in2: 'deep', lost: null, odd: null, a: null, b: null, c: 'a', area: 'sub' },
  );
  assert.equal(sectionOf(cards, 'in1'), 'area');
  assert.equal(sectionOf(cards, 'lost'), null);
  assert.ok(isOp({ id: 'a', set: { in: null } }) && isOp({ id: 'a', set: { in: 'sub' } }) && !isOp({ id: 'a', set: { in: 3 } }));
  const start = structuredClone(cards);
  apply(cards, apply(cards, { id: 'lost', set: { in: 'sub' } }));
  assert.equal(boardOf(cards, 'lost'), null);
  assert.deepEqual(Object.keys(cards), Object.keys(start));
});

test('서브보드: 기획서에는 한 단계 아래 제목으로 들어간다', () => {
  const card = (type, text, inside) => normalize({ type, text, in: inside });
  const text = toMarkdown({ top: card('note', '밖'), s: card('board', '참고'), n: card('note', '안', 's'), t: card('text', '글', 's'), d: card('board', '', 's'), e: card('note', '더 안', 'd') });
  assert.match(text, /- 밖\n\n## 참고\n\n- 안\n\n#### 글\n\n### 이름 없는 서브보드\n\n- 더 안\n/);
});

test('서브보드: AI는 보고 있는 곳을 알고, 새 카드는 거기에 들어간다', async (t) => {
  const file = path.join(tmp, 'sub', 'board.json');
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify({ cards: { s: normalize({ type: 'board', text: '참고' }) } }));
  const prompts = [];
  const { say, chat, board } = await open(t, file, async (given) => {
    prompts.push(promptFor(given));
    const ops = [{ id: 'here', set: { type: 'note', text: '안' } }, { id: 'out', set: { type: 'note', text: '밖', in: '' } }, { id: 's', set: { text: '참고 게임' } }];
    return { reply: '네', ops: prompts.length === 1 ? ops : [{ id: 'later', set: { type: 'note', text: '전체' } }] };
  });
  await say('넣어 줘', { at: 's' });
  await chat();
  assert.match(prompts[0], /\[보고 있는 곳\] 서브보드 "참고" \(in: s\)/);
  assert.equal(board().here.in, 's');
  assert.equal(board().out.in, null);
  assert.equal(board().s.in, null);
  await say('여기에도', { at: '지워진 것' });
  await chat();
  assert.match(prompts[1], /\[보고 있는 곳\] 전체 보드/);
  assert.equal(boardOf(board(), 'later'), null);
});
