/** @typedef {{date: number, sh: number, sm: number, eh: number, em: number}} TimeSlot */
/** @typedef {{time: TimeSlot[]}} Timed */

/** The timetable starts at 09:00. */
export const DAY_START = 9 * 60;

/** Localised string keys for each weekday index used by the catalog (0 = Monday). */
export const DAY_KEYS = /** @type {const} */ (['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);

/** Weekday indices rendered in the timetable grid. */
export const WEEKDAYS = [0, 1, 2, 3, 4];

/**
 * @param {number} hour
 * @param {number} minute
 */
export function toMinutes(hour, minute) {
    return hour * 60 + minute;
}

/** @param {number} minutes */
export function formatClock(minutes) {
    return `${Math.floor(minutes / 60)}:${(minutes % 60).toString().padStart(2, '0')}`;
}

/** @param {TimeSlot} slot */
export function formatRange(slot) {
    return `${formatClock(toMinutes(slot.sh, slot.sm))} - ${formatClock(toMinutes(slot.eh, slot.em))}`;
}

/**
 * @param {TimeSlot} a
 * @param {TimeSlot} b
 */
export function overlaps(a, b) {
    const as = toMinutes(a.sh, a.sm), ae = toMinutes(a.eh, a.em);
    const bs = toMinutes(b.sh, b.sm), be = toMinutes(b.eh, b.em);
    return a.date === b.date && ((as <= bs && bs < ae) || (as < be && be <= ae) || (bs <= as && ae <= be));
}

/**
 * For every time slot of every lecture (flattened in order), returns
 * `[column, columns]`: how many earlier slots it collides with and how many
 * slots share its time in total, so colliding blocks can sit side by side.
 * @param {Timed[]} lectures
 * @returns {[number, number][]}
 */
export function overlapLevels(lectures) {
    const slots = lectures.flatMap(lecture => lecture.time);
    return slots.map((slot, i) => [
        slots.slice(0, i).filter(other => overlaps(other, slot)).length,
        slots.filter(other => overlaps(other, slot)).length,
    ]);
}

/** @param {Timed[]} lectures */
export function hasOverlap(lectures) {
    return overlapLevels(lectures).some(([, columns]) => columns > 1);
}

/**
 * The last hour row the timetable needs to show, never earlier than `minimum`.
 * @param {Timed[]} lectures
 * @param {number} [minimum]
 */
export function tableEndHour(lectures, minimum = 18) {
    return Math.max(minimum, ...lectures.flatMap(lecture => lecture.time).map(slot => slot.em ? slot.eh + 1 : slot.eh));
}

/**
 * Splits the day into the distinct segments that lecture start/end times create.
 * @param {Timed[]} lectures
 * @param {number} [start]
 * @returns {[number, number][]}
 */
export function timeSegments(lectures, start = DAY_START) {
    const boundaries = new Set();
    for (const slot of lectures.flatMap(lecture => lecture.time)) {
        boundaries.add(toMinutes(slot.sh, slot.sm));
        boundaries.add(toMinutes(slot.eh, slot.em));
    }
    const sorted = [...boundaries].filter(minute => minute >= start).sort((a, b) => a - b);
    return sorted.slice(1).map((end, i) => [sorted[i], end]);
}

/**
 * @param {number} date
 * @param {number} start
 */
export function slotKey(date, start) {
    return `${date}-${start}`;
}

/**
 * @param {string | null | undefined} key
 * @returns {{date: number, start: number} | null}
 */
export function parseSlotKey(key) {
    const match = /^(\d+)-(\d+)$/.exec(key || '');
    return match ? {date: +match[1], start: +match[2]} : null;
}

/**
 * Whether the lecture is in session at the start of the given segment.
 * @param {Timed} lecture
 * @param {string | null | undefined} key
 */
export function inSlot(lecture, key) {
    const slot = parseSlotKey(key);
    if (!slot) return true;
    return lecture.time.some(t => t.date === slot.date
        && toMinutes(t.sh, t.sm) <= slot.start
        && toMinutes(t.eh, t.em) > slot.start);
}
