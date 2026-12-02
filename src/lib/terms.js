/**
 * Automatic semester selection.
 *
 * A term key is `YYYY_T` with T = 1 spring, 2 summer, 3 fall, 4 winter. The crawler offers
 * the term in session plus the next few terms whose catalog KAIST has published, and picks a
 * default from the calendar below, so nothing has to be edited by hand each semester.
 */

/** @typedef {{year: number, month: number, day: number}} CalendarDate */
/** @typedef {{selectable: string[], default: string}} TermManifest */

/** How many terms after the one in session are probed for a published catalog. */
export const LOOKAHEAD = 3;

/**
 * Month and day from which each term becomes the default, roughly when its course
 * registration opens. Winter is never the default.
 * @type {Record<number, [month: number, day: number] | null>}
 */
export const DEFAULT_FROM = {1: [1, 15], 2: [5, 15], 3: [8, 1], 4: null};

/**
 * @param {number} year
 * @param {number} term
 */
export function termKey(year, term) {
    return `${year}_${term}`;
}

/** @param {string} key */
export function parseTermKey(key) {
    const match = /^(\d{4})_([1-4])$/.exec(key);
    if (!match) throw new Error(`Invalid term key: ${key}`);
    return {year: +match[1], term: +match[2]};
}

/**
 * The calendar date in Korea, regardless of the build machine's time zone.
 * @param {Date} [date]
 * @returns {CalendarDate}
 */
export function koreaDate(date = new Date()) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric',
    }).formatToParts(date).map(part => [part.type, part.value]));
    return {year: +parts.year, month: +parts.month, day: +parts.day};
}

/**
 * The term in session on a date: winter in Jan–Feb (belonging to the previous year),
 * spring in Mar–Jun, summer in Jul–Aug and fall in Sep–Dec.
 * @param {CalendarDate} date
 */
export function currentTerm({year, month}) {
    if (month <= 2) return termKey(year - 1, 4);
    if (month <= 6) return termKey(year, 1);
    if (month <= 8) return termKey(year, 2);
    return termKey(year, 3);
}

/** @param {string} key */
export function nextTerm(key) {
    const {year, term} = parseTermKey(key);
    return term === 4 ? termKey(year + 1, 1) : termKey(year, term + 1);
}

/**
 * The term in session followed by the next `lookahead` terms.
 * @param {CalendarDate} date
 * @param {number} [lookahead]
 */
export function candidateTerms(date, lookahead = LOOKAHEAD) {
    const keys = [currentTerm(date)];
    while (keys.length <= lookahead) keys.push(nextTerm(keys[keys.length - 1]));
    return keys;
}

/** @param {CalendarDate} a @param {CalendarDate} b */
function onOrAfter(a, b) {
    return a.year !== b.year ? a.year > b.year : a.month !== b.month ? a.month > b.month : a.day >= b.day;
}

/**
 * The latest selectable term whose default date has passed, or the first selectable term.
 * @param {string[]} selectable
 * @param {CalendarDate} date
 */
export function defaultTerm(selectable, date) {
    const due = selectable.filter(key => {
        const {year, term} = parseTermKey(key);
        const from = DEFAULT_FROM[term];
        return from !== null && onOrAfter(date, {year, month: from[0], day: from[1]});
    });
    return due.at(-1) ?? selectable[0];
}

/**
 * Probes the candidate terms and builds the manifest the app reads.
 * `overrides` (from the TTL_TERMS / TTL_DEFAULT_TERM environment variables) pin the list
 * or the default by hand when the automatic choice is wrong.
 * @param {{date: CalendarDate, isPublished: (key: string) => Promise<boolean>, overrides?: {terms?: string, default?: string}}} options
 * @returns {Promise<TermManifest>}
 */
export async function resolveTerms({date, isPublished, overrides = {}}) {
    const pinned = (overrides.terms || '').split(',').map(key => key.trim()).filter(Boolean);
    pinned.forEach(parseTermKey);
    const candidates = pinned.length ? pinned : candidateTerms(date);

    const published = await Promise.all(candidates.map(isPublished));
    const selectable = candidates.filter((_, i) => published[i]);
    if (!selectable.length) throw new Error(`No published catalog among ${candidates.join(', ')}`);

    const pinnedDefault = overrides.default?.trim();
    if (pinnedDefault && !selectable.includes(pinnedDefault)) {
        throw new Error(`TTL_DEFAULT_TERM ${pinnedDefault} is not among the published terms ${selectable.join(', ')}`);
    }
    return {selectable, default: pinnedDefault || defaultTerm(selectable, date)};
}
