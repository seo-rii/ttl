/**
 * node crawler/cje-plans.ts [folder]
 * Cheongju's public department pages contain a few named course descriptions.
 * They describe the curriculum and do not state an instructor's grading policy.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { request } from './retry.ts';

function department(html: string, name: string) {
	for (const [, heading, body] of html.matchAll(/<h4>\s*([^<]+?)\s*<\/h4>\s*<p>([\s\S]*?)<\/p>/g)) {
		if (heading !== name) continue;
		return body.replace(/<[^>]*>/g, ' ').replace(/&middot;/g, '·').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
	}
	return '';
}

/** Only attribute the clauses where the department explicitly names the course and describes its content. */
export function cjeDescriptions(korean: string, practical: string) {
	const found: Record<string, string> = {};
	const language = department(korean, '국어교육과');
	const methods = /(?:^|\. )([^.!?]+?)은 국어과교육탐구에서,\s*([^.!?]+?)은 국어과교수학습방법론에서 다루고 있다\./.exec(language);
	if (methods) {
		found['국어과교육탐구'] = methods[1] + '을 다룬다.';
		found['국어과교수학습방법론'] = methods[2] + '을 다룬다.';
	}
	const practice = department(practical, '실과교육과');
	const objective = /기본과정은 실과교수학습론 및 교재연구론을 통하여 ([^,.]+?)을 함양하고,/.exec(practice);
	if (objective) {
		const shared = '실과교수학습론과 실과교재연구론을 통해 ' + objective[1] + '을 함양한다.';
		found['실과교수학습론'] = found['실과교재연구론'] = shared;
	}
	for (const [key, text] of Object.entries(found)) {
		if (text.length > 200 || /@|https?:|\uFFFD|비밀번호|\d{3,4}-\d{4}/.test(text)) delete found[key];
	}
	return found;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [folder = 'node_modules/.cache/cje/plans'] = process.argv.slice(2);
	mkdirSync(folder, { recursive: true });
	async function read(major: string, menu: string) {
		const path = join(folder, major + '.html');
		if (existsSync(path)) return readFileSync(path, 'utf8');
		const url = 'https://www.cje.ac.kr/web/major.do?major=' + major + '&menu_cd=' + menu;
		const html = await (await request('CJE ' + major, url, { headers: { Accept: 'text/html,application/xhtml+xml' } })).text();
		if (!html.includes('Part_info')) throw new Error('Unexpected CJE department response for ' + major);
		writeFileSync(path, html);
		return html;
	}
	const descriptions = cjeDescriptions(await read('literatures', '000015'), await read('practicals', '000022'));
	if (Object.keys(descriptions).length !== 4) throw new Error('CJE course descriptions changed');
	writeFileSync('crawler/cje-plans.json', JSON.stringify(descriptions, null, '\t') + '\n');
}
