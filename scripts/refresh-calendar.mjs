import { writeFile } from 'node:fs/promises';
import { parseCalendar, render } from './calendar.mjs';

const source = 'https://github.com/users/oceanzove/contributions';
const dayMs = 86_400_000;

async function loadCalendar() {
  const res = await fetch(source, {
    headers: { 'Accept-Language': 'en-US', 'User-Agent': 'oceanzove-profile-art' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw Error('GitHub returned ' + res.status);
  const days = parseCalendar(await res.text());
  const age = Date.now() - Date.parse(days.at(-1).d);
  if (age < -dayMs || age > 2 * dayMs) throw Error('Unexpected public calendar date');
  return days;
}

// Use every date the public year view returned, including its partial weeks.
const days = await loadCalendar();
const desktop = render(days);
const mobile = render(days, true);
await writeFile(new URL('../assets/contributions.svg', import.meta.url), desktop);
await writeFile(new URL('../assets/contributions-mobile.svg', import.meta.url), mobile);
console.log(days[0].d, days.at(-1).d, days.length, 'days,', days.reduce((sum, day) => sum + day.n, 0), 'contributions');
