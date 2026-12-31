import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Catalog } from '../src/lib/core/types.ts';
import { request } from './retry.ts';

// Only undergraduate 교과목개요 pages. Several departments also publish
// graduate syllabi under the same heading, occasionally with similar names.
const pages: [string, string, string][] = [
	['지역건설공학과', 'rce', 'ZE1120/16217'],
	['특수동물학과', 'clas', 'ZE1000/3773'],
	['화학공학부화학공학전공', 'cheme', 'ZD0300/5552'],
	['화학공학부공업화학전공', 'cheme', 'ZD0300/5553'],
	['환경공학과', 'evr', 'ZD1310/18001'],
	['환경공학과', 'evr', 'ZD1310/18002']
];

const text = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const normalize = (title: string) => title.normalize('NFKC').replace(/\s+/g, '');
const key = (dept: string, title: string) => dept + '/' + normalize(title);
interface Description {
	title: string;
	overview: string;
	code?: string;
	credit?: number;
}

export function readKongjuDescriptions(host: string, html: string) {
	const result: Description[] = [];
	if (host === 'cheme') {
		// Each bold heading includes the English title and recommended year.
		for (const [, cell] of html.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)) {
			for (const [, name, body] of cell.matchAll(/<strong>([\s\S]*?)<\/strong>([\s\S]*?)(?=<strong>|$)/gi)) {
				const title = text(name).replace(/\s*-\s*\d학년.*$/, '').replace(/\s*\([A-Za-z].*$/, '');
				result.push({ title, overview: text(body) });
			}
		}
	} else if (host === 'evr') {
		const lines = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(([, p]) => text(p)).filter(Boolean);
		for (let i = 0; i + 1 < lines.length; i++) {
			if (lines[i].length <= 26 && lines[i + 1].length > 26) {
				result.push({ title: lines[i], overview: lines[i + 1] });
			}
		}
	} else {
		// 동물학 and 지역건설 each put Korean title, code and text in three separate rows.
		const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
			.map(([, tr]) => [...tr.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(([, td]) => text(td)));
		for (let i = 0; i + 2 < rows.length; i++) {
			const row = rows[i], code = rows[i + 1][0];
			if (normalize(row[0] ?? '') !== '교과목번호' || row[2] !== '국문' || row[8] !== '학점' ||
				!/^\d{7}$/.test(code) || rows[i + 2].length !== 1) continue;
			const overview = rows[i + 2][0].replace(/^교과목\s*개요\s*(?:\(내용\))?\s*[:：]\s*/, '');
			result.push({ title: row[3], credit: Number(row[9]), code, overview });
		}
	}
	return result.filter(({ title, overview }) => title && overview.length > 15 && !/@|https?:|010-\d/.test(overview));
}

export async function loadKongjuDescriptions(folder: string) {
	const descriptions = new Map<string, Description>();
	const ambiguous = new Set<string>();
	for (const [dept, host, path] of pages) {
		const file = join(folder, 'courses-' + path.replace('/', '-') + '.html');
		const url = 'https://' + host + '.kongju.ac.kr/' + path + '/subview.do';
		try {
			const cached = existsSync(file);
			const html = cached ? readFileSync(file, 'utf8') : await (await request('KNU ' + dept, url, {}, [1000])).text();
			const rows = readKongjuDescriptions(host, html);
			if (!rows.length || !html.includes(dept.replace(/^화학공학부/, ''))) throw new Error('Unexpected KNU curriculum ' + url);
			for (const row of rows) {
				const id = key(dept, row.title);
				if (descriptions.has(id)) ambiguous.add(id);
				descriptions.set(id, row);
			}
			if (!cached) writeFileSync(file, html);
		} catch (error) {
			console.warn('Skipping KNU curriculum for ' + dept, error);
		}
	}
	for (const id of ambiguous) descriptions.delete(id);
	return descriptions;
}

export function addKongjuDescriptions(catalog: Catalog, descriptions: Map<string, Description>) {
	for (const lecture of catalog.data) {
		if (!lecture.dept) continue;
		const row = descriptions.get(key(catalog.deptMap[lecture.dept], lecture.title));
		if (!row || (row.code && row.code !== lecture.code) || (row.credit !== undefined && row.credit !== lecture.credit)) continue;
		lecture.plan = { scope: 'course', overview: row.overview };
	}
}
