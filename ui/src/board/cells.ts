/** 엑셀에서 복사한 글을 칸들로 나눈다. 엑셀은 줄바꿈이나 탭이 든 칸을 따옴표로 감싼다. */
export function readCells(text: string) {
  const rows: string[][] = [[]];
  const clean = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  for (const [, quoted, plain, end] of clean.matchAll(/(?:"((?:[^"]|"")*[\n\t](?:[^"]|"")*)"|([^\t\n]*))(\t|\n|$)/g)) {
    rows.at(-1)!.push(quoted?.replaceAll('""', '"') ?? plain);
    if (!end) break;
    if (end === '\n') rows.push([]);
  }
  return rows;
}
