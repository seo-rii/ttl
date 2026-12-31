/**
 * Course descriptions on LikeSNU apply to the course, not a particular teacher.
 * Each public page also displays up to twenty related courses, so a small number
 * of requests can supply many descriptions. Refresh with:
 *   node crawler/snu-plans.ts 2026_3,2027_1 [folder] [maxNewPages]
 * Run the normal SNU import afterwards. It reads the compact, checked snapshot.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import type { Catalog, CoursePlan } from '../src/lib/core/types.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import { request } from './retry.ts';
import descriptions from './snu-descriptions.json' with { type: 'json' };
// Unlike catalog introductions, a section plan is a reviewed extract from an actual 2026-2 document.
// Math: https://web.math.snu.ac.kr/board/index.php?mid=ta2_L03 and the linked course pages
// ta2_L04, ta2_L07, ta2_L08, ta2_L11, ta2_L12 and ta2_308. The L07 heading still says 2025,
// but the revision date, session calendar and all three instructor/section pairs match fall 2026.
// Other courses: the 2026년 2학기 정규 HWP/PDF downloads in the corresponding LikeSNU detail pages.
// Their temporary download addresses and contact sections do not belong in the snapshot.
import plans from './snu-sections.json' with { type: 'json' };

type Courses = Record<string, [string, string]>;
type Section = { title: string; prof?: string; groups: string[]; plan: CoursePlan };
type Sections = Record<string, Record<string, Section[]>>;

const clean = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&quot;/g, '"')
	.replace(/&#(?:39|x27);|&apos;/gi, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
	.replace(/\s+/g, ' ').trim();
const normal = (s: string) => s.replace(/\s+/g, '');

/** Ignore the reading list, recommended prerequisites and unrelated search results. */
export function descriptionsFromPage(code: string, html: string) {
	const found: Courses = {};
	function keep(key: string, title: string, body: string) {
		const name = clean(title), text = clean(body).replace(/\uF09E/g, '·');
		if (!name || text.length < 15 || /\uFFFD|@|https?:|비밀번호|password|(?:\d[ .-]?){3,4}-\d{4}|&#\w+;/i.test(text)) return;
		if (text.length > 500 || text.endsWith('의')) {
			const stop = text.slice(0, 500).lastIndexOf('다.');
			if (stop < 40) return;
			found[key] = [name, text.slice(0, stop + 2)];
		} else found[key] = [name, text];
	}
	const detail = html.split('id="knowledge"')[1] ?? '';
	const title = /<h4>([^<]+)<\/h4>/.exec(detail)?.[1];
	const intro = /<em>\s*강의 소개\s*<\/em>\s*<div class="detail-value">\s*<p>([\s\S]*?)<\/p>/.exec(detail)?.[1];
	if (title && intro) keep(code, title, intro);
	for (const [, key, name, body] of detail.matchAll(/cfn_goToCourseDetail\('([A-Z0-9.]+)'\);[^>]*>\s*<strong>([^<]+)<\/strong>\s*<span>[^<]*<\/span>\s*<p>[^<]*<\/p>\s*<span>([\s\S]*?)<\/span>/g)) {
		keep(key, name, body);
	}
	return found;
}

/** Match the original Korean offering even when composing the English catalog. */
export function snuPlan(term: string, code: string, group: string, title: string, prof: string): CoursePlan | undefined {
	const section = (plans as Sections)[term]?.[code]?.find((s) => normal(s.title) === normal(title)
		&& s.groups.includes(group) && (!s.prof || s.prof === prof));
	if (section) return section.plan;
	const item = (descriptions as unknown as Courses)[code];
	if (item && normal(item[0]) === normal(title)) return { scope: 'course', overview: item[1] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/snu/plans', limit = '50'] = process.argv.slice(2);
	mkdirSync(folder, { recursive: true });
	const counts = new Map<string, number>(), titles = new Map<string, Set<string>>();
	for (const term of terms.split(',')) {
		parseTermKey(term);
		const { data }: Catalog = JSON.parse(readFileSync('static/snu/ko/result_' + term + '.json', 'utf8'));
		for (const { code, title } of data) {
			if (!code || !/^[0-9A-Z.]+$/.test(code)) continue;
			counts.set(code, (counts.get(code) ?? 0) + 1);
			if (!titles.has(code)) titles.set(code, new Set());
			titles.get(code)!.add(normal(title.split(': ')[0]));
		}
	}
	const courses: Courses = { ...(descriptions as unknown as Courses) };
	let loaded = 0;
	for (const [code] of [...counts].sort((a, b) => b[1] - a[1])) {
		const file = join(folder, code + '.html');
		if (!existsSync(file)) {
			if (courses[code] || loaded >= Number(limit)) continue;
			if (loaded++) await delay(1000);
			const page = await request('LikeSNU ' + code, 'https://likesnu.snu.ac.kr/usr/course/courseDetail.do?course_cd=' + code + '&lang=ko');
			writeFileSync(file, await page.text());
		}
		const items = descriptionsFromPage(code, readFileSync(file, 'utf8'));
		for (const [key, item] of Object.entries(items)) {
			if (titles.get(key)?.has(normal(item[0]))) courses[key] = item;
		}
	}
	const result = Object.fromEntries(Object.entries(courses).sort(([a], [b]) => a.localeCompare(b)));
	if (!Object.keys(result).length) throw new Error('No SNU descriptions found');
	writeFileSync('crawler/snu-descriptions.json', JSON.stringify(result) + '\n');
	console.log(Object.keys(result).length + ' SNU course descriptions');
}
