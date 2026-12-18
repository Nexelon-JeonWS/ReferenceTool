// 인터넷 그림과 웹 페이지를 받는다. 주소는 AI나 웹 페이지가 준 것이라 믿지 않고 하나씩 검사한다.
import dns from 'node:dns';
import https from 'node:https';
import net from 'node:net';

const MAX_IMAGE = 10 * 1024 * 1024;
const MAX_PAGE = 2 * 1024 * 1024; // 제목과 대표 그림은 앞쪽에 있어서 넘으면 자른다

// 이 컴퓨터와 집·회사 안쪽 망
const inside = new net.BlockList();
for (const [address, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
]) inside.addSubnet(address, bits);

export const isInside = (address) => inside.check(address);

/** 실제로 접속할 주소를 검사한다. 이름만 보면 안쪽 망을 가리키는 이름을 놓친다. */
function lookup(host, options, done) {
  dns.lookup(host, options, (err, address, family) => {
    const list = Array.isArray(address) ? address.map((a) => a.address) : [address];
    done(err ?? (list.some(isInside) ? new Error('갈 수 없는 주소예요') : null), address, family);
  });
}

/** 종류는 서버가 하는 말 대신 파일 앞부분으로 안다. */
export function imageType(bytes) {
  const head = bytes.toString('latin1', 0, 12);
  if (head.startsWith('\x89PNG')) return '.png';
  if (head.startsWith('\xff\xd8\xff')) return '.jpg';
  if (head.startsWith('GIF8')) return '.gif';
  if (head.startsWith('RIFF') && head.endsWith('WEBP')) return '.webp';
  return null;
}

function get(url, signal, accept, onSize) {
  return new Promise((resolve, reject) => {
    const headers = { accept, 'user-agent': 'Mozilla/5.0 (compatible; board)' };
    // shortcut: IPv4로만 간다, IPv6만 되는 사이트의 그림이 필요해지면 안쪽 망 검사를 늘린다
    const req = https.get(url, { family: 4, lookup, signal, headers }, async (res) => {
      try {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.destroy();
          return resolve({ next: new URL(res.headers.location, url) });
        }
        if (res.statusCode !== 200) throw new Error(`사이트가 주지 않았어요 (${res.statusCode})`);
        const chunks = [];
        let size = 0;
        for await (const chunk of res) {
          size += chunk.length;
          chunks.push(chunk);
          if (onSize(size)) break;
        }
        resolve({ bytes: Buffer.concat(chunks), type: res.headers['content-type'] ?? '' });
      } catch (err) {
        res.destroy();
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

/** 주소를 검사하며 따라가서 { bytes, type, url }을 돌려준다. onSize가 참을 주면 거기까지만 받는다. */
async function follow(address, signal, accept, onSize) {
  const limit = AbortSignal.any([signal, AbortSignal.timeout(20_000)]);
  let url = new URL(address);
  for (let hop = 0; hop < 5; hop++) {
    // 숫자로 된 주소는 lookup을 거치지 않아서 여기서 막는다
    if (url.protocol !== 'https:' || net.isIP(url.hostname.replace(/^\[|\]$/g, ''))) throw new Error('갈 수 없는 주소예요');
    const { next, bytes, type } = await get(url, limit, accept, onSize);
    if (bytes) return { bytes, type, url };
    url = next;
  }
  throw new Error('주소가 계속 바뀌어요');
}

/** { bytes, ext }를 돌려준다. */
export async function fetchImage(address, signal) {
  const { bytes } = await follow(address, signal, 'image/png,image/jpeg,image/webp,image/gif', (size) => {
    if (size > MAX_IMAGE) throw new Error('그림이 너무 커요 (10MB까지)');
  });
  const ext = imageType(bytes);
  if (!ext) throw new Error('PNG, JPG, GIF, WebP 그림이 아니에요');
  return { bytes, ext };
}

/** 웹 페이지의 { html, url }을 돌려준다. */
export async function fetchPage(address, signal) {
  const { bytes, type, url } = await follow(address, signal, 'text/html', (size) => size > MAX_PAGE);
  if (!/html/i.test(type)) throw new Error('웹 페이지가 아니에요');
  const charset = (type + bytes.toString('latin1', 0, 2048)).match(/charset=["']?([\w-]+)/i)?.[1] ?? 'utf-8';
  let decoder;
  try {
    decoder = new TextDecoder(charset);
  } catch {
    decoder = new TextDecoder(); // 모르는 글자 방식
  }
  return { html: decoder.decode(bytes), url };
}
