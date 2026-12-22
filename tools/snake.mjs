// 贡献贪吃蛇：读取公开贡献日历，画最近 26 周。无第三方依赖。
// 用法：node tools/snake.mjs [本地数据.json]
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const USER = 'qaqms', WEEKS = 26, DAY = 86400000;
const PITCH = 31, CELL = 26, PAD = 16, STEP = 0.11, BODY = 6;
const THEMES = {
  dark: { panel: '#2a1a1b', rule: '#4a3230', levels: ['#392524', '#713324', '#a84c29', '#e07b39', '#ffb765'], snake: '#ffc3cb', eye: '#2a1a1b' },
  light: { panel: '#fcf0e8', rule: '#efdccd', levels: ['#f3e1d5', '#f8c9a4', '#ef9c5e', '#d9672f', '#a83c1a'], snake: '#d9607f', eye: '#fff' },
};

async function loadDays() {
  if (process.argv[2]) return JSON.parse(await readFile(process.argv[2], 'utf8')).days;
  const res = await fetch(`https://github.com/users/${USER}/contributions`, { headers: { 'User-Agent': 'profile-snake' }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`Contribution calendar returned ${res.status}`);
  const html = await res.text();
  return [...html.matchAll(/<td\b[^>]*data-date="[^>]*>/g)].map(([tag]) => ({
    date: tag.match(/data-date="([\d-]+)"/)[1], level: Number(tag.match(/data-level="(\d)"/)?.[1]),
  }));
}

function render(days, c) {
  const last = Date.parse(days.at(-1).date);
  const start = last - (new Date(last).getUTCDay() + (WEEKS - 1) * 7) * DAY;
  const level = new Map(days.map(d => [Date.parse(d.date), d.level]));
  const xy = (col, row) => [PAD + col * PITCH, PAD + row * PITCH];

  // 蛇按列上下来回走，从左侧进，从右侧出
  const path = [];
  for (let i = BODY; i > 0; i--) path.push([-i, 0]);
  for (let col = 0; col < WEEKS; col++) for (let i = 0; i < 7; i++) path.push([col, col % 2 ? 6 - i : i]);
  const exit = path.at(-1)[1];
  for (let i = 0; i <= BODY; i++) path.push([WEEKS + i, exit]);
  const steps = path.length + 12, seconds = (steps * STEP).toFixed(2), pct = i => `${(i / steps * 100).toFixed(2)}%`;

  let cells = '', css = '';
  path.forEach(([col, row], i) => {
    const time = start + (col * 7 + row) * DAY;
    if (col < 0 || col >= WEEKS || time > last) return;
    const n = level.get(time) ?? 0, [x, y] = xy(col, row);
    cells += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="6" fill="${c.levels[n]}"${n ? ` class="c" style="animation-name:e${i}"` : ''}/>`;
    if (n) css += `@keyframes e${i}{0%,${pct(i)}{fill:${c.levels[n]}}${pct(i + 0.6)},97%{fill:${c.levels[0]}}100%{fill:${c.levels[n]}}}`;
  });
  const turns = path.filter((p, i) => {
    const a = path[i - 1], b = path[i + 1];
    return !a || !b || a[0] + b[0] !== 2 * p[0] || a[1] + b[1] !== 2 * p[1];
  });
  const move = turns.map(p => { const [x, y] = xy(...p); return `${pct(path.indexOf(p))}{transform:translate(${x}px,${y}px)}`; }).join('');
  const [ex, ey] = xy(...path.at(-1));
  let snake = '';
  for (let i = BODY - 1; i >= 0; i--) {
    const s = CELL + 2 - i * 2.4, o = (CELL - s) / 2;
    snake += `<g class="s" style="animation-delay:${(i * STEP).toFixed(2)}s"><rect x="${o}" y="${o}" width="${s}" height="${s}" rx="${i ? 9 : 11}" fill="${c.snake}" opacity="${1 - i * 0.09}"/>${i ? '' : `<circle cx="8.5" cy="13" r="2.6" fill="${c.eye}"/><circle cx="17.5" cy="13" r="2.6" fill="${c.eye}"/>`}</g>`;
  }
  const W = 832, H = PAD * 2 + 6 * PITCH + CELL;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Contributions over the last ${WEEKS} weeks">
<style>.c,.s{animation-duration:${seconds}s;animation-iteration-count:infinite;animation-timing-function:linear}.s{animation-name:m;transform:translate(-300px,0)}@keyframes m{${move}100%{transform:translate(${ex}px,${ey}px)}}${css}@media(prefers-reduced-motion:reduce){.c{animation:none}.s{display:none}}</style>
<clipPath id="p"><rect width="${W}" height="${H}" rx="14"/></clipPath><g clip-path="url(#p)"><rect width="${W}" height="${H}" fill="${c.panel}"/>${cells}${snake}</g><rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="13.5" fill="none" stroke="${c.rule}"/></svg>\n`;
}

const days = (await loadDays()).sort((a, b) => a.date.localeCompare(b.date));
if (days.length < 350 || days.some(d => !(d.level >= 0 && d.level <= 4))) throw new Error(`Contribution calendar looks incomplete (${days.length} days)`);
for (const [name, colors] of Object.entries(THEMES)) await writeFile(fileURLToPath(new URL(`../assets/snake-${name}.svg`, import.meta.url)), render(days, colors));
console.log(`Snake updated through ${days.at(-1).date}`);
