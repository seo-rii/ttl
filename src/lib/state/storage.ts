import type { LectureIdentity } from '../core/types.ts';
import { noOwnExams, parseExams, serializeExams, type OwnExams } from '../core/exams.ts';
import { HUES } from '../core/palette.ts';
import { isPlain, parseTables, type TableIndex } from '../core/tables.ts';

/** Which saved list. The suffixes are the storage keys used since the first release. */
const SUFFIX = { selected: 'data', favorites: 'fav' } as const;

export type SavedList = keyof typeof SUFFIX;

/** What the browser refused to save (private mode, quota). It lasts until the page is closed. */
const unsaved = new Map<string, string | null>();

function read(key: string): string | null {
	const kept = unsaved.get(key);
	return kept === undefined ? localStorage.getItem(key) : kept;
}

/** Saves a text, or removes it if it is null. */
function write(key: string, value: string | null) {
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, value);
		unsaved.delete(key);
	} catch (error) {
		unsaved.set(key, value);
		console.warn(`Could not save ${key}`, error);
	}
}

/** The courses and colours of each timetable have keys of their own. The first one's are as old as the site. */
const keyOf = (semester: string, suffix: string, table: string) => semester + suffix + (table && ':' + table);

/**
 * Reads a saved list for a semester. The favourites are the same for all its timetables. Storage that is unavailable
 * or corrupt reads as empty.
 */
export function readSaved(semester: string, list: SavedList, table = ''): LectureIdentity[] {
	try {
		const parsed: unknown = JSON.parse(read(keyOf(semester, SUFFIX[list], table)) || '[]');
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}

/** Saves a list for a semester. */
export function writeSaved(semester: string, list: SavedList, lectures: LectureIdentity[], table = '') {
	write(keyOf(semester, SUFFIX[list], table), JSON.stringify(lectures));
}

/**
 * Course colours of a timetable, by `courseKey()`. They are saved apart from the lists, whose format
 * is as old as the site, so that removing a course never recolours the others after a reload.
 */
export function readHues(semester: string, table = ''): Map<string, number> {
	try {
		const parsed: unknown = JSON.parse(read(keyOf(semester, 'hue', table)) || '{}');
		return new Map(Object.entries(parsed ?? {}).filter(([, hue]) => HUES.includes(hue)));
	} catch {
		return new Map();
	}
}

export function writeHues(semester: string, hues: ReadonlyMap<string, number>, table = '') {
	write(keyOf(semester, 'hue', table), JSON.stringify(Object.fromEntries(hues)));
}

/** Which timetables a semester has. */
export function readTables(semester: string): TableIndex {
	let index: unknown;
	try {
		index = JSON.parse(read(semester + 'tables') || 'null');
	} catch {
		// As if there were none.
	}
	const keys = new Set(unsaved.keys());
	try {
		for (const key of Object.keys(localStorage)) keys.add(key);
	} catch {
		// Nothing is saved.
	}
	const prefix = keyOf(semester, SUFFIX.selected, '');
	const saved = [...keys]
		.filter((key) => key === prefix || key.startsWith(prefix + ':'))
		.map((key) => key.slice(prefix.length + 1))
		.filter((id) => readSaved(semester, 'selected', id).length);
	return parseTables(index, saved.sort((a, b) => Number(a) - Number(b)));
}

export function writeTables(semester: string, index: TableIndex) {
	write(semester + 'tables', isPlain(index) ? null : JSON.stringify(index));
}

/** Forgets the courses and colours of a timetable. */
export function removeTable(semester: string, table: string) {
	write(keyOf(semester, SUFFIX.selected, table), null);
	write(keyOf(semester, 'hue', table), null);
}

/** The courses of the timetable that was chosen last, for the graduation planner. */
export function readCurrent(semester: string): LectureIdentity[] {
	return readSaved(semester, 'selected', readTables(semester).current);
}

/** Exam times of a semester that the user entered. */
export function readExams(semester: string): OwnExams {
	try {
		return parseExams(JSON.parse(read(semester + 'exam') || '{}'));
	} catch {
		return noOwnExams();
	}
}

export function writeExams(semester: string, own: OwnExams) {
	write(semester + 'exam', JSON.stringify(serializeExams(own)));
}

/** Whether the last image was to have a QR code, as the next one then will. */
export function readImageQr() {
	try {
		return read('image-qr') !== 'false';
	} catch {
		return true;
	}
}

export function writeImageQr(on: boolean) {
	write('image-qr', String(on));
}
