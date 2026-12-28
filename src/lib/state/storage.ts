import type { LectureIdentity } from '../core/types.ts';
import { noOwnExams, parseExams, serializeExams, type OwnExams } from '../core/exams.ts';
import { HUES } from '../core/palette.ts';

/** Which saved list. The suffixes are the storage keys used since the first release. */
const SUFFIX = { selected: 'data', favorites: 'fav' } as const;

export type SavedList = keyof typeof SUFFIX;

/** Reads a saved list for a semester. Storage that is unavailable or corrupt reads as empty. */
export function readSaved(semester: string, list: SavedList): LectureIdentity[] {
	try {
		const parsed: unknown = JSON.parse(localStorage.getItem(semester + SUFFIX[list]) || '[]');
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}

/** Saves a list for a semester. Failing to save (private mode, quota) is not fatal. */
export function writeSaved(semester: string, list: SavedList, lectures: LectureIdentity[]) {
	try {
		localStorage.setItem(semester + SUFFIX[list], JSON.stringify(lectures));
	} catch (error) {
		console.warn(`Could not save ${list} for ${semester}`, error);
	}
}

/**
 * Course colours of a semester, by `courseKey()`. They are saved apart from the lists, whose format
 * is as old as the site, so that removing a course never recolours the others after a reload.
 */
export function readHues(semester: string): Map<string, number> {
	try {
		const parsed: unknown = JSON.parse(localStorage.getItem(semester + 'hue') || '{}');
		return new Map(Object.entries(parsed ?? {}).filter(([, hue]) => HUES.includes(hue)));
	} catch {
		return new Map();
	}
}

export function writeHues(semester: string, hues: ReadonlyMap<string, number>) {
	try {
		localStorage.setItem(semester + 'hue', JSON.stringify(Object.fromEntries(hues)));
	} catch (error) {
		console.warn(`Could not save course colours for ${semester}`, error);
	}
}

/** Exam times of a semester that the user entered. */
export function readExams(semester: string): OwnExams {
	try {
		return parseExams(JSON.parse(localStorage.getItem(semester + 'exam') || '{}'));
	} catch {
		return noOwnExams();
	}
}

export function writeExams(semester: string, own: OwnExams) {
	try {
		localStorage.setItem(semester + 'exam', JSON.stringify(serializeExams(own)));
	} catch (error) {
		console.warn(`Could not save exam times for ${semester}`, error);
	}
}

/** Whether the last image was to have a QR code, as the next one then will. */
export function readImageQr() {
	try {
		return localStorage.getItem('image-qr') !== 'false';
	} catch {
		return true;
	}
}

export function writeImageQr(on: boolean) {
	try {
		localStorage.setItem('image-qr', String(on));
	} catch (error) {
		console.warn('Could not save the choice for images', error);
	}
}
