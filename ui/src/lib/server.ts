// 보드 메뉴가 서버에 시키는 일.
import { flush, isSaving } from './save';

/** 안 보낸 변경부터 보내고 시킨다. 못 보냈으면 시키지 않는다. */
export async function ask(path: string, body: object = {}) {
  await flush();
  if (isSaving()) throw new Error('아직 저장하지 못한 변경이 있어요');
  const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(await res.text());
  return res;
}
