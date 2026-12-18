// 보드 서버. 실행: node server.mjs [보드파일.json 또는 프로젝트 폴더]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { isOp, normalize } from './model.mjs';
import { askClaude } from './server/ai.mjs';
import { openAssets } from './server/assets.mjs';
import { openBoard } from './server/board.mjs';
import { openChat } from './server/chat.mjs';
import { exportTo } from './server/export.mjs';
import { fetchLink } from './server/link.mjs';
import { openFormat } from './server/format.mjs';
import { openSnapshots } from './server/snapshots.mjs';
import { fetchImage } from './server/web.mjs';

const PUBLIC = path.join(import.meta.dirname, 'dist'); // ui/를 npm run build로 묶은 것
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2' };
const MAX_BODY = 30 * 1024 * 1024;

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

/** 실행할 때 준 길에서 보드 파일과 AI가 읽을 폴더(root)를 정한다. */
export function locate(target) {
  const full = path.resolve(target);
  if (fs.statSync(full, { throwIfNoEntry: false })?.isDirectory()) {
    return { file: path.join(full, 'board', 'board.json'), root: full };
  }
  if (path.extname(full) !== '.json') throw new Error(`그런 폴더가 없어요: ${full}`);
  return { file: full, root: path.dirname(full) };
}

export function createBoardServer(file, ask = askClaude, root = path.dirname(file), web = { fetchImage, fetchLink }) {
  const clients = new Set();
  const broadcast = (event) => clients.forEach((res) => res.write(`event: ${event}\ndata:\n\n`));

  const board = openBoard(file, () => broadcast('board'));
  const assets = openAssets(path.join(path.dirname(file), 'assets'), web);
  const snapshots = openSnapshots(path.join(path.dirname(file), 'history'), board);
  const format = openFormat(`${file.replace(/\.json$/, '')}.format.md`);
  const chat = openChat({ file: `${file.replace(/\.json$/, '')}.chat.json`, board, assets, snapshots, format, root, ask, broadcast });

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
      if (pathname === '/board') return send(200, JSON.stringify(board.read()), 'application/json');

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
        board.apply(ops);
        return send(200, 'ok');
      }

      if (pathname === '/chat') return send(200, JSON.stringify(chat.view()), 'application/json');

      const action = pathname.match(/^\/chat\/(\w+)$/)?.[1];
      if (action && Object.hasOwn(chat.actions, action) && req.method === 'POST') {
        const problem = chat.actions[action](await readBody(req));
        return problem ? send(400, problem) : send(200, 'ok');
      }

      if (pathname === '/assets' && req.method === 'POST') {
        const { src, problem } = assets.upload(req.headers['content-type'], await readBytes(req));
        return problem ? send(400, problem) : send(200, src);
      }

      if (pathname === '/view' && req.method === 'POST') {
        const problem = assets.saveView(await readBytes(req));
        return problem ? send(400, problem) : send(200, 'ok');
      }

      if (pathname === '/link' && req.method === 'POST') {
        const { url } = await readBody(req);
        return send(200, JSON.stringify(await assets.link(url, AbortSignal.timeout(20_000))), 'application/json');
      }

      if (pathname === '/snapshots') {
        if (req.method === 'POST') snapshots.save(String((await readBody(req)).name ?? '').trim().slice(0, 60));
        return send(200, JSON.stringify(snapshots.list()), 'application/json');
      }

      if (pathname === '/restore' && req.method === 'POST') {
        const problem = snapshots.restore((await readBody(req)).id);
        return problem ? send(400, problem) : send(200, 'ok');
      }

      if (pathname === '/export' && req.method === 'POST') {
        const target = file.replace(/(\.json)?$/, '.md');
        const { cards } = board.read();
        exportTo(target, Object.fromEntries(Object.entries(cards).map(([id, c]) => [id, normalize(c)])));
        return send(200, target);
      }

      if (pathname.startsWith('/assets/')) {
        const image = await assets.image(path.basename(decodeURIComponent(pathname)));
        if (!image) return send(404, '없는 그림이에요');
        res.writeHead(200, { 'content-type': image.type, 'cache-control': 'no-store' });
        return res.end(image.bytes);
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
    board.close();
    chat.close();
  });
  return server;
}

if (process.argv[1] === import.meta.filename) {
  let place;
  try {
    place = locate(process.argv[2] ?? path.join(import.meta.dirname, 'board.json'));
    if (!fs.existsSync(path.join(PUBLIC, 'index.html'))) {
      throw new Error('화면이 아직 없어요. npm install 한 뒤 npm run build를 해 주세요.');
    }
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
