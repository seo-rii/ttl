import school from '#school';
import type { Place } from '../../schools/school.ts';
import { fullPlace } from '../core/places.ts';
import { BUILDINGS } from './drawing.ts';

const ON_MAP = new Set(BUILDINGS.map((building) => building.code));

/** Where on the map a course meets: one place for every line of the catalog that names another one. */
export function placesOf(where: string | null | undefined): Place[] {
	const places = fullPlace(where).split('\n').map(school.building).filter((place) => place !== null && ON_MAP.has(place.code)) as Place[];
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
