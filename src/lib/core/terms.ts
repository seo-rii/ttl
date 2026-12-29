/**
 * Automatic semester selection.
 *
 * A term key is `YYYY_T` with T = 1 spring, 2 summer, 3 fall, 4 winter. The crawler offers
 * the terms since `FIRST_TERM` that are over, the term in session and the next few terms, as far as
 * KAIST has published their catalogs, and picks a default from the calendar below, so nothing has to
 * be edited by hand each semester.
 */

export interface CalendarDate {
	year: number;
	month: number;
	day: number;
}

export interface TermManifest {
	selectable: string[];
	default: string;
}

/**
 * The first term that stays selectable once it is over. Timetables have been shared by link since then,
 * and neither a link nor a saved timetable opens without its term.
 */
export const FIRST_TERM = '2026_3';

/** How many terms after the one in session are probed for a published catalog. */
export const LOOKAHEAD = 3;

/**
 * From when each term is the default: the year, counted from the term's own, the month and the day.
 * Summer and fall start shortly before their course registration opens. Spring starts once the fall
 * term is over, on Dec 20 at the latest, as its registration opens between Jan 2 and 13.
 * Winter is never the default. From the academic calendars of 2020 to 2027 (종강, 수강신청):
 * https://www.kaist.ac.kr/kr/html/edu/03110101.html
 */
export const DEFAULT_FROM: Record<number, [years: number, month: number, day: number] | null> = {
	1: [-1, 12, 21],
	2: [0, 5, 15],
	3: [0, 8, 1],
	4: null,
};

export function termKey(year: number, term: number) {
	return `${year}_${term}`;
}

export function parseTermKey(key: string) {
	const match = /^(\d{4})_([1-4])$/.exec(key);
	if (!match) throw new Error(`Invalid term key: ${key}`);
	return {year: +match[1], term: +match[2]};
}

/** The calendar date in Korea, regardless of the build machine's time zone. */
export function koreaDate(date = new Date()): CalendarDate {
	const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
		timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric',
	}).formatToParts(date).map(part => [part.type, part.value]));
	return {year: +parts.year, month: +parts.month, day: +parts.day};
}

/** The day in Korea as `2026-12-30`, such as the one on which a catalog was collected. */
export function koreaDay(date = new Date()) {
	const {year, month, day} = koreaDate(date);
	return [year, month, day].map(part => String(part).padStart(2, '0')).join('-');
}

/**
 * The term in session on a date: winter in Jan–Feb (belonging to the previous year),
 * spring in Mar–Jun, summer in Jul–Aug and fall in Sep–Dec.
 */
export function currentTerm({year, month}: CalendarDate) {
	if (month <= 2) return termKey(year - 1, 4);
	if (month <= 6) return termKey(year, 1);
	if (month <= 8) return termKey(year, 2);
	return termKey(year, 3);
}

export function nextTerm(key: string) {
	const {year, term} = parseTermKey(key);
	return term === 4 ? termKey(year + 1, 1) : termKey(year, term + 1);
}

/** The term in session followed by the next `lookahead` terms. */
export function candidateTerms(date: CalendarDate, lookahead = LOOKAHEAD) {
	const keys = [currentTerm(date)];
	while (keys.length <= lookahead) keys.push(nextTerm(keys[keys.length - 1]));
	return keys;
}

/** The terms since `FIRST_TERM` that are over. */
export function pastTerms(date: CalendarDate) {
	const current = currentTerm(date), keys = [];
	for (let key = FIRST_TERM; key < current; key = nextTerm(key)) keys.push(key);
	return keys;
}

function onOrAfter(a: CalendarDate, b: CalendarDate) {
	return a.year !== b.year ? a.year > b.year : a.month !== b.month ? a.month > b.month : a.day >= b.day;
}

/** The latest selectable term whose default date has passed, or the first selectable term. */
export function defaultTerm(selectable: string[], date: CalendarDate) {
	const due = selectable.filter(key => {
		const {year, term} = parseTermKey(key);
		const from = DEFAULT_FROM[term];
		return from !== null && onOrAfter(date, {year: year + from[0], month: from[1], day: from[2]});
	});
	return due.at(-1) ?? selectable[0];
}

/**
 * Probes the past and the candidate terms and builds the manifest the app reads. A past term is only
 * the default if it is pinned, and is left out if it cannot be fetched.
 * `overrides` (from the TTL_TERMS / TTL_DEFAULT_TERM environment variables) pin the list
 * or the default by hand when the automatic choice is wrong.
 */
export async function resolveTerms({date, isPublished, overrides = {}}: {
	date: CalendarDate;
	isPublished: (key: string) => Promise<boolean>;
	overrides?: {terms?: string; default?: string};
}): Promise<TermManifest> {
	const pinned = (overrides.terms || '').split(',').map(key => key.trim()).filter(Boolean);
	pinned.forEach(parseTermKey);
	const candidates = pinned.length ? pinned : candidateTerms(date);
	const past = pinned.length ? [] : pastTerms(date);

	const [published, kept] = await Promise.all([
		Promise.all(candidates.map(isPublished)),
		Promise.all(past.map(key => isPublished(key).catch(error => {
			console.warn(`${key}: left out, as it cannot be fetched: ${error.message}`);
			return false;
		}))),
	]);
	const current = candidates.filter((_, i) => published[i]);
	if (!current.length) throw new Error(`No published catalog among ${candidates.join(', ')}`);
	const selectable = [...past.filter((_, i) => kept[i]), ...current];

	const pinnedDefault = overrides.default?.trim();
	if (pinnedDefault && !selectable.includes(pinnedDefault)) {
		throw new Error(`TTL_DEFAULT_TERM ${pinnedDefault} is not among the published terms ${selectable.join(', ')}`);
	}
	return {selectable, default: pinnedDefault || defaultTerm(current, date)};
}
