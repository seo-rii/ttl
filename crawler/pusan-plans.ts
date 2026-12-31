import { planFields, type PlanReports } from './plan-reports.ts';

/** CLIP's text cells contain their fully rendered value twice followed by layout flags.
 * Tables, images, fonts and the instructor contact area are not kept. */
export function reportCells(encoded: string) {
	const cells: string[] = [];
	const visit = (node: unknown) => {
		if (!node || typeof node !== 'object') return;
		const { a } = node as { a?: unknown };
		if (typeof a === 'string' && a.includes(',0,0,0,')) {
			const [label, value] = a.split(',');
			if (label === value) cells.push(decodeURIComponent(label.replaceAll('+', ' ')));
		}
		for (const child of Object.values(node)) visit(child);
	};
	visit(JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')).pageList);
	return cells;
}

export function pusanPlan(cells: string[], code: string, group: string) {
	const next = (label: string) => {
		const i = cells.indexOf(label);
		return i === -1 ? '' : cells[i + 1] ?? '';
	};
	if (next('교과목번호') !== code || next('분반') !== group) return;
	const books = cells.indexOf('교재 및 참고문헌');
	let textbooks = '';
	if (books !== -1) {
		const kind = cells[books + 1];
		if (kind === '직접입력') textbooks = cells[books + 2] ?? '';
		if (kind === '검색입력' && cells[books + 2] === '1') textbooks = cells[books + 4] ?? '';
	}
	return planFields({ overview: next('강의개요'), objectives: next('교수목표'), grading: next('평가방법'), textbooks });
}

/** Use the official 국문 action and its row as supplied by 수강편람, before stripping staff IDs. */
export async function readPusanPlans(page: any, rows: Record<string, unknown>[], reports: PlanReports) {
	const available = rows.filter((r) => r.PRT_KOR === '국문' && r.COURSE_COLL_GRAD_GCD === '0001');
	// Take one section per department before filling the rest of the batch.
	const first = new Map(available.map((row) => [row.MNG_DEPT_CD, row]));
	for (const row of [...first.values(), ...available]) {
		if (!reports.pending) break;
		const code = String(row.SUBJ_NO), group = String(row.CLASS_NO);
		const key = code + '-' + group, title = String(row.SUBJ_NM);
		if (!reports.take(key, title)) continue;
		const result = page.waitForResponse(async (r: any) => {
			if (!r.url().endsWith('/clipreport/report_server.jsp')) return false;
			return !!(await r.json().catch(() => null))?.resValue?.viewData;
		}, { timeout: 20_000 }).catch(() => null);
		await page.evaluate((record: Record<string, unknown>) => {
			record.PROF_NO ??= '';
			(window as any).fn_openReport(record, 'KOR');
		}, row);
		try {
			const response = await result;
			if (response) {
				const { resValue } = await response.json();
				reports.save(key, title, pusanPlan(reportCells(resValue.viewData), code, group));
			}
		} finally {
			// This viewer is a page modal, not a separate window. Release it before opening the next report.
			await page.locator('a.pop_close:visible').evaluateAll((links: HTMLElement[]) => links.at(-1)?.click());
		}
		await page.waitForTimeout(750);
	}
}
