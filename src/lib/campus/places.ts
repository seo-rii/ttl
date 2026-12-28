import { fullPlace } from '../core/places.ts';
import { BUILDINGS } from './drawing.ts';

export interface Place {
	/** A building on the map, "E3-1". */
	code: string;
	/** What says where in the building, "1501호", if the catalog has it. */
	room: string;
}

const ON_MAP = new Set(BUILDINGS.map((building) => building.code));

/** Reads "(E3-1) 정보전자공학동 (1501호)강의실" from the catalog, or "E3-1 1501호" from a custom entry. */
function parsePlace(line: string): Place | null {
	const match = /^\s*(?:\(\s*([A-Z]\d+(?:-\d+)?)\s*\)|([A-Z]\d+(?:-\d+)?)(?!\S))(.*)$/i.exec(line);
	if (!match) return null;
	// Some catalogs call the middle of E6 "E6-0".
	const code = (match[1] ?? match[2]).toUpperCase().replace(/-0$/, '');
	if (!ON_MAP.has(code)) return null;
	return { code, room: /[A-Z]?\d{3,4}(?:-\d+)?호?/.exec(match[3])?.[0] ?? '' };
}

/** Where on the map a course meets: one place for every line of the catalog that names another one. */
export function placesOf(where: string | null | undefined): Place[] {
	const places = fullPlace(where).split('\n').map(parsePlace).filter((place) => place !== null);
	return places.filter(({ code, room }, i) => places.findIndex((other) => other.code === code && other.room === room) === i);
}

export interface Visit<T> {
	lecture: T;
	/** Rooms of this building the course uses, "2424, 1418". */
	room: string;
}

/** The courses in each building that has any. */
export function visits<T extends { where?: string | null }>(lectures: T[]): Map<string, Visit<T>[]> {
	const buildings = new Map<string, Visit<T>[]>();
	for (const lecture of lectures) {
		for (const { code, room } of placesOf(lecture.where)) {
			const visitors = buildings.get(code) ?? [];
			const known = visitors.find((visit) => visit.lecture === lecture);
			if (known) known.room = [known.room, room].filter(Boolean).join(', ');
			else visitors.push({ lecture, room });
			buildings.set(code, visitors);
		}
	}
	return buildings;
}
