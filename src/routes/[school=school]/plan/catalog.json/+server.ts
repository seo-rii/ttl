import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { lectureKey } from '#lib/core/lectures.ts';
import type { Catalog } from '#lib/core/types.ts';
import { fromLecture, type Offering } from '#lib/graduation/catalog.ts';
import common from '../../../../../docs/graduation/common-courses.json' with { type: 'json' };
import major from '../../../../../docs/graduation/major-courses.json' with { type: 'json' };

// Workers and Pages serve the same static index. No student data goes to the server.
export const prerender = true;
export { entries } from '../entries.ts';

function read(locale: string, term: string): Catalog {
	return JSON.parse(readFileSync('static/' + locale + '/result_' + term + '.json', 'utf8'));
}

export function GET() {
	const semesters = readdirSync('static/ko')
		.filter((name) => /^result_\d{4}_[1-4]\.json$/.test(name))
		.map((name) => name.slice(7, -5)).sort().reverse();
	const index = new Map<string, Offering>();
	for (const term of semesters) {
		const translations = existsSync('static/en/result_' + term + '.json') ? read('en', term).data : [];
		const english = new Map(translations.map((c) => [lectureKey(c), c.title]));
		for (const lecture of read('ko', term).data) {
			const course = fromLecture(lecture, term);
			if (!course) continue;
			const { semester, ...data } = course;
			const key = JSON.stringify(data);
			let offering = index.get(key);
			if (!offering) {
				offering = { ...data, english: english.get(lectureKey(lecture)), semesters: [] };
				index.set(key, offering);
			}
			if (offering.semesters.at(-1) !== semester) offering.semesters.push(semester);
		}
	}

	const offerings = Array.from(index.values());
	const present = new Set(offerings.map((o) => o.code));
	// These two HSS core courses are documented in the fall notice but missing from ttl.
	for (const [code, title] of [['HSS.33800', '디지털 미디어와 민주주의'], ['HSS.33801', '인공지능 시대의 심리학']]) {
		if (!present.has(code)) offerings.push({ code, title, credit: 3, au: 0, type: '인문사회선택(사회-핵심)', semesters: ['2026_3'] });
	}
	for (const [code, { title, credit, au, type }] of Object.entries(common.official)) {
		if (!present.has(code) && credit !== null && au !== null && type) offerings.push({ code, title, credit, au, type, semesters: [] });
	}
	for (const [code, { title, credit }] of Object.entries(major.notObserved)) {
		if (!present.has(code) && credit !== null) {
			offerings.push({ code, title, credit, au: 0, type: code.endsWith('.91000') ? '졸업연구' : code.startsWith('CS.') ? '전공선택' : '전공', semesters: [] });
		}
	}
	// Stable sort preserves the newest record for each code.
	offerings.sort((a, b) => a.code.localeCompare(b.code));
	return Response.json({ semesters, offerings });
}
