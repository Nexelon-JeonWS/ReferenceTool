import fs from 'node:fs';

/** 쓰다가 꺼져도 원본이 깨지지 않게 옆에 쓰고 바꿔치기한다. */
export function writeJson(file, data) {
  fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(data, null, 2)}\n`);
  fs.renameSync(`${file}.tmp`, file);
}
