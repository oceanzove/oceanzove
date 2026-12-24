import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCalendar, render } from './calendar.mjs';

function dates(length, offset = 0) {
  // Start on Sunday, then shift across all weekdays. Include leap day 2024.
  return Array.from({ length }, (_, i) => ({
    d: new Date(Date.UTC(2023, 11, 24 + offset + i)).toISOString().slice(0, 10),
    n: [0, 1, 5, 12, 1234][i % 5],
    level: i % 5,
  }));
}

function page(days) {
  const total = days.reduce((sum, day) => sum + day.n, 0);
  const cells = days.map(({ d, level }, i) =>
    `<td id="day-${i}" data-date="${d}" data-level="${level}"></td>`);
  const tips = days.map(({ d, n }, i) =>
    `<tool-tip for="day-${i}">${n ? n.toLocaleString('en-US') : 'No'} contribution${n === 1 ? '' : 's'} on ${d}</tool-tip>`);
  return `<h2>${total.toLocaleString('en-US')} contributions in the last year</h2>` +
    cells.reverse().join('') + tips.join('');
}

function checkReferences(svg) {
  const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  const targets = new Set(ids);
  assert.equal(targets.size, ids.length, 'duplicate SVG ID');
  for (const [, ref] of svg.matchAll(/(?:\bhref="#|url\(#)([^")]+)/g)) {
    assert.ok(targets.has(ref), `missing SVG target #${ref}`);
  }
  for (const [, refs] of svg.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g)) {
    for (const id of refs.split(/\s+/)) assert.ok(targets.has(id), `missing label #${id}`);
  }
}

for (let offset = 0; offset < 7; offset++) {
  const length = 365 + offset;
  test(`${length} days from GitHub survive both SVG layouts exactly once`, () => {
    const expected = dates(length, offset);
    const parsed = parseCalendar(page(expected));
    assert.deepEqual(parsed, expected);
    for (const mobile of [false, true]) {
      const svg = render(parsed, mobile);
      assert.match(svg, /<svg\b[\s\S]*<\/svg>\s*$/);
      assert.doesNotMatch(svg, /undefined|NaN|Infinity|<script/i);
      assert.equal(svg.match(/data-date=/g)?.length, length);
      // Following any weekday from January through December must never wrap.
      const sundays = [...svg.matchAll(/data-date="([^"]+)"[^>]*translate\(([\d.]+) ([\d.]+)\)/g)]
        .filter(([, date]) => new Date(date).getUTCDay() === 0);
      assert.ok(sundays.length >= 52);
      assert.equal(new Set(sundays.map(([, , , y]) => y)).size, 1);
      assert.ok(sundays.every(([, , x], i) => i === 0 || Number(x) > Number(sundays[i - 1][2])));
      const found = [...svg.matchAll(/data-date="([^"]+)"\s+data-count="(\d+)"\s+data-level="(\d+)"/g)]
        .map(([, d, n, level]) => ({ d, n: Number(n), level: Number(level) }))
        .sort((a, b) => a.d.localeCompare(b.d));
      assert.deepEqual(found, expected);
      checkReferences(svg);
    }
  });
}

test('rejects short, oversized, duplicate and non-contiguous calendars', () => {
  for (const length of [364, 372]) assert.throws(() => parseCalendar(page(dates(length))));
  const days = dates(367);
  days.splice(12, 1);
  assert.throws(() => parseCalendar(page(days)));
  days.splice(12, 0, days[11]);
  assert.throws(() => parseCalendar(page(days)));
});

test('rejects malformed levels, missing or duplicate tooltips and inconsistent totals', () => {
  const html = page(dates(365));
  assert.throws(() => parseCalendar(html.replace('data-level="0"', 'data-level=""')));
  for (const level of ['0', '1.5', '5']) {
    assert.throws(() => parseCalendar(html.replace('data-level="1"', `data-level="${level}"`)));
  }
  assert.throws(() => parseCalendar(html.replace('for="day-0"', 'for="unknown"')));
  assert.throws(() => parseCalendar(html.replace('for="day-0"', 'for="day-1"')));
  assert.throws(() => parseCalendar(html.replace('id="day-0"', 'id="day-5"')));
  assert.throws(() => parseCalendar(html.replace(/<h2>[\d,]+/, '<h2>42')));
});

test('one column per week, with separate tiles for idle days and peaks', () => {
  const figure = render(dates(369));
  assert.match(figure, /data-date="2023-12-24".*href="#day0"/);
  assert.match(figure, /data-date="2023-12-28".*href="#peak"/);
  const sunday = date => figure.match(new RegExp(`data-date="${date}".*?translate\\(([\\d.]+) ([\\d.]+)\\)`)).slice(1).map(Number);
  const [x, y] = sunday('2023-12-24');
  const [nextX, nextY] = sunday('2023-12-31');
  assert.equal(nextY, y);
  assert.ok(nextX > x);
});
