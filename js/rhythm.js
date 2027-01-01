// Finds a clear rhythm in a goal's title, in English or French: "twice a month", "tous les jours".
// Only clear words count; anything else gives null and the person chooses.
const N = { once: 1, twice: 2, thrice: 3, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7 };
const PER = { day: 'day', jour: 'day', week: 'week', semaine: 'week', month: 'month', mois: 'month' };
const UNIT = '(day|week|month|jour|semaine|mois)';
const DAYS = 'mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|weekends?|week-ends?|lundis?|mardis?|mercredis?|jeudis?|vendredis?|samedis?|dimanches?';
const NUM = `(\\d{1,2}|${Object.keys(N).join('|')})`;

export function rhythmOf(title) {
  const t = String(title || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ');
  const find = (re) => new RegExp(`(?<![\\w-])(?:${re})(?![\\w-])`).exec(t);
  const make = (times, per) => (times >= 1 && times <= 31 ? { times: Number(times), per } : null);
  const num = (x) => N[x] ?? Number(x);
  // 3 times a week, twice a month, 2x per week, deux fois par mois
  let m = find(`(?:${NUM} ?(?:times|x|fois)|(once|twice|thrice)) ?(?:an?|per|each|every|/|par|chaque|la|le) ?${UNIT}`);
  if (m) return make(num(m[1] ?? m[2]), PER[m[3]]);
  // every two weeks is twice a month; other skipping rhythms are not clear enough
  if (find('every (?:two|2|other) weeks?|toutes les (?:deux|2) semaines|une semaine sur deux')) return make(2, 'month');
  if (find(`every (?:single )?${UNIT}|each ${UNIT}|chaque ${UNIT}`)) { m = find(`(?:every (?:single )?|each |chaque )${UNIT}`); return make(1, PER[m[1]]); }
  if (find('everyday|daily|every (?:morning|evening|night)|each (?:morning|evening|night)|tous les (?:jours|matins|soirs)|chaque (?:matin|soir|nuit)|quotidien(?:ne)?(?:ment)?')) return make(1, 'day');
  if (find(`weekly|toutes les semaines|hebdomadaires?|(?:every|each|chaque) (?:${DAYS})|tous les (?:${DAYS})`)) return make(1, 'week');
  if (find('monthly|tous les mois|mensuel(?:le)?s?')) return make(1, 'month');
  // read 20 pages a day, 30 minutes par jour
  if (find(`${NUM} [\\p{L}%]+(?: [\\p{L}]+)? (?:a|per|par) (?:day|jour)`.replaceAll('\\p{L}', 'a-z'))) return make(1, 'day');
  return null;
}
