import type { Catalog, CoursePlan, Lecture } from '../src/lib/core/types.ts';
import reports from './ewha-plans.json' with { type: 'json' };

type Plans = Record<string, Record<string, { title: string; prof: string; plan: CoursePlan }>>;
export const ewhaPlans: Plans = reports;

/** The public EUREKA viewer places contact details before item 1 and a page counter at the end. */
export function ewhaPlan(body: string): CoursePlan | undefined {
	const fields = body.replace(/\r/g, '').split(/\n\/\s*\d+\n/)[0].replace(/\s+/g, ' ');
	const overview = /Course Description\s+(.+?)\s+2\.\s*선수학습사항/.exec(fields)?.[1].trim();
	const objectives = /4\.\s*교과목표 Course Objectives\s+(.+?)(?:\s+5\.\s*평가|$)/.exec(fields)?.[1].trim();
	if (!overview || /@|https?:|비밀번호|\d{3,4}-\d{4}/i.test(overview + objectives)) return;
	return { overview, ...(objectives && { objectives }) };
}

export function applyEwhaPlans(catalogs: Record<'ko' | 'en', Catalog>, term: string) {
	const records = ewhaPlans[term];
	if (!records) return;
	for (const [i, course] of catalogs.ko.data.entries()) {
		const item = records[course.code + '-' + course.group];
		if (!item || item.title !== course.title || !course.prof?.includes(item.prof)) continue;
		course.plan = catalogs.en.data[i].plan = item.plan;
	}
}

/** Only the Korean reports that the public page exposes as buttons. Do not keep a viewer URL or session data. */
export async function readEwhaReports(page: any, term: string, courses: Lecture[]) {
	const [year, part] = term.split('_');
	const label = year + '학년도 ' + (part === '1' ? 1 : 2) + '학기 강의계획안';
	const visible = await page.locator('[id$="_14"][id*="grxMain_body_gridrow_"]').all();
	let count = 0;
	for (const cell of visible) {
		const box = await cell.boundingBox();
		if (!box || !await cell.isVisible() || box.y < 0 || box.y + box.height > page.viewportSize().height) continue;
		const row = /_cell_(\d+)_14$/.exec(await cell.getAttribute('id'))?.[1];
		if (!row) continue;
		const value = async (i: number) => (await page.locator('[id$="_cell_' + row + '_' + i + '"]').first().innerText()).trim();
		const key = await value(1) + '-' + await value(2);
		const course = courses.find((l) => l.code + '-' + l.group === key);
		if (!course?.prof?.length) continue;
		const opening = page.waitForEvent('popup', { timeout: 14000 }).catch(() => undefined);
		await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
		const popup = await opening;
		if (!popup) continue;
		try {
			await popup.waitForFunction(() => document.body?.innerText.includes('Course Description'), null, { timeout: 12000 });
			const body: string = await popup.locator('body').innerText();
			const plan = ewhaPlan(body);
			const prof = course.prof[0];
			if (!plan || !body.includes(label) || !body.includes(key) || !body.includes(prof) || !body.includes(course.title)) continue;
			(ewhaPlans[term] ??= {})[key] = { prof, title: course.title, plan };
			count++;
		} catch {
			console.warn('No EUREKA report for ' + key);
		} finally {
			await popup.close();
			await page.waitForTimeout(1000);
		}
	}
	return count;
}
