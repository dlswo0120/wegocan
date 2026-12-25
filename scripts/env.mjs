// .env 파일을 읽어 process.env에 넣습니다. 외부 패키지를 쓰지 않습니다.
import { readFileSync, existsSync } from 'node:fs';

export function loadEnv(path = '.env') {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    if (!process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

export function need(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`${name}이(가) 없습니다. .env.example을 .env로 복사하고 값을 넣어 주세요.`);
    process.exit(1);
  }
  return v;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
