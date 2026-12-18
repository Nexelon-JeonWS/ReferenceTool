// 링크 카드: 웹 페이지의 제목과 대표 그림을 읽는다.
import { fetchImage, fetchPage } from './web.mjs';

const NAMES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (text) =>
  text
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => {
      const code = dec ? Number(dec) : parseInt(hex, 16);
      return name ? (NAMES[name.toLowerCase()] ?? all) : code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .replace(/\s+/g, ' ')
    .trim();

/** 페이지 글에서 { title, image }를 찾는다. 없으면 빈 글. */
export function readPage(html, base) {
  const meta = {};
  for (const [tag] of html.matchAll(/<meta\s[^>]*>/gi)) {
    const attr = (name) => tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))?.slice(1).find((v) => v !== undefined);
    const key = (attr('property') ?? attr('name'))?.toLowerCase();
    if (key) meta[key] ??= decode(attr('content') ?? '');
  }
  const title = meta['og:title'] || meta['twitter:title'] || decode(html.match(/<title[^>]*>([^<]*)/i)?.[1] ?? '');
  const image = meta['og:image'] || meta['twitter:image'];
  return { title: title.slice(0, 200), image: (image && URL.parse(image, base)?.href) || '' };
}

/** { title, image: { bytes, ext } | null }. 그림을 못 받아도 제목은 돌려준다. */
export async function fetchLink(url, signal) {
  const page = await fetchPage(url, signal);
  const { title, image } = readPage(page.html, page.url);
  return { title, image: image ? await fetchImage(image, signal).catch(() => null) : null };
}
