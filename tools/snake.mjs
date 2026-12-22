// 贡献贪吃蛇：读取公开贡献日历，画最近 26 周。无第三方依赖。
// 没有贡献的日子是小圆点，有贡献的日子是食物，越多越大越亮；蛇会自己去找最近的食物。
// 用法：node tools/snake.mjs [本地数据.json]
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const USER = 'qaqms', WEEKS = 26, DAY = 86400000;
const W = 832, PITCH = 30, LEFT = 41, TOP = 50, SPEED = 210, BODY = 170, SIZE = [0, 11, 15, 19, 22];
const H = TOP + 6 * PITCH + 34;
const THEMES = {
  dark: { panel: '#2a1a1b', rule: '#4a3230', text: '#a98d82', dot: '#4d3533', food: ['', '#8a4028', '#c25d2f', '#ee8b42', '#ffc27a'], snake: '#f6a9a0', shine: '#ffd3cb', cheek: '#e8736f', eye: '#2a1a1b' },
  light: { panel: '#fcf0e8', rule: '#efdccd', text: '#8d6f62', dot: '#e6cfc0', food: ['', '#f6c39d', '#ee9a5f', '#d96b32', '#a83c1a'], snake: '#e58b86', shine: '#f7bdb6', cheek: '#c9504f', eye: '#37231c' },
};
const f = n => String(+n.toFixed(2));

async function loadDays() {
  if (process.argv[2]) return JSON.parse(await readFile(process.argv[2], 'utf8')).days;
  const res = await fetch(`https://github.com/users/${USER}/contributions`, { headers: { 'User-Agent': 'profile-snake' }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`Contribution calendar returned ${res.status}`);
  const html = await res.text();
  return [...html.matchAll(/<td\b[^>]*data-date="[^>]*>/g)].map(([tag]) => ({
    date: tag.match(/data-date="([\d-]+)"/)[1], level: Number(tag.match(/data-level="(\d)"/)?.[1]),
  }));
}

// 每次用广度优先找最近的食物，不穿过自己的身体，也不原地掉头
function route(food) {
  const left = new Set(food), path = [[-2, 3], [-1, 3], [0, 3]], key = (c, r) => `${c},${r}`;
  const tail = Math.ceil(BODY / PITCH);
  left.delete('0,3');
  while (left.size) {
    const search = avoid => {
      const start = path.at(-1), from = new Map([[key(...start), null]]), queue = [start];
      const blocked = new Set(path.slice(-1 - avoid, -1).map(p => key(...p)));
      for (const p of queue) {
        const k = key(...p);
        if (left.has(k)) { const out = []; for (let q = p; q !== start; q = from.get(key(...q))) out.unshift(q); return out; }
        const prev = from.get(k) ?? path.at(-2), dx = p[0] - prev[0], dy = p[1] - prev[1];
        for (const [x, y] of [[dx, dy], [dy, dx], [-dy, -dx]]) {   // 优先直行，少拐弯
          const n = [p[0] + x, p[1] + y], nk = key(...n);
          if (n[0] < 0 || n[0] >= WEEKS || n[1] < 0 || n[1] > 6 || from.has(nk) || blocked.has(nk)) continue;
          from.set(nk, p); queue.push(n);
        }
      }
    };
    const next = search(tail) ?? search(1);
    if (!next) throw new Error('Snake could not reach every contribution');
    for (const p of next) { path.push(p); left.delete(key(...p)); }
  }
  // 吃完后离开画面：先走到最近的上下边，再直行出去
  const [c, r] = path.at(-1), [pc, pr] = path.at(-2), dir = c !== pc ? [c - pc, 0] : [0, r - pr];
  for (let i = 1, n = [c, r]; i < 60 && n[0] > -9 && n[0] < WEEKS + 9 && n[1] > -9 && n[1] < 16; i++) path.push(n = [c + dir[0] * i, r + dir[1] * i]);
  return path;
}

