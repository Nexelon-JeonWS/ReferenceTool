// 보드 서버. 실행: node server.mjs [보드파일.json 또는 프로젝트 폴더]
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { askClaude } from './ai.mjs';
import { MODELS, apply, isAsset, isOp, normalize } from './public/model.mjs';

const PUBLIC = path.join(import.meta.dirname, 'public');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript' };
const IMAGES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
const DOCS = { '.md': 'text/markdown', '.txt': 'text/plain' };
const MAX_BODY = 30 * 1024 * 1024;
const MAX_DOC = 200 * 1024;

function writeJson(file, data) {
  // 쓰다가 꺼져도 원본이 깨지지 않게 옆에 쓰고 바꿔치기한다.
  fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(data, null, 2)}\n`);
  fs.renameSync(`${file}.tmp`, file);
}

async function readBytes(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('너무 커요 (30MB까지)');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

const readBody = async (req) => JSON.parse((await readBytes(req)).toString('utf8'));

/** 사용자가 쓴 말 { text, images, docs }. 잘못됐으면 이유(글)를 돌려준다. */
function readWords({ text, images = [], docs = [] }) {
  const valid =
    typeof text === 'string' &&
    Array.isArray(images) &&
    images.every(isAsset) &&
    Array.isArray(docs) &&
    docs.every((doc) => isAsset(doc?.src) && typeof doc.name === 'string');
  if (!valid) return '알 수 없는 말이에요';
  if (!text.trim() && !images.length && !docs.length) return '보낼 말이 없어요';
  return {
    text: text.trim(),
    images,
    // 이름은 AI 안내 문장에 들어가서 한 줄로 짧게 만든다
    docs: docs.map(({ src, name }) => ({ src, name: name.replace(/\s+/g, ' ').trim().slice(0, 100) })),
  };
}

/** 실행할 때 준 길에서 보드 파일과 AI가 읽을 폴더(root)를 정한다. */
export function locate(target) {
  const full = path.resolve(target);
  if (fs.statSync(full, { throwIfNoEntry: false })?.isDirectory()) {
    return { file: path.join(full, 'board', 'board.json'), root: full };
  }
  if (path.extname(full) !== '.json') throw new Error(`그런 폴더가 없어요: ${full}`);
  return { file: full, root: path.dirname(full) };
}

export function createBoardServer(file, ask = askClaude, root = path.dirname(file)) {
  const clients = new Set();
  const broadcast = (event) => clients.forEach((res) => res.write(`event: ${event}\ndata:\n\n`));

  function read() {
    const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    if (!data?.cards || typeof data.cards !== 'object' || Array.isArray(data.cards)) {
      throw new Error('"cards": { ... } 가 없어요');
    }
    return data;
  }

  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) writeJson(file, { cards: {} });

  // AI가 파일을 고치면 열려 있는 화면에 알린다.
  let timer;
  const watcher = fs.watch(path.dirname(file), (_event, name) => {
    if (name && name !== path.basename(file)) return;
    clearTimeout(timer);
    timer = setTimeout(() => broadcast('board'), 50);
  });

  // ---------- AI와 대화 ----------

  const assets = path.join(path.dirname(file), 'assets');
  const chatFile = `${file.replace(/\.json$/, '')}.chat.json`;
  const newChat = () => ({ id: randomUUID(), messages: [] });
  const first = newChat();
  // queue: AI가 답하는 동안 사용자가 보낸 말. 답이 끝나면 한꺼번에 이어서 보낸다.
  const state = fs.existsSync(chatFile)
    ? JSON.parse(fs.readFileSync(chatFile, 'utf8'))
    : { model: '', current: first.id, queue: [], chats: [first] };
  const currentChat = () => state.chats.find((chat) => chat.id === state.current);
  let answering = null; // 답하는 동안 { controller, doing, since, restart }

  /** 지금 답을 버린다. restart면 "멈췄어요." 없이 곧바로 다시 묻는다. 마지막에 부른 쪽이 이긴다. */
  function cancel(restart) {
    if (!answering) return;
    answering.restart = restart;
    answering.controller.abort();
  }

  function saveChat() {
    writeJson(chatFile, state);
    broadcast('chat');
  }

  /** AI의 변경을 최신 보드에 넣고, 되돌리는 op들을 돌려준다. */
  function applyAiOps(ops) {
    const data = read();
    const undo = [];
    for (const { id, set } of ops.filter(isOp)) {
      const isNew = set?.type && !data.cards[id];
      const inverse = apply(data.cards, { id, set: isNew ? normalize({ ...set, by: 'ai' }) : set });
      if (inverse) undo.unshift(inverse);
    }
    if (undo.length) writeJson(file, data);
    return undo;
  }

  /** 지금 대화에 답한다. 대기열이 빌 때까지 이어서 한다. */
  async function answer() {
    const { messages } = currentChat(); // 답하는 동안 대화를 바꿀 수 없고, 고칠 때도 같은 배열을 고친다
    let turn;
    try {
      do {
        turn = { controller: new AbortController(), doing: '보드를 보고 있어요', since: Date.now() };
        const { signal } = turn.controller;
        answering = turn;
        messages.push(...state.queue.splice(0));
        saveChat();
        let message;
        try {
          const { reply, choices, ops } = await ask({
            dir: root,
            assets: path.relative(root, assets).replaceAll('\\', '/'),
            signal,
            model: state.model,
            cards: read().cards,
            messages,
            onProgress(doing) {
              turn.doing = doing;
              broadcast('chat');
            },
            onUsage(usage) {
              state.usage = usage; // 파일에는 답이 끝날 때 같이 저장된다
              broadcast('chat');
            },
          });
          signal.throwIfAborted(); // 답이 막 끝난 순간에 멈췄어도 카드를 바꾸지 않는다
          message = { by: 'ai', text: reply, choices, undo: applyAiOps(ops) };
        } catch (err) {
          message = { by: 'ai', text: signal.aborted ? '멈췄어요.' : `답을 받지 못했어요. (${err.message})` };
        }
        if (!turn.restart) messages.push(message);
      } while (turn.restart || state.queue.length);
    } finally {
      answering = null;
      saveChat();
    }
  }

  /** /chat/… 로 온 요청. 잘못된 요청이면 이유를 돌려준다. */
  const chatActions = {
    send({ selected, now, ...body }) {
      const words = readWords(body);
      if (typeof words === 'string') return words;
      state.queue.push({
        id: randomUUID(),
        by: 'me',
        selected: typeof selected === 'string' ? selected : null,
        ...words,
      });
      if (now && answering) {
        // 바로 멈춰도 쓴 말이 사라지지 않게 대기열이 아니라 대화에 넣는다
        currentChat().messages.push(...state.queue.splice(0));
        cancel(true);
      }
      saveChat();
      if (!answering) answer().catch(console.error);
    },
    edit({ id, ...body }) {
      const { messages } = currentChat();
      const index = messages.findLastIndex((m) => m.by === 'me');
      if (index < 0 || messages[index].id !== id) return '마지막에 보낸 말만 고칠 수 있어요';
      const words = readWords(body);
      if (typeof words === 'string') return words;
      const [old, ...answers] = messages.splice(index);
      const changed = answers.flatMap((m) => m.undo ?? []).map((op) => op.id);
      // 또 고쳐도 맨 처음 요청이 바꾼 카드까지 알려 준다
      messages.push({ ...old, ...words, revised: [...new Set([...(old.revised ?? []), ...changed])] });
      cancel(true);
      saveChat();
      if (!answering) answer().catch(console.error);
    },
    unqueue({ id }) {
      state.queue = state.queue.filter((m) => m.id !== id);
      saveChat();
    },
    stop() {
      state.queue = []; // 화면이 대기 중이던 말을 입력칸으로 되돌려 놓는다
      cancel(false);
      saveChat();
    },
    new() {
      if (answering) return '답이 끝난 뒤에 해 주세요';
      if (!currentChat().messages.length) return;
      const chat = newChat();
      state.chats.push(chat);
      state.current = chat.id;
      saveChat();
    },
    open({ id }) {
      if (answering) return '답이 끝난 뒤에 해 주세요';
      if (!state.chats.some((chat) => chat.id === id)) return '없는 대화예요';
      state.current = id;
      saveChat();
    },
    model({ model }) {
      if (!Object.hasOwn(MODELS, model)) return '모르는 모델이에요';
      state.model = model;
      saveChat();
    },
  };

  const server = http.createServer(async (req, res) => {
    const send = (status, body, type = 'text/plain') => {
      res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' });
      res.end(body);
    };

    // 다른 웹사이트가 이 서버를 통해 보드를 읽거나 고치지 못하게 막는다.
    const { host, origin } = req.headers;
    const { port } = server.address();
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(host) || (origin && origin !== `http://${host}`)) {
      return send(403, '허용되지 않은 주소예요');
    }

    const { pathname } = new URL(req.url, `http://${host}`);
    try {
      if (pathname === '/board') return send(200, JSON.stringify(read()), 'application/json');

      if (pathname === '/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
        res.write(':\n\n');
        clients.add(res);
        res.on('close', () => clients.delete(res));
        return;
      }

      if (pathname === '/ops' && req.method === 'POST') {
        const ops = await readBody(req);
        if (!Array.isArray(ops) || !ops.every(isOp)) return send(400, '알 수 없는 변경이에요');
        // 늘 최신 파일 위에 바뀐 값만 얹는다. 그래야 AI가 방금 고친 다른 카드가 남는다.
        const data = read();
        for (const op of ops) apply(data.cards, op);
        writeJson(file, data);
        return send(200, 'ok');
      }

      if (pathname === '/chat') {
        const body = {
          model: state.model,
          current: state.current,
          chats: state.chats.map(({ id, messages }) => ({ id, title: messages[0]?.text.slice(0, 30) || '새 대화' })),
          messages: currentChat().messages,
          queue: state.queue,
          usage: state.usage ?? null,
          doing: answering && { text: answering.doing, since: answering.since },
        };
        return send(200, JSON.stringify(body), 'application/json');
      }

      const action = pathname.match(/^\/chat\/(\w+)$/)?.[1];
      if (action && Object.hasOwn(chatActions, action) && req.method === 'POST') {
        const problem = chatActions[action](await readBody(req));
        return problem ? send(400, problem) : send(200, 'ok');
      }

      if (pathname === '/assets' && req.method === 'POST') {
        const kinds = { ...IMAGES, ...DOCS };
        const type = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
        const ext = Object.keys(kinds).find((key) => kinds[key] === type);
        if (!ext) return send(400, 'PNG, JPG, GIF, WebP 그림과 MD, TXT 문서만 돼요');
        const bytes = await readBytes(req);
        if (ext in DOCS && bytes.length > MAX_DOC) return send(400, '문서가 너무 커요 (200KB까지)');
        const name = `${randomUUID().slice(0, 8)}${ext}`;
        fs.mkdirSync(assets, { recursive: true });
        fs.writeFileSync(path.join(assets, name), bytes);
        return send(200, `assets/${name}`);
      }

      if (pathname.startsWith('/assets/')) {
        const name = path.basename(decodeURIComponent(pathname));
        const type = IMAGES[path.extname(name).toLowerCase()];
        const bytes = type && (await fs.promises.readFile(path.join(assets, name)).catch(() => null));
        if (!bytes) return send(404, '없는 그림이에요');
        res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
        return res.end(bytes);
      }
    } catch (err) {
      return send(500, err.message);
    }

    const name = path.basename(pathname) || 'index.html';
    fs.readFile(path.join(PUBLIC, name), (err, body) =>
      err ? send(404, '없는 파일이에요') : send(200, body, MIME[path.extname(name)]),
    );
  });

  server.on('close', () => {
    watcher.close();
    cancel(false);
  });
  if (state.queue.length) answer().catch(console.error); // 지난번에 답을 못 받은 말부터 잇는다
  return server;
}

if (process.argv[1] === import.meta.filename) {
  let place;
  try {
    place = locate(process.argv[2] ?? path.join(import.meta.dirname, 'board.json'));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
  const { file, root } = place;
  const port = Number(process.env.PORT ?? 4747);
  createBoardServer(file, undefined, root)
    .on('error', (err) => {
      console.error(err.code === 'EADDRINUSE' ? `${port}번 포트를 이미 쓰고 있어요. 보드가 벌써 켜져 있는지 보세요.` : err);
      process.exit(1);
    })
    .listen(port, '127.0.0.1', () => console.log(`보드: http://127.0.0.1:${port}\n파일: ${file}`));
}
