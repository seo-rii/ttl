/**
 * Makes the catalogs of Sogang University from its public course list 개설교과목 정보, which works in a browser only:
 * `node crawler/sogang.ts 2026_3,2027_1 [folder]` reads the rows that were saved there, as the README says,
 * as `courses_<term>.json` in the folder. A term in which few courses have a time yet is left out.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../src/lib/core/preferences.ts';
import { defaultTerm, koreaDate, koreaDay } from '../src/lib/core/terms.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { namedPlace } from '../src/schools/sogang/places.ts';

/** What is read of a section, by the heads of the columns. The notes, some with phone numbers, are not. */
const FIELDS = ['학과', '과목번호', '분반', '과목명', '학점', '수업시간/강의실', '교수진', '권장학년'] as const;
export type Row = Record<(typeof FIELDS)[number], string>;

const DAYS = '월화수목금토일';

/** Reads "화,목 12:00~13:15 [J118]" and "금 19:30~21:30 / 토 10:00~17:40", in the order of the week. */
export function parseTimes(text: string): TimeSlot[] {
	return [...text.matchAll(/([월화수목금토일](?:,\s*[월화수목금토일])*)\s*(\d\d):(\d\d)\s*~\s*(\d\d):(\d\d)/g)].flatMap(([, days, ...clock]) => {
		const [sh, sm, eh, em] = clock.map(Number);
		return days.split(/,\s*/).map((day) => ({ date: DAYS.indexOf(day), sh, sm, eh, em }));
	}).sort((a, b) => a.date - b.date || a.sh - b.sh || a.sm - b.sm);
}

/** One room per line, each once, with the name of its building. */
export function parseRooms(text: string, locale: Locale): string | null {
	const rooms = [...text.matchAll(/\[([^\]]+)\]/g)].map(([, room]) => room.trim()).filter(Boolean);
	return [...new Set(rooms)].map((room) => namedPlace(room, locale)).join('\n') || null;
}

/** "정다샘, 오준호" are two, and "Kim, Jee Won" is one. */
export function parseProfessors(text: string): string[] {
	const names = /[가-힣]/.test(text) ? text.split(',') : [text];
	return names.map((name) => clean(name)).filter(Boolean);
}

const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
const ORDINALS = ['', '1st', '2nd', '3rd', '4th'];

/** The years a course is recommended for: "1-4학년" is "1st–4th year" in English. */
export function yearsOf(text: string, locale: Locale): string {
	const years = clean(text);
	return locale === 'en' ? years.replace(/^([1-4])(?:-([1-4]))?학년$/, (_, from, to) => `${ORDINALS[from]}${to ? `–${ORDINALS[to]}` : ''} year`) : years;
}

/**
 * Both catalogs of a term. The list is only in Korean, so that is what the English one has too, except for the
 * years and the buildings with an English name. `numbers` are those of the departments, which go on with every
 * new one, as timetables and links are saved with them.
 */
export function toCatalogs(rows: Row[], numbers: Record<string, number>, version: number): Record<Locale, Catalog> {
	for (const name of [...new Set(rows.map((row) => clean(row['학과'])))].sort()) {
		if (name) numbers[name] ??= Math.max(0, ...Object.values(numbers)) + 1;
	}
	const convert = (locale: Locale): Catalog => {
		const deptMap: Record<string, string> = {};
		const data = rows.map((row): Lecture => {
			const name = clean(row['학과']);
			const dept = numbers[name];
			if (dept !== undefined) deptMap[dept] = name;
			const type = yearsOf(row['권장학년'], locale);
			const prof = parseProfessors(row['교수진']);
			return {
				title: clean(row['과목명']),
				...(type && { type }),
				code: row['과목번호'],
				group: row['분반'],
				...(dept !== undefined && { dept }),
				...(prof.length && { prof }),
				where: parseRooms(row['수업시간/강의실'], locale),
				time: parseTimes(row['수업시간/강의실']),
				credit: Number(row['학점']) || 0
			};
		});
		return { data, version, deptMap };
	};
	return { ko: convert('ko'), en: convert('en') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/sogang'] = process.argv.slice(2);
	const departments = 'src/schools/sogang/departments.json';
	const numbers: Record<string, number> = existsSync(departments) ? JSON.parse(readFileSync(departments, 'utf8')) : {};
	const saved: string[] = [];
	for (const term of terms.split(',').filter(Boolean).sort()) {
		const file = join(folder, `courses_${term}.json`);
		const rows: Row[] = JSON.parse(readFileSync(file, 'utf8'));
		const missing = FIELDS.filter((field) => rows.some((row) => typeof row[field] !== 'string'));
		if (missing.length) throw new Error(`${file}: no ${missing.join(', ')}`);
		const catalogs = toCatalogs(rows, numbers, Math.round(statSync(file).mtimeMs));
		const { data } = catalogs.ko;
		const timed = data.filter(({ time }) => time.length).length;
		if (timed < data.length / 2 || !data.length) {
			console.log(`${term}: not published, ${timed} of ${data.length} courses have a time`);
			continue;
		}
		for (const locale of ['ko', 'en'] as const) {
			mkdirSync(`static/sogang/${locale}`, { recursive: true });
			writeFileSync(`static/sogang/${locale}/result_${term}.json`, JSON.stringify(catalogs[locale]));
		}
		console.log(`${term}: ${data.length} courses, ${timed} with a time, ${data.filter(({ where }) => where).length} with a room`);
		saved.push(term);
	}
	if (!saved.length) throw new Error('No courses');
	writeFileSync(departments, JSON.stringify(numbers, null, '\t') + '\n');
	writeFileSync('src/schools/sogang/semesters.json', JSON.stringify({ selectable: saved, default: defaultTerm(saved, koreaDate()), collected: koreaDay() }, null, '\t') + '\n');
}
