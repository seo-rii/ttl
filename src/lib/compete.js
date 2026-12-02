/** @typedef {{cap?: number, reg?: number}} Enrollment */

/** Colour stops for registration / capacity ratios. */
const STOPS = /** @type {const} */ ([[0, '#8ae7f3'], [0.6, '#adee5d'], [1, '#f9f871'], [2, '#f97171']]);

/** @param {Enrollment} lecture */
export function competitionRatio(lecture) {
    return lecture.cap ? (lecture.reg || 0) / lecture.cap : 0;
}

/** @param {Enrollment} lecture */
export function formatCompetition(lecture) {
    if (!lecture.cap || !lecture.reg) return ' - ';
    const ratio = competitionRatio(lecture);
    return ratio < 0.1 ? '<0.1' : ratio.toFixed(1);
}

/**
 * CSS colour for a competition ratio, blended into `base` by `weight` percent.
 * @param {number} ratio
 * @param {{base: string, weight: number}} options
 */
export function competitionColor(ratio, {base, weight}) {
    if (!ratio) return base;
    if (ratio < 0.1) return `color-mix(in srgb, ${STOPS[0][1]}, ${base} ${ratio * 10}%)`;
    for (let i = 1; i < STOPS.length; i++) {
        const [from, fromColor] = STOPS[i - 1], [to, toColor] = STOPS[i];
        if (ratio < to) {
            const progress = (ratio - from) / (to - from) * 100;
            return `color-mix(in srgb, color-mix(in srgb, ${fromColor}, ${toColor} ${progress}%), ${base} ${weight}%)`;
        }
    }
    return `color-mix(in srgb, ${STOPS[STOPS.length - 1][1]}, ${base} ${weight}%)`;
}
