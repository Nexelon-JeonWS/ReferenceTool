/** 문서면 보낼 종류, 아니면 빈 글. 윈도우는 .md의 종류를 모를 때가 있어 확장자로 본다. */
export const docType = ({ name }: File) =>
  /\.(md|markdown)$/i.test(name) ? 'text/markdown' : /\.txt$/i.test(name) ? 'text/plain' : '';

async function readText(file: File) {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('euc-kr').decode(bytes); // 옛 한국어 메모장 파일
  }
}

/** 파일을 보드 옆 assets에 넣고 'assets/이름'을 돌려준다. */
export async function upload(file: File) {
  const doc = docType(file);
  if (!doc && !file.type.startsWith('image/')) throw new Error('그림과 .md, .txt 파일만 돼요');
  const body = doc ? await readText(file) : file;
  const res = await fetch('/assets', { method: 'POST', headers: { 'content-type': doc || file.type }, body });
  if (!res.ok) throw new Error(await res.text());
  return res.text();
}

export const assetUrl = (src: string) => `/assets/${encodeURIComponent(src.replace('assets/', ''))}`;

export const message = (err: unknown) => (err instanceof Error ? err.message : String(err));
