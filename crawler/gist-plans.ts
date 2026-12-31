import { playwright } from './browser.ts';
import { planFields, sectionKey, type PlanReports } from './plan-reports.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Catalog } from '../src/lib/core/types.ts';

const labels = ['', '1학기', '여름학기', '2학기', '겨울학기'];
const termPage = 'https://zeus.gist.ac.kr/sys/lecture/lecture_open.do';

/** The CLIP viewer uses an SVG text element for each printed glyph, including the section identifier. */
export function gistPlan(text: string) {
	// Numbered bibliography entries share the [digits] shape of ZEUS staff IDs.
	text = text.replace(/\[\d{4,}\]/g, '').replace(/\[(\d{1,3})\]/g, ' ($1) ');
	const overview = /Course Outline(.*?)Prerequisite/s.exec(text)?.[1];
	const textbooks = /Textbook(?:&amp;|&)References(.*?)Lecturemethod/s.exec(text)?.[1];
	const grading = /Grading(.*?)Etcetera/s.exec(text)?.[1];
	const schedule = text.split('Weekly Course ScheduleWeekDescriptionRemarks*On-line/Off-line')[1] ?? '';
	const weeks: string[] = [];
	for (const [, label, topic] of schedule.matchAll(/(\d{1,2}(?:st|nd|rd|th))\s+(.*?)(?=\d{1,2}(?:st|nd|rd|th)\s+|$)/gs)) {
		if (parseInt(label) !== weeks.length + 1) break;
		const title = topic.replace(/(?:On-line\/Off-line|Off-line|On-line|오프라인|온라인)$/, '').trim();
		if (title) weeks.push(label + ' · ' + title);
	}
	return planFields({ overview, textbooks, grading }, weeks);
}

export function readSvg(html: string, key: string) {
	const text = [...html.matchAll(/<text\b[^>]*>(.*?)<\/text>/gs)].map((m) => m[1]).join('');
	if (!text.includes('Course No.' + key + 'Hrs:')) return;
	return gistPlan(text);
}

/** The ZEUS grid reuses row elements after a scroll. Read their current section keys each time. */
export async function readGistPlans(page: any, term: string, ko: Catalog, reports: PlanReports) {
	const { year, term: part } = parseTermKey(term);
	const sections = new Map(ko.data.map((v) => [sectionKey(v), v.title]));
	await page.goto(termPage, { waitUntil: 'networkidle', timeout: 90_000 });
	const frame = page.frames().find((f: any) => f.url().includes('/QuickView.html'));
	if (!frame) throw new Error('Missing GIST course grid');
	const choose = async (id: string, name: string) => {
		const combo = frame.locator('[id$="divSearch_' + id + '"]');
		await combo.waitFor();
		await combo.click({ position: { x: (await combo.boundingBox()).width - 9, y: 9 } });
		await frame.getByText(name, { exact: true }).last().click();
	};
	const input = frame.locator('[id$="divSearch_edtYy_input"]');
	if (await input.inputValue() !== String(year)) {
		await input.fill(String(year));
		await input.press('Tab');
	}
	if (await frame.locator('[id$="divSearch_cbbShtmCd_comboedit_input"]').inputValue() !== labels[part]) {
		await choose('cbbShtmCd', labels[part]);
	}
	if (await input.inputValue() !== String(year) ||
		await frame.locator('[id$="divSearch_cbbShtmCd_comboedit_input"]').inputValue() !== labels[part]) return;

	for (const college of ['GIST대학', '대학원']) {
		if (!reports.pending) break;
		await choose('cbbUnivClsfCd', college);
		const response = page.waitForResponse((r: any) => r.url().endsWith('/uls/ulsOpenListQ/select.do'));
		await frame.getByText('조회', { exact: true }).click();
		await (await response).finished();
		await page.waitForTimeout(600);
		const scroll = frame.locator('[id$="grxMain_hscrollbar"]');
		if (await scroll.isVisible()) await scroll.click({ position: { x: (await scroll.boundingBox()).width - 30, y: 4 } });
		const box = await frame.locator('[id$="grxMain_body"]').boundingBox();
		const seen = new Set<string>();
		while (box && reports.pending) {
			await page.waitForTimeout(500);
			const rows = await frame.getByText('view', { exact: true }).evaluateAll((buttons: HTMLElement[]) => buttons.map((e) => {
				const row = e.closest<HTMLElement>('[id*="gridrow_"][id$="_inner"]');
				return { id: e.parentElement?.id, key: row?.innerText.match(/[A-Z]{2,4}\d{4}-\d{2}/)?.[0] };
			}));
			const before = seen.size;
			for (const { id, key } of rows) {
				if (!id || !key || seen.has(key) || !reports.pending) continue;
				const trigger = frame.locator('#' + id), rect = await trigger.boundingBox();
				if (!rect || rect.y < box.y || rect.y + rect.height > box.y + box.height) continue;
				seen.add(key);
				const title = sections.get(key);
				if (!title || !reports.take(key, title)) continue;
				const answer = page.waitForResponse(async (r: any) =>
					r.url().endsWith('/ClipReport4/Clip.jsp') && (await r.text()).includes('<svg'), { timeout: 20_000 }).catch(() => null);
				await trigger.click();
				const result = await answer;
				if (result) reports.save(key, title, readSvg(await result.text(), key));
				const close = frame.locator('[id*="_popup_"][id$="_titlebar_closebutton"]:visible').last();
				if (await close.count()) await close.click();
				await page.waitForTimeout(500);
			}
			if (seen.size === before) break;
			await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
			await page.mouse.wheel(0, 420);
		}
	}
}

export async function downloadGistPlans(term: string, ko: Catalog, reports: PlanReports) {
	// Use Chromium's native connection for ZEUS, which Node's HTTP parser cannot always read.
	const browser = await playwright().chromium.launch();
	try {
		const page = await browser.newPage({ locale: 'ko-KR', viewport: { width: 1480, height: 1100 } });
		await readGistPlans(page, term, ko, reports);
	} finally {
		await browser.close();
	}
}
