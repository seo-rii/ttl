/**
 * JBU 학과별 교과목 개요. These descriptions (and sometimes the grading
 * breakdown) are published by department, without a lecturer or semester.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CoursePlan } from '../src/lib/core/types.ts';
import { request } from './retry.ts';

const pages: Record<string, string> = {
	b70302: '경찰행정학전공',
	c20302: '항공서비스학전공',
	c30302: '항공관광&카지노학전공 호텔관광경영학전공',
	c40302: '스마트팜학과',
	c50302: '자유전공학부',
	c60302: '호텔비즈니스전공',
	c70202: '보건행정학과',
	d10302: '한방보건제약학과',
	d70302: '바이오화장품학전공',
	e30302: '스포츠재활복지학전공',
	e60302: '글로벌무역(국제통상)학전공',
	e70203: '유아교육과',
	f70302: '전기전자공학전공',
	g20302: '만화애니메이션학전공',
	g30302: '사진영상학전공',
	i30302: '뷰티·패션비즈니스학전공',
	i50302: '항공운항서비스학전공',
	i60302: '경찰탐정수사학전공',
	i90202: '공공안전학전공',
	j10302: '자율설계학부',
	j30202: '작업치료학과'
};

const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ')
	.replace(/&middot;/gi, '·').replace(/&ldquo;|&rdquo;/g, '"').replace(/&lsquo;|&rsquo;/g, "'")
	.replace(/&quot;/gi, '"').replace(/&#39;/g, "'").replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
const normalize = (value: string) => value.replace(/\s+/g, '').replace(/ㆍ/g, '·');
const titleKey = (value: string) => normalize(value).replace(/Ⅱ/g, '2').replace(/Ⅰ/g, '1');
const planKey = (dept: string, title: string) => normalize(dept) + '/' + titleKey(title);
type Entry = { plan: CoursePlan; credit?: number };

export function readDescriptions(html: string, page: string) {
	const heading = text(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '');
	if (!pages[page] || !heading.includes('교과목') || !heading.endsWith(': ' + pages[page])) {
		throw new Error('Unexpected JBU curriculum page ' + page);
	}
	const departments = page === 'e60302' ? ['국제통상학전공'] : pages[page].split(' ');
	const rows = [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
		.map(([, row]) => [...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(([, cell]) => cell));
	const plans = new Map<string, Entry>();
	const ambiguous = new Set<string>();
	for (const [i, row] of rows.entries()) {
		// Most pages have a Korean/English name and a description. Two use
		// separate Korean and English rows, one includes a semester and hours.
		const bilingual = page === 'd70302' || page === 'c70202';
		if (bilingual && (row.length !== 3 || text(row[0]) !== '(국문)')) continue;
		const name = row[page === 'i30302' ? 4 : bilingual ? 1 : 0];
		if (!name || ![2, 3, 9].includes(row.length)) continue;
		const title = text(name.split(/<br\b/i)[0]).replace(/\s*\([A-Za-z][^가-힣]*\)$/, '')
			.replace(/\s+[A-Za-z][A-Za-z ,&.]+$/, '');
		const overview = text(row.at(-1)!);
		if (!title || overview.length < 15 || !/[가-힣]/.test(overview) || /@|https?:|010-\d/.test(overview)) continue;
		const plan: CoursePlan = { scope: 'course', overview };
		const next = rows[i + 1];
		if (page === 'c60302' && next?.length === 1 && /%/.test(next[0])) plan.grading = text(next[0]);
		const units = page === 'i30302' ? text(row[5] ?? '') : text(row[1]).match(/^(\d)\s*-\s*\d\s*-\s*\d$/)?.[1];
		for (const dept of departments) {
			const key = planKey(dept, title);
			if (plans.has(key)) ambiguous.add(key);
			plans.set(key, { plan, ...(units && { credit: Number(units) }) });
		}
	}
	for (const key of ambiguous) plans.delete(key);
	if (!plans.size) throw new Error('No JBU descriptions on page ' + page);
	return plans;
}

export function lookupDescription(entries: Map<string, Entry>, dept: string, title: string, credit: number) {
	const entry = entries.get(planKey(dept, title));
	if (entry && (entry.credit === undefined || entry.credit === credit)) return entry.plan;
}

export async function loadDescriptions(folder: string) {
	const entries = new Map<string, Entry>();
	for (const page of Object.keys(pages)) {
		const file = join(folder, page + '.html');
		const url = 'https://www.joongbu.ac.kr/menu.es?mid=' + page + '000000';
		try {
			const cached = existsSync(file);
			const html = cached ? readFileSync(file, 'utf8') : await (await request('JBU ' + page, url, {}, [1000])).text();
			const descriptions = readDescriptions(html, page);
			for (const [key, value] of descriptions) entries.set(key, value);
			if (!cached) writeFileSync(file, html);
		} catch (error) {
			console.warn('Skipping JBU course descriptions ' + page, error);
		}
	}
	return entries;
}
