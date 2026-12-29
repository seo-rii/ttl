import { decodeShare } from './links.ts';

/** One of the timetables of a semester. */
export interface TableInfo {
	/** Its number, by which its courses are saved. Empty for the first one, whose place is as old as the site. */
	id: string;
	/** Chosen by the user. Without one the timetable goes by its number. */
	name?: string;
	/** The hash of the share link that it was made from. */
	from?: string;
}

/** The timetables of a semester, never none, in the order in which they are listed. */
export interface TableIndex {
	/** The one chosen last. */
	current: string;
	tables: TableInfo[];
}

export const MAX_NAME = 30;

/** A name as it is saved: on one line and not too long, or undefined if nothing is left. */
export function cleanName(name: unknown): string | undefined {
	if (typeof name !== 'string') return undefined;
	return [...name.replace(/\s+/g, ' ').trim()].slice(0, MAX_NAME).join('').trim() || undefined;
}

/** The name for a notice, which has one line even on a narrow phone. Hangul is about twice as wide as Latin letters. */
export function shortName(name: string): string {
	const letters = [...name];
	let room = 24;
	const end = letters.findIndex((letter) => (room -= letter > '\u2e7f' ? 2 : 1) < 0);
	return end < 0 ? name : `${letters.slice(0, end).join('').trim()}…`;
}

/** The number in the name of a timetable that has no name of its own. */
export function tableNumber(id: string): number {
	return Number(id) || 1;
}

function validId(id: unknown): id is string {
	return typeof id === 'string' && (id === '' || (/^[1-9]\d{0,5}$/.test(id) && id !== '1'));
}

/**
 * Reads a saved index, whatever is in it. No index means one timetable, the first. `saved` has the ids that courses
 * are saved under: a timetable that the index misses, because it was lost or an older version of the site knows
 * nothing of it, comes last.
 */
export function parseTables(value: unknown, saved: readonly string[] = []): TableIndex {
	const { current, tables } = (value ?? {}) as { current?: unknown; tables?: unknown };
	const known = new Map<string, TableInfo>();
	for (const entry of [...(Array.isArray(tables) ? tables : []), ...saved.map((id) => ({ id }))]) {
		const { id, name, from } = (entry ?? {}) as Record<keyof TableInfo, unknown>;
		if (!validId(id) || known.has(id)) continue;
		const chosen = cleanName(name);
		known.set(id, { id, ...(chosen && { name: chosen }), ...(typeof from === 'string' && decodeShare(from) && { from }) });
	}
	if (!known.size) known.set('', { id: '' });
	const list = [...known.values()];
	return { current: list.find(({ id }) => id === current)?.id ?? list[0].id, tables: list };
}

/** Whether this is what no index means, so that none has to be saved. */
export function isPlain({ tables }: TableIndex): boolean {
	return tables.length < 2 && !tables.some(({ id, name, from }) => id || name || from);
}

/** An id that no timetable has. */
export function freeId(tables: readonly TableInfo[]): string {
	const taken = new Set(tables.map(({ id }) => tableNumber(id)));
	let number = tables.length + 1;
	while (taken.has(number)) number++;
	return number > 1 ? String(number) : '';
}

/** The name, or with a number after it if a timetable has it already: "공유받은 시간표 2". */
export function freeName(name: string, tables: readonly TableInfo[]): string {
	const taken = new Set(tables.map((table) => table.name));
	if (!taken.has(name)) return name;
	const base = name.replace(/ \d{1,3}$/, '');
	let number = 2;
	const numbered = () => `${[...base].slice(0, MAX_NAME - 4).join('').trim()} ${number}`;
	while (taken.has(numbered())) number++;
	return numbered();
}
