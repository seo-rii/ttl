import type { Place, School } from '../../schools/school.ts';
import { fullPlace } from '../core/places.ts';
import type { Campus } from './drawing.ts';

/** What tells where on the map something is. */
type Rooms = Pick<School, 'fullPlace' | 'building'>;

/** Where on the map a course meets: one place for every line of the catalog that names another one. */
export function placesOf(where: string | null | undefined, school: Rooms, { buildings, within = {} }: Pick<Campus, 'buildings' | 'within'>): Place[] {
	const places = fullPlace(where, school).split('\n').map(school.building).flatMap((place): Place[] => {
		if (!place) return [];
		const { code, room } = place;
		if (buildings.some((building) => building.code === code)) return [place];
		return within[code] ? [{ code: within[code], room: [code, room].filter(Boolean).join('-') }] : [];
	});
	return places.filter(({ code, room }, i) => places.findIndex((other) => other.code === code && other.room === room) === i);
}

export interface Visit<T> {
	lecture: T;
	/** Rooms of this building the course uses, "2424, 1418". */
	room: string;
}

/** The courses in each building that has any. */
export function visits<T extends { where?: string | null }>(lectures: T[], school: Rooms, campus: Pick<Campus, 'buildings' | 'within'>): Map<string, Visit<T>[]> {
	const buildings = new Map<string, Visit<T>[]>();
	for (const lecture of lectures) {
		for (const { code, room } of placesOf(lecture.where, school, campus)) {
			const visitors = buildings.get(code) ?? [];
			const known = visitors.find((visit) => visit.lecture === lecture);
			if (known) known.room = [known.room, room].filter(Boolean).join(', ');
			else visitors.push({ lecture, room });
			buildings.set(code, visitors);
		}
	}
	return buildings;
}
