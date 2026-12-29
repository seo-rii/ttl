/** The numbers of courses on OTL, which its addresses need. */
import { retry } from './retry.ts';

const API = 'https://otl.sparcs.org/api/v2/courses';
const PAGE = 1000;
const TIMEOUT = 30_000;
/** The site can be built without OTL, so this does not wait as long as for KAIST. */
const WAITS = [2_000, 4_000];

interface Page {
	courses: { id: number; code: string }[];
	totalCount: number;
}

/** Returns the number of each course, by the code OTL has for it: the current one, or the former one if it has no other. */
export async function fetchOtlNumbers(waits = WAITS): Promise<Record<string, number>> {
	const numbers: Record<string, number> = {};
	for (let offset = 0, total = 1; offset < total; offset += PAGE) {
		const page = await retry(`OTL ${offset}`, async (): Promise<Page> => {
			const response = await fetch(`${API}?${new URLSearchParams({ order: 'code', limit: String(PAGE), offset: String(offset) })}`, { signal: AbortSignal.timeout(TIMEOUT) });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const answer = await response.json();
			if (!answer.courses?.length) throw new Error('no courses');
			return answer;
		}, waits);
		for (const { id, code } of page.courses) numbers[code] = id;
		total = page.totalCount;
	}
	return numbers;
}
