import type { LectureIdentity } from '../core/types.ts';
import { noOwnExams, parseExams, serializeExams, type OwnExams } from '../core/exams.ts';
import { HUES } from '../core/palette.ts';
import { isPlain, parseTables, type TableIndex } from '../core/tables.ts';
import { savedAs } from '../../schools/index.ts';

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

/** What the browser keeps of one university: for each of its semesters the timetables, the favourites and the exam times. */
export class Saved {
	#school: string;

	constructor(school: string) {
		this.#school = savedAs(school);
	}

	/** The courses and colours of each timetable have keys of their own. The first one's are as old as the site. */
	#key(semester: string, suffix: string, table = '') {
		return this.#school + semester + suffix + (table && ':' + table);
	}

	/** Whether this is what something of the semester is saved under. */
	isOf(key: string, semester: string) {
		return key.startsWith(this.#key(semester, ''));
	}

	/**
	 * Reads a saved list for a semester. The favourites are the same for all its timetables. Storage that is unavailable
	 * or corrupt reads as empty.
	 */
	read(semester: string, list: SavedList, table = ''): LectureIdentity[] {
		try {
			const parsed: unknown = JSON.parse(read(this.#key(semester, SUFFIX[list], table)) || '[]');
			return Array.isArray(parsed) ? parsed : [];
		} catch {
			return [];
		}
	}

	/** Saves a list for a semester. */
	write(semester: string, list: SavedList, lectures: LectureIdentity[], table = '') {
		// The catalog supplies the latest syllabus on restore. Avoid copying its
		// full text into every timetable and the favorites list.
		write(this.#key(semester, SUFFIX[list], table), JSON.stringify(lectures, (k, v) => k === 'plan' ? undefined : v));
	}

	/**
	 * Course colours of a timetable, by `courseKey()`. They are saved apart from the lists, whose format
	 * is as old as the site, so that removing a course never recolours the others after a reload.
	 */
	readHues(semester: string, table = ''): Map<string, number> {
		try {
			const parsed: unknown = JSON.parse(read(this.#key(semester, 'hue', table)) || '{}');
			return new Map(Object.entries(parsed ?? {}).filter(([, hue]) => HUES.includes(hue)));
		} catch {
			return new Map();
		}
	}

	writeHues(semester: string, hues: ReadonlyMap<string, number>, table = '') {
		write(this.#key(semester, 'hue', table), JSON.stringify(Object.fromEntries(hues)));
	}

	/** Which timetables a semester has. */
	readTables(semester: string): TableIndex {
		let index: unknown;
		try {
			index = JSON.parse(read(this.#key(semester, 'tables')) || 'null');
		} catch {
			// As if there were none.
		}
		const keys = new Set(unsaved.keys());
		try {
			for (const key of Object.keys(localStorage)) keys.add(key);
		} catch {
			// Nothing is saved.
		}
		const first = this.#key(semester, SUFFIX.selected);
		const saved = [...keys]
			.filter((key) => key === first || key.startsWith(first + ':'))
			.map((key) => key.slice(first.length + 1))
			.filter((id) => this.read(semester, 'selected', id).length);
		return parseTables(index, saved.sort((a, b) => Number(a) - Number(b)));
	}

	writeTables(semester: string, index: TableIndex) {
		write(this.#key(semester, 'tables'), isPlain(index) ? null : JSON.stringify(index));
	}

	/** Forgets the courses and colours of a timetable. */
	removeTable(semester: string, table: string) {
		write(this.#key(semester, SUFFIX.selected, table), null);
		write(this.#key(semester, 'hue', table), null);
	}

	/** The courses of the timetable that was chosen last, for the graduation planner. */
	readCurrent(semester: string): LectureIdentity[] {
		return this.read(semester, 'selected', this.readTables(semester).current);
	}

	/** Exam times of a semester that the user entered. */
	readExams(semester: string): OwnExams {
		try {
			return parseExams(JSON.parse(read(this.#key(semester, 'exam')) || '{}'));
		} catch {
			return noOwnExams();
		}
	}

	writeExams(semester: string, own: OwnExams) {
		write(this.#key(semester, 'exam'), JSON.stringify(serializeExams(own)));
	}
}

/** Remembers the university whose page is open, for the next visit; see `core/start.ts`. */
export function writeSchool(id: string) {
	write('ttl-school', id);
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
