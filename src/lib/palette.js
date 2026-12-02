const COURSE_COLORS = [
    '#F44336', '#E91E63', '#9C27B0', '#673AB7', '#3F51B5', '#2196F3',
    '#03A9F4', '#00BCD4', '#009688', '#4CAF50', '#8BC34A', '#CDDC39',
    '#FFEB3B', '#FFC107', '#FF9800', '#FF5722', '#795548', '#9E9E9E',
    '#607D8B',
    '#D32F2F', '#C62828', '#B71C1C', '#FF7043', '#F4511E', '#E64A19',
    '#FFEE58', '#FFEB3B', '#FDD835', '#66BB6A', '#4CAF50', '#388E3C',
    '#42A5F5', '#2196F3', '#1E88E5', '#AB47BC', '#8E24AA', '#7B1FA2',
    '#EC407A', '#D81B60', '#C2185B',
];

/** @param {string} value */
function hashString(value) {
    let hash = 0;
    for (let i = 0; i < value.length; i++) {
        hash = (hash << 5) - hash + value.charCodeAt(i);
        hash |= 0;
    }
    return Math.abs(hash);
}

/**
 * A stable colour per course section. Custom entries are coloured by title.
 * @param {{code?: string, group?: string, title?: string, custom?: boolean}} lecture
 */
export function courseColor(lecture) {
    const key = lecture.custom || !lecture.code ? `custom:${lecture.title ?? ''}` : `${lecture.code}${lecture.group ?? ''}`;
    return COURSE_COLORS[hashString(key) % COURSE_COLORS.length];
}
