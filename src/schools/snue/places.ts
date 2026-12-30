import type { Place } from '../school.ts';

// Numbers follow https://www.snue.ac.kr/snue/ca/campusMap/CampusMap.do?mi=3508
const halls: Record<string, [string, string, string]> = {
	본부: ['1', '대학본부', 'Administration'],
	인: ['2', '인문관', 'Humanities Hall'],
	연강: ['3', '연구강의동', 'Research and Lecture Hall'],
	E: ['4', '에듀웰센터', 'Eduwell Center'],
	음: ['5', '음악관', 'Music Hall'],
	평생2: ['6', '평생교육2관', 'Continuing Education II'],
	미1: ['7', '미술1관', 'Fine Arts I'],
	미2: ['9', '미술2관', 'Fine Arts II'],
	융합: ['11', '사향융합체육관', 'Sahyang Gymnasium'],
	정보: ['16', '정보교육관', 'Information Education Hall']
};

export function shortPlace(line: string) {
	return line.trim().replace(/\s+\([^()]+\)$/, '').replace(/[\s\-_]/g, '')
		.replace(/사도실\(E105\)|E105\(사도실\)/, 'E105').replace(/^e/, 'E')
		.replace(/^정보\d실\((\d{3})호?\)$/, '정보$1').replace(/^전산/, '정보')
		.replace(/^미술/, '미').replace(/^본(?=\d)/, '본부').replace(/^연(?=\d)/, '연강')
		.replace(/^평생2관/, '평생2').replace('실헙실', '실험실')
		.replace(/^(주체육관|보조체육관|무용실)$/, '융합$1').replace(/^복합매체$/, '미1복합매체');
}

export function building(line: string): Place | null {
	const key = shortPlace(line);
	const hall = Object.keys(halls).find((h) => key.startsWith(h));
	if (!hall) return null;
	const room = key.slice(hall.length);
	if (!/^\d{1,3}$/.test(room) && !/^(융합(세미나[12]|실험실|무용실|주체육관|보조체육관|태권도장)|미[12](기초조형|복합매체|입체조형|디자인|공예|평면조형)실?)$/.test(key)) return null;
	return { code: halls[hall][0], room };
}

export function namedPlace(line: string, locale: 'ko' | 'en') {
	const key = shortPlace(line);
	const hall = Object.keys(halls).find((h) => key.startsWith(h));
	return hall && building(key) ? key + ' (' + halls[hall][locale === 'ko' ? 1 : 2] + ')' : key;
}

export function fullPlace(where: string) {
	return where.split('\n').map((line) => line.includes(' (') ? line : namedPlace(line, 'ko')).join('\n');
}
