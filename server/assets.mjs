// 보드 옆 assets 폴더: 그림과 문서를 넣고 꺼낸다.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isLink } from '../model.mjs';
import { imageType } from './web.mjs';

const IMAGES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
const DOCS = { '.md': 'text/markdown', '.txt': 'text/plain' };
const MAX_DOC = 200 * 1024;
const VIEW = 'view.png';

export function openAssets(dir, { fetchImage, fetchLink }) {
  function save(bytes, ext, name = `${randomUUID().slice(0, 8)}${ext}`) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, name), bytes);
    return `assets/${name}`;
  }

  return {
    dir,

    /** 사용자가 올린 파일을 넣고 { src }를, 안 되면 { problem }을 돌려준다. */
    upload(contentType, bytes) {
      const kinds = { ...IMAGES, ...DOCS };
      const type = contentType?.split(';')[0].trim().toLowerCase();
      const ext = Object.keys(kinds).find((key) => kinds[key] === type);
      if (!ext) return { problem: 'PNG, JPG, GIF, WebP 그림과 MD, TXT 문서만 돼요' };
      if (ext in DOCS && bytes.length > MAX_DOC) return { problem: '문서가 너무 커요 (200KB까지)' };
      return { src: save(bytes, ext) };
    },

    /** 화면에 보일 그림 { type, bytes }. 없거나 그림이 아니면 null. */
    async image(name) {
      const type = IMAGES[path.extname(name).toLowerCase()];
      const bytes = type && (await fs.promises.readFile(path.join(dir, name)).catch(() => null));
      return bytes ? { type, bytes } : null;
    },

    /** 보드 사진. AI가 배치를 눈으로 볼 때 읽는다. */
    saveView(bytes) {
      if (imageType(bytes) !== '.png') return 'PNG 그림이 아니에요';
      save(bytes, '.png', VIEW);
    },

    /** 링크 카드에 넣을 { text, src }. 사이트가 안 주면 있는 것만 채운다. */
    async link(url, signal) {
      if (!isLink(url)) throw new Error('웹 주소가 아니에요');
      const { title, image } = await fetchLink(url, signal).catch(() => ({}));
      signal.throwIfAborted();
      return { text: title || new URL(url).hostname, src: image ? save(image.bytes, image.ext) : '' };
    },

    /** AI가 인터넷 주소로 적은 그림을 받아 assets 파일로 바꾼다. 못 받은 그림의 변경은 빼고 이유를 모은다. */
    async bring(ops, signal) {
      const failed = [];
      const got = await Promise.all(
        ops.map(async (op) => {
          const { src, type, url } = op?.set ?? {};
          if (type === 'link' && !src && isLink(url)) {
            const found = await this.link(url, signal);
            return { op: { ...op, set: { ...op.set, text: op.set.text || found.text, src: found.src } } };
          }
          if (typeof src !== 'string' || !/^https?:/i.test(src)) return { op };
          try {
            return { op, image: await fetchImage(src, signal) };
          } catch (err) {
            failed.push(err.name === 'TimeoutError' ? '너무 오래 걸렸어요' : err.message);
            return null;
          }
        }),
      );
      signal.throwIfAborted(); // 받는 사이 멈췄으면 파일도 남기지 않는다
      const ready = got
        .filter(Boolean)
        .map(({ op, image }) => (image ? { ...op, set: { ...op.set, src: save(image.bytes, image.ext) } } : op));
      return { ready, failed };
    },
  };
}
