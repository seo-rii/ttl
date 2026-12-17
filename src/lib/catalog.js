import {sort} from 'fast-sort';
import {uniqueLectures} from './lectures.js';
import {competitionRatio} from './compete.js';
import {inSlot} from './time.js';

/** @typedef {import('./lectures.js').Lecture & {title?: string, prof?: string[], type?: string, time: import('./time.js').TimeSlot[], cap?: number, reg?: number}} CatalogLecture */

/** Course titles that are never offered for timetable planning. */
export const IGNORED_TITLES = ['개별연구', 'Thesis Study(Undergraduate)'];

/** Course type filters, by locale. */
export const COURSE_TYPES = {
    ko: ['기초필수', '기초선택', '전공필수', '전공선택', '교양필수', '인문사회선택', '공통필수', '자유선택'],
    en: ['Basic Required', 'Basic Elective', 'Major Required', 'Major Elective', 'Mandatory General Courses',
        'Humanities & Social Elective', 'General Required', 'Other Elective'],
};

/**
 * Sort modes cycled by the sort button: by code or competition, ascending or descending.
 * @type {readonly {by: 'code' | 'competition', descending: boolean}[]}
 */
export const SORT_MODES = [
    {by: 'code', descending: false},
    {by: 'code', descending: true},
    {by: 'competition', descending: false},
    {by: 'competition', descending: true},
];

/**
 * @template {{title: string}} T
 * @param {T[]} lectures
 */
export function visibleLectures(lectures) {
    return lectures.filter(lecture => !IGNORED_TITLES.some(title => lecture.title.includes(title)));
}

/**
 * Title, professor and department match when every character of the query
 * appears in them; course codes match on a plain substring.
 * @param {CatalogLecture} lecture
 * @param {string} query
 * @param {Record<string, string>} deptMap
 */
export function matchesSearch(lecture, query, deptMap) {
    const needle = (query || '').toLowerCase();
    if (!needle) return true;
    const names = [lecture.title, ...(lecture.prof || []), deptMap[String(lecture.dept)]];
    const codes = [lecture.code, lecture.old];
    return names.some(name => {
        const haystack = (name || '').toLowerCase();
        return needle.split('').every(char => haystack.includes(char));
    }) || codes.some(code => (code || '').toLowerCase().includes(needle));
}

/**
 * @template {CatalogLecture} T
 * @param {T[]} lectures
 * @param {{query?: string, dept?: string | number | null, type?: string | null, slot?: string | null, deptMap?: Record<string, string>, sortMode?: number}} filters
 */
export function filterLectures(lectures, {query = '', dept = null, type = null, slot = null, deptMap = {}, sortMode = 0}) {
    /** @type {T[]} */
    const matched = uniqueLectures(lectures).filter(lecture =>
        matchesSearch(lecture, query, deptMap)
        && (!dept || lecture.dept === +dept)
        && (!type || (lecture.type || '').startsWith(type))
        && inSlot(lecture, slot));
    const mode = SORT_MODES[sortMode % SORT_MODES.length];
    /** @param {T} lecture */
    const key = lecture => mode.by === 'code' ? lecture.code : competitionRatio(lecture);
    return mode.descending ? sort(matched).desc(key) : sort(matched).asc(key);
}

/**
 * Department ids ordered by their display name.
 * @param {Record<string, string>} deptMap
 */
export function sortedDepartments(deptMap) {
    return sort(Object.keys(deptMap)).asc(id => deptMap[id]);
}
