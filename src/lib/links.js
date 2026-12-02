import otlId from './otlMap.js';

/** Public origin used for share links and QR codes. */
export const SITE_URL = 'https://ttl.seorii.page';

/**
 * @param {{year: number, term: number, kcode?: string | null, dept?: number | string, group?: string}} params
 */
export function syllabusUrl({year, term, kcode, dept, group}) {
    const query = new URLSearchParams({
        year: String(year),
        term: String(term),
        subject_no: String(kcode ?? ''),
        dept_id: String(dept ?? ''),
        lecture_class: String(group ?? ''),
    });
    return `https://cais.kaist.ac.kr/syllabusInfo?${query}`;
}

/**
 * OTL dictionary link for a lecture. The OTL table is keyed by legacy
 * course codes, so the legacy code is tried before the current one.
 * @param {{code?: string, old?: string | null}} lecture
 * @returns {string | undefined}
 */
export function otlUrl(lecture) {
    const id = otlId(lecture.old ?? undefined) ?? otlId(lecture.code);
    return id === undefined ? undefined : `https://otl.sparcs.org/dictionary?startCourseId=${id}`;
}

/**
 * Encodes the catalog identity of the selected lectures for a share link.
 * Custom entries have no catalog identity and are left out.
 * @param {import('./lectures.js').Lecture[]} lectures
 */
export function encodeShare(lectures) {
    return btoa(JSON.stringify(lectures
        .filter(lecture => !lecture.custom && lecture.code)
        .map(({code, group, dept}) => ({code, group, dept}))));
}

/**
 * Decodes a share hash (with or without the leading `#`). Returns null for
 * anything that is not a valid share payload instead of throwing.
 * @param {string | null | undefined} hash
 * @returns {import('./lectures.js').Lecture[] | null}
 */
export function decodeShare(hash) {
    const payload = (hash || '').replace(/^#/, '');
    if (!payload) return null;
    try {
        const decoded = JSON.parse(atob(payload));
        return Array.isArray(decoded) ? decoded.filter(item => item && typeof item === 'object') : null;
    } catch {
        return null;
    }
}

/** @param {import('./lectures.js').Lecture[]} lectures */
export function shareUrl(lectures) {
    return `${SITE_URL}#${encodeShare(lectures)}`;
}
