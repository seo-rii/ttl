import type { LectureIdentity } from '../core/types.ts';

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
