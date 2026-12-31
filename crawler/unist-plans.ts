import { planFields, type PlanReports } from './plan-reports.ts';
import type { Row } from './unist.ts';

const heading = 'Course Objectives & Description';

export function unistPlan(text: string, section: string) {
	const report = text.split('Syllabus (').find((s) => s.includes('Course Code' + section + 'Course Title'));
	if (!report || !report.includes(heading)) return;
	const body = report.slice(report.indexOf(heading) + heading.length);
	const [overview, assessment = ''] = body.split('GradingAttendance (%)');
	if (!assessment) return;
	// The cells with numeric weights can be blank. Use only the explicitly labelled remarks.
	const grading = (/Remarks([\s\S]*?)Weekly Schedule/.exec(assessment)?.[1] ?? '').replace(/[\uE000-\uF8FF]/g, ' ');
	return planFields({ overview, grading });
}

/** The public OZ viewer paints the syllabus one character at a time, with no equivalent HTML text. */
export async function prepareUnistViewer(page: any) {
	await page.context().addInitScript(() => {
		const draw = CanvasRenderingContext2D.prototype.fillText;
		(window as any).printedCourse = '';
		CanvasRenderingContext2D.prototype.fillText = function (...args: Parameters<typeof draw>) {
			(window as any).printedCourse += args[0];
			draw.apply(this, args);
		};
	});
}

export async function readUnistPlans(page: any, rows: Row[], reports: PlanReports) {
	for (const { section, title } of rows) {
		if (!reports.pending) break;
		const key = section.slice(0, -2) + '-' + section.slice(-2);
		const button = page.locator('tr[rr]').filter({ hasText: section }).first().locator('td').first().locator('[role=button]').first();
		if (!(await button.count()) || !reports.take(key, title)) continue;
		const popup = page.waitForEvent('popup', { timeout: 12_000 }).catch(() => null);
		await button.click();
		const report = await popup;
		if (!report) continue;
		try {
			const printed = await report.waitForFunction(() => (window as any).printedCourse?.includes('Weekly Schedule'),
				undefined, { timeout: 18_000 }).catch(() => null);
			if (printed) reports.save(key, title, unistPlan(await report.evaluate(() => (window as any).printedCourse), section));
		} finally {
			await report.close();
			await page.waitForTimeout(550);
		}
	}
}