function render(days, c) {
  const last = Date.parse(days.at(-1).date);
  const start = last - (new Date(last).getUTCDay() + (WEEKS - 1) * 7) * DAY;
  const at = (col, row) => [LEFT + col * PITCH, TOP + row * PITCH];
  const food = new Map();
  let dots = '', months = '', shown = -1;
  for (const d of days) {
    const n = Math.round((Date.parse(d.date) - start) / DAY);
    if (n < 0) continue;
    const col = Math.floor(n / 7), row = n % 7, [x, y] = at(col, row), day = new Date(d.date);
    dots += `M${x} ${y}h0`;
    if (d.level) food.set(`${col},${row}`, d.level);
    if (row === 0 && day.getUTCDate() <= 7 && col > shown) { months += `<text x="${x - 8}" y="24">${day.toLocaleString('en', { month: 'short', timeZone: 'UTC' })}</text>`; shown = col + 1; }
  }

  // 拐角走圆弧，并记录到达每一格时走过的距离
  const path = route(food.keys()), h = PITCH / 2, eaten = new Map();
  let d = `M${at(...path[0]).join(' ')}`, dist = 0;
  path.slice(1, -1).forEach((p, i) => {
    const a = path[i], b = path[i + 2], [x, y] = at(...p);
    const [ix, iy] = [x + (a[0] - p[0]) * h, y + (a[1] - p[1]) * h], [ox, oy] = [x + (b[0] - p[0]) * h, y + (b[1] - p[1]) * h];
    if (!i) { d += `L${ix} ${iy}`; dist += h; }
    const turn = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]);
    const step = turn ? Math.PI / 2 * h : PITCH;
    d += turn ? `A${h} ${h} 0 0 ${turn > 0 ? 1 : 0} ${ox} ${oy}` : `L${ox} ${oy}`;
    const k = p.join(','); if (food.has(k) && !eaten.has(k)) eaten.set(k, dist + step / 2);
    dist += step;
  });
  const total = dist, end = total / (total + 2.4 * SPEED) * 100, pct = s => `${f(s / total * end)}%`;
  const seconds = f((total + 2.4 * SPEED) / SPEED);

  let meals = '', css = '';
  for (const [k, n] of food) {
    const [x, y] = at(...k.split(',').map(Number)), s = SIZE[n], e = eaten.get(k), id = k.replace(',', '_');
    meals += `<rect x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}" rx="${f(s * 0.32)}" fill="${c.food[n]}" class="a" style="transform-origin:${x}px ${y}px;animation-name:f${id}"/>`;
    css += `@keyframes f${id}{0%,${pct(Math.max(0, e - 16))}{transform:scale(1)}${pct(e + 2)},${f(end + (100 - end) * 0.55)}%{transform:scale(0)}100%{transform:scale(1)}}`;
  }

  // 身体是同一条线叠出来的：外层长而细，内层短而粗，尾巴自然收尖
  let body = '';
  const layers = 14, layer = (cls, len, width, colour, lead) => {
    css += `@keyframes ${cls}{0%{stroke-dashoffset:${f(len)}}${f(end)}%,100%{stroke-dashoffset:${f(len - total)}}}`;
    return `<use href="#r" class="a" stroke="${colour}" stroke-width="${f(width)}" stroke-dasharray="${f(len)} ${f(total * 2)}" style="animation-name:${cls}"${lead}/>`;
  };
  for (let i = 0; i < layers; i++) { const t = i / (layers - 1); body += layer(`b${i}`, BODY * (1 - t * 0.62), 5 + 11 * Math.sin(t * Math.PI / 2), c.snake, ''); }
  body += layer('s', BODY * 0.55, 3, c.shine, ' opacity=".6"');
  css += `@keyframes h{0%{offset-distance:0%}${f(end)}%,100%{offset-distance:100%}}@keyframes t{0%,78%,100%{transform:scaleX(0)}84%,94%{transform:scaleX(1)}}@keyframes k{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}`;
  const eye = y => `<g class="k" style="transform-origin:4px ${y}px"><circle cx="4" cy="${y}" r="2.7" fill="${c.eye}"/><circle cx="4.9" cy="${y - 0.9}" r=".95" fill="#fff"/></g>`;
  const head = `<g class="a" style="offset-path:path('${d}');animation-name:h"><path class="t" d="M10 0h7m0 0l4-2.600m-4 2.600l4 2.600" fill="none" stroke="${c.cheek}" stroke-width="1.600" stroke-linecap="round"/><rect x="-11" y="-11" width="25" height="22" rx="10.500" fill="${c.snake}"/>${eye(-5.4)}${eye(5.4)}<ellipse cx="-1.600" cy="-7.600" rx="2.300" ry="1.400" fill="${c.cheek}" opacity=".55"/><ellipse cx="-1.600" cy="7.600" rx="2.300" ry="1.400" fill="${c.cheek}" opacity=".55"/></g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Contributions over the last ${WEEKS} weeks">
<style>text{font:600 12px "Segoe UI",system-ui,sans-serif;fill:${c.text}}.a{animation:${seconds}s linear infinite}.t{transform-origin:10px 0;animation:t 2.2s ease-in-out infinite}.k{animation:k 3.4s linear infinite}${css}@media(prefers-reduced-motion:reduce){.a,.t,.k{animation:none}.s{display:none}}</style>
<defs><path id="r" d="${d}"/><clipPath id="p"><rect width="${W}" height="${H}" rx="14"/></clipPath></defs>
<g clip-path="url(#p)"><rect width="${W}" height="${H}" fill="${c.panel}"/>${months}<path d="${dots}" stroke="${c.dot}" stroke-width="5" stroke-linecap="round"/>${meals}<g class="s"><g fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</g>${head}</g></g><rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="13.5" fill="none" stroke="${c.rule}"/></svg>\n`;
}

const days = (await loadDays()).sort((a, b) => a.date.localeCompare(b.date));
if (days.length < 350 || days.some(d => !(d.level >= 0 && d.level <= 4))) throw new Error(`Contribution calendar looks incomplete (${days.length} days)`);
for (const [name, colors] of Object.entries(THEMES)) await writeFile(fileURLToPath(new URL(`../assets/contributions-${name}.svg`, import.meta.url)), render(days, colors));
console.log(`Snake updated through ${days.at(-1).date}`);
