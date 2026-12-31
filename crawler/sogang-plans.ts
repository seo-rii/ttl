import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import type { CoursePlan } from '../src/lib/core/types.ts';
import plans from './sogang-plans.json' with { type: 'json' };

interface RecordEntry { title: string; teacher: string; plan: CoursePlan }
export const sogangPlans: Record<string, Record<string, RecordEntry>> = plans;

/** The report is a downloaded PDF from the public SAP viewer. Never save its temporary URL. */
export function sogangPdf(text: string, term: string, code: string): CoursePlan | undefined {
	const body = text.replace(/\s+/g, ' ').trim();
	const found = /Course Number ([A-Z0-9]+)\b/.exec(body);
	if (term !== '2026_3' || found?.[1] !== code || !/Semester (Autumn semester, 2026|Fall 2026|2026-2)\b/.test(body)) return;
	const intro = /Course Overview\s*(?:[⦁]?\s*Description\s*)?(.+?)(?:[⦁]?\s*(?:Prerequisites|Course Format)|\s+Ⅱ\.)/.exec(body)?.[1];
	const overview = intro?.match(/^.+?[.!?](?:\s+.+?[.!?])?(?=\s|$)/)?.[0];
	if (!overview || /@|https?:|password|\d{3,4}-\d{4}/i.test(overview)) return;
	const plan: CoursePlan = { overview };
	// The viewer emits the grading headings first and percentages in a separate row.
	const grade = /Evaluation\s*-?\s*\(\* Subject to change\) (.+?) ((?:\d+% )+)Ⅱ\./.exec(body);
	if (grade) {
		const names = grade[1].match(/Final exam|Presentations|In-class activities|Assignments|Participation/g);
		const scores = grade[2].trim().split(' ');
		if (names && names.length === scores.length && names.join(' ') === grade[1]) {
			plan.grading = names.map((field, i) => field + ' ' + scores[i]).join(', ') + ' (subject to change)';
		}
	}
	const knowledge = /Course Objectives\s*[⦁]\s*Knowledge:\s*(.+?)\s*(?:[⦁]|Course Title)/.exec(body)?.[1];
	if (knowledge && knowledge.length < 400 && !/@|https?:|password|\d{3,4}-\d{4}/i.test(knowledge)) plan.objectives = knowledge;
	return plan;
}

/** Refresh a limited number of public reports. Every section is checked against the document before it is accepted. */
export async function refreshSogang(page: any, term: string, rows: Record<string, string>[], limit: number) {
	if (term !== '2026_3') throw new Error('Unsupported Sogang report template');
	let count = 0;
	for (const [index, row] of rows.slice(0, limit).entries()) {
		const code = row['과목번호'], group = row['분반'];
		const button = page.locator('tr[rr]').nth(index).locator('td').nth(7);
		if ((await button.innerText()).trim() !== '조회') continue;
		await button.scrollIntoViewIfNeeded();
		const download = page.waitForEvent('download', { timeout: 60000 }).catch(() => undefined);
		await button.click();
		const report = await download;
		try {
			if (!report) continue;
			const text = execFileSync('python', ['-c',
				'import sys,pymupdf; sys.stdout.buffer.write("\\n".join(p.get_text() for p in pymupdf.open(sys.argv[1])).encode())',
				await report.path()], { encoding: 'utf8' });
			const plan = sogangPdf(text, term, code);
			if (!plan) continue;
			(sogangPlans[term] ??= {})[code + '-' + group] = { title: row['과목명'], teacher: row['교수진'], plan };
			count++;
		} finally {
			const close = page.locator('[title="닫기"]:visible').first();
			if (await close.count()) await close.click();
			await page.waitForTimeout(1500);
		}
	}
	if (!count) throw new Error('No public Sogang plans matched');
	writeFileSync('crawler/sogang-plans.json', JSON.stringify(sogangPlans, null, '\t') + '\n');
	console.log(count + ' Sogang syllabi');
}
