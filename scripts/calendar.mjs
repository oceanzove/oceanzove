const dayMs = 86_400_000;
const sum = days => days.reduce((total, day) => total + day.n, 0);

// Use the public calendar only. Match tooltips by ID rather than relying on row order.
export function parseCalendar(html) {
  const attr = (tag, key) => tag.match(new RegExp('\\b' + key + '="([^"]*)"'))?.[1];
  const counts = new Map();
  for (const [, attrs, text] of html.matchAll(/<tool-tip\b([^>]*)>([^<]+)<\/tool-tip>/g)) {
    const match = text.trim().match(/^(No|[\d,]+) contributions? on /i);
    if (!match) continue;
    const id = attr(attrs, 'for');
    if (!id || counts.has(id)) throw Error('Missing or duplicate day ID');
    counts.set(id, match[1].toLowerCase() === 'no' ? 0 : Number(match[1].replaceAll(',', '')));
  }

  const days = [];
  for (const [tag] of html.matchAll(/<td\b[^>]*data-date="[^"]+"[^>]*>/g)) {
    const d = attr(tag, 'data-date');
    const levelValue = attr(tag, 'data-level');
    if (!/^[0-4]$/.test(levelValue)) throw Error('Invalid contribution level');
    const level = Number(levelValue);
    const id = attr(tag, 'id');
    const n = counts.get(id);
    counts.delete(id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || new Date(d).toISOString().slice(0, 10) !== d ||
        !Number.isSafeInteger(n) || n < 0 || (n === 0) !== (level === 0)) {
      throw Error('Unrecognized public contribution day');
    }
    days.push({ d, n, level });
  }
  days.sort((a, b) => a.d.localeCompare(b.d));
  if (counts.size !== 0 || days.length < 365 || days.length > 371 ||
      days.some(({ d }, i) => i > 0 && Date.parse(d) - Date.parse(days[i - 1].d) !== dayMs)) {
    throw Error('Incomplete or non-contiguous calendar');
  }
  const total = html.match(/<h2\b[^>]*>\s*([\d,]+)\s+contributions?\s+in the last year/i)?.[1];
  if (!total || Number(total.replaceAll(',', '')) !== sum(days)) {
    throw Error('Daily sum does not match the public GitHub total');
  }
  return days;
}

// One reusable solid per contribution level. Faces are drawn back to front.
const colors = [
  // Top gradient, front, base, right side, rim
  ['#293340', '#232c36', '#202934', '#141b25', '#111720', '#464f60'],
  ['#195e39', '#10462c', '#0c3221', '#071d16', '#071d17', '#298756'],
  ['#138d43', '#107037', '#09562c', '#073520', '#053922', '#1dc868'],
  ['#38ba59', '#249943', '#18763c', '#10502e', '#0f502a', '#60e985'],
  ['#61e77f', '#38c85b', '#2d9d4b', '#176635', '#195d32', '#9af299'],
];
const heights = [4.4, 8.2, 12.4, 16.3, 19];
const pitch = 23.75, rowPitch = 21.5, inset = 7;
const num = n => +n.toFixed(2);
const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });

function gradient(id, start, end, x = 0, y = 1) {
  return `<linearGradient id="${id}" x2="${x}" y2="${y}"><stop stop-color="${start}"/><stop offset="1" stop-color="${end}"/></linearGradient>`;
}

