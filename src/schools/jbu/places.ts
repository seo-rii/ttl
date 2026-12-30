import type { Place } from '../school.ts';

// The undergraduate schedule uses the room codes in the registration guide.
// https://www.joongbu.ac.kr/menu.es?mid=a10305030100
export const HALLS: Record<string, [string, string]> = {
	C1: ['송백관', 'Songbaek Hall'], C2: ['웅재관', 'Ungjae Hall'],
	C3: ['성지관', 'Seongji Hall'], C4: ['경복관', 'Gyeongbok Hall'],
	C5: ['건원관', 'Geonwon Hall'], C6: ['세종관', 'Sejong Hall'],
	C7: ['인농관', 'Innong Hall'], IA: ['산학협력관', 'Industry Cooperation'],
	W1: ['청강관', 'Cheonggang Hall'], GM: ['범농관', 'Beomnong Gymnasium'],
	GF: ['골프교육장', 'Golf Training Center'], AL: ['생명관', 'Life Sciences'],
	R1: ['국제관', 'International Hall'], R2: ['경영관', 'Gyeongyeong Hall'],
	R4: ['수경재', 'Sugyeongjae Residence'], MB: ['정금관', 'Jeonggeum Hall'],
	PB: ['실습동', 'Practice Building']
};

export function shortPlace(line: string) {
	return line.trim().replace(/\s+\([^()]+\)$/, '');
}

export function building(line: string): Place | null {
	const match = /^([A-Z][A-Z0-9])-([A-Z0-9]+(?:-\d+)?)$/.exec(shortPlace(line));
	return match && Object.hasOwn(HALLS, match[1]) ? { code: match[1], room: match[2] } : null;
}

export function namedPlace(line: string, locale: 'ko' | 'en') {
	const place = building(line);
	return place ? shortPlace(line) + ' (' + HALLS[place.code][locale === 'ko' ? 0 : 1] + ')' : line;
}

export function fullPlace(where: string) {
	return where.split('\n').map((line) => line.includes(' (') ? line : namedPlace(line, 'ko')).join('\n');
}