function tile(id, level, height, scale = 1) {
  const [, , front, base, , rim] = colors[level];
  const w = 19.75 * scale, d = 15.1 * scale, r = 2.05 * scale;
  const slope = inset / rowPitch;
  const offset = d * slope, corner = r * slope;
  const edge = d - height;
  const face = (z, fill, stroke = '') =>
    `<rect transform="matrix(1 0 ${num(-slope)} 1 ${num(offset)} ${num(-z)})" width="${num(w)}" height="${num(d)}" rx="${r}" fill="${fill}" ${stroke}/>`;
  const sidePath = [
    'M', w + offset - r, -height, 'q', r, 0, r - corner, r,
    'L', w + corner, edge - r, 'Q', w, edge, w - r, edge,
    'V', d, 'Q', w, d, w + corner, d - r, 'L', w + offset - corner, r,
    'Q', w + offset, 0, w + offset - r, 0, 'Z',
  ].join(' ');
  return `<g id="${id}">
    ${face(-2, '#070b11')}${face(-1, '#080c11')}${face(0, base)}
    <path d="${sidePath}" fill="url(#side${level})"/>
    <path d="M${corner} ${edge-r} Q0 ${edge} ${r} ${edge} H${w-r} V${d} H${r} Q0 ${d} ${corner} ${d-r}Z" fill="url(#front${level})"/>
    <rect x="${num(w-r)}" y="${num(edge)}" width=".65" height="${height}" rx=".2" fill="${front}" opacity=".6"/>
    <rect x="${num(w-r)}" y="${num(edge)}" width="1.25" height="${num(height-.8)}" rx=".5" fill="${rim}" opacity=".1"/>
    ${face(height, `url(#top${level})`, `stroke="${rim}" stroke-opacity="${level ? .54 : .45}" stroke-width=".58"`)}
    <path d="M${offset*.98+.25} ${r-height} Q${offset+.35} ${.5-height} ${r+offset} ${.5-height} H${w+offset-r}" fill="none" stroke="${rim}" stroke-width=".75" stroke-linecap="round" opacity=".54"/>
  </g>`;
}

function definitions() {
  return colors.map(([top, bottom, front, base, side], i) =>
    gradient('top' + i, top, bottom, .5) + gradient('front' + i, front, base) +
    gradient('side' + i, side, base, 1, .6) + tile('day' + i, i, heights[i]) +
    tile('key' + i, i, 3.3 + i * 1.35, .87)
  ).join('\n') + tile('peak', 4, 21);
}

function label(x, y, value, size, color, anchor = 'start', weight = 400) {
  return `<text x="${num(x)}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="${anchor}">${value}</text>`;
}

function panel(cells, columns, mobile) {
  const x = 127;
  // Keep the tallest Sunday blocks clear of month labels.
  const y = cells.some(c => c.row === 0 && c.level >= 3) ? 122 : 115;
  const size = mobile ? 22 : 18.8;
  const lines = [];
  let right = x + columns * pitch + 4;
  // Walk month starts backwards so the newest label always fits, even in a partial week.
  for (const cell of [...cells].reverse()) {
    if (!cell.d.endsWith('-01') && cell !== cells[0]) continue;
    const left = Math.min(x + cell.col * pitch + 3, x + columns * pitch - size * 2);
    if (right - left < size * 2) continue;
    lines.push(label(left, 94, month.format(new Date(cell.d)), size, '#d7dee6'));
    right = left - size * .3;
  }
  for (const [row, name] of [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']]) {
    lines.push(label(x - row * inset - 14, y + row * rowPitch + 11, name, mobile ? 21 : 18.3, '#ced6df', 'end'));
  }

  // Draw the farthest row first so raised blocks hide only their neighbours' edges.
  for (const { d, n, level, col, row } of cells.sort((a, b) => a.row - b.row || a.col - b.col)) {
    const id = level === 4 && n > 20 ? 'peak' : 'day' + level;
    lines.push(`<g data-date="${d}" data-count="${n}" data-level="${level}" transform="translate(${x + col * pitch - row * inset} ${y + row * rowPitch})"><title>${d} · ${n} contribution${n === 1 ? '' : 's'}</title><use xlink:href="#${id}"/></g>`);
  }
  return lines.join('\n');
}

export function render(days, mobile = false) {
  const offset = new Date(days[0].d).getUTCDay();
  const weeks = Math.ceil((offset + days.length) / 7);
  const columns = mobile ? Math.ceil(weeks / 2) : weeks;
  const panels = mobile ? [[], []] : [[]];
  for (const [i, day] of days.entries()) {
    const col = Math.floor((offset + i) / 7);
    panels[Math.floor(col / columns)].push({ ...day, col: col % columns, row: (offset + i) % 7 });
  }

  const width = Math.ceil(173 + columns * pitch);
  const height = mobile ? 570 : 356;
  const total = sum(days);
  const heading = total.toLocaleString('en-US') + (total === 1 ? ' contribution' : ' contributions') + ' in the last year';
  const legend = colors.map((_, i) => `<use x="${i * 27}" xlink:href="#key${i}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title description">
<title id="title">${heading}</title>
<desc id="description">${days[0].d} – ${days.at(-1).d}. Weeks run from Sunday to Saturday. Taller green blocks mark busier days.${mobile ? ' The second half continues below.' : ''}</desc>
<defs>${definitions()}</defs>
<g font-family="Helvetica Neue, Arial, sans-serif">
<rect width="${width}" height="${height}" fill="#0d1117"/>
${label(21, 37, heading, mobile ? 31 : 26, '#e6edf3', 'start', 500)}
<rect x="19" y="58" width="${width-38}" height="${height-75}" rx="11" fill="#0d1117" stroke="#30363d" stroke-width="1.5"/>
${panels.map((cells, i) => `<g transform="translate(0 ${214*i})">\n${panel(cells, columns, mobile)}\n</g>`).join('\n')}
<g transform="translate(${width-244} ${height-63})">
${label(-12, 11, 'Less', mobile ? 21 : 18, '#adb6c1', 'end')}${legend}${label(145, 11, 'More', mobile ? 21 : 18, '#adb6c1')}
</g>
</g></svg>\n`;
}
