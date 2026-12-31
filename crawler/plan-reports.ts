import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Catalog, CoursePlan, Lecture } from '../src/lib/core/types.ts';
import { cleanPlan, plain } from './plan-text.ts';

/** Keep only the teaching fields of a public report. Instructors sometimes put contacts in free text. */
export function cleanField(value: string) {
	const text = plain(value)
		.replace(/(?:\+82[\s.-]?)?\(?0\d{1,2}\)?[\s.-]?\d{3,4}[\s.-]?\d{4}\b/g, ' ')
		.replace(/\s+/g, ' ').trim();
	return text.length > 1 && !/^(?:없음|해당\s*없음|(?:\(주교재\))?N\/?A|None|[-.·]+)$/i.test(text) ? text : '';
}

export function planFields(fields: Partial<Record<'overview' | 'objectives' | 'textbooks' | 'grading', string>>, weeks?: string[]): CoursePlan | undefined {
	const cleaned = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value && cleanField(value)]));
	return cleanPlan({ ...cleaned, weeks });
}

export const sectionKey = ({ code, group }: Lecture) => code + '-' + group;

/** A cached course list may predate the section reports. Reuse these only for an unchanged section of the same term. */
export function keepReports(school: string, term: string, locale: string, catalog: Catalog) {
	const file = 'static/' + school + '/' + locale + '/result_' + term + '.json';
	if (!existsSync(file)) return;
	const old: Catalog = JSON.parse(readFileSync(file, 'utf8'));
	const sections = new Map(old.data.filter((v) => v.plan).map((v) => [sectionKey(v), v]));
	for (const item of catalog.data) {
		if (item.plan) continue;
		const previous = sections.get(sectionKey(item));
		if (previous?.title === item.title && previous.prof?.join() === item.prof?.join()) item.plan = previous.plan;
	}
}

/** One public print viewer per section can take hours. Save results immediately and resume a bounded batch on the next run. */
export class PlanReports {
	private readonly file: string;
	private readonly plans = new Map<string, { title: string; plan: CoursePlan }>();
	private readonly seen = new Set<string>();
	private remaining: number;

	constructor(school: string, term: string, folder: string) {
		this.file = join(folder, 'plans_' + term + '.jsonl');
		const path = 'static/' + school + '/ko/result_' + term + '.json';
		if (existsSync(path)) {
			const current: Catalog = JSON.parse(readFileSync(path, 'utf8'));
			for (const item of current.data) if (item.plan) this.plans.set(sectionKey(item), { title: item.title, plan: item.plan });
		}
		if (existsSync(this.file)) for (const line of readFileSync(this.file, 'utf8').split('\n').filter(Boolean)) {
			const { key, title, plan } = JSON.parse(line);
			this.plans.set(key, { title, plan });
		}
		this.remaining = Number(process.env.TTL_PLAN_LIMIT ?? 50);
		if (!Number.isSafeInteger(this.remaining) || this.remaining < 0) throw new Error('Invalid TTL_PLAN_LIMIT');
	}

	get pending() { return this.remaining > 0; }

	take(key: string, title: string) {
		if (!this.pending || this.seen.has(key) || this.plans.get(key)?.title === title) return false;
		this.seen.add(key);
		this.remaining--;
		return true;
	}

	save(key: string, title: string, plan: CoursePlan | undefined) {
		if (!plan) return;
		appendFileSync(this.file, JSON.stringify({ key, title, plan }) + '\n');
		this.plans.set(key, { title, plan });
	}

	apply({ ko, en }: { ko: Catalog; en: Catalog }) {
		const translated = new Map(en.data.map((item) => [sectionKey(item), item]));
		for (const item of ko.data) {
			const key = sectionKey(item), other = translated.get(key), saved = this.plans.get(key);
			if (saved?.title !== item.title || !other) continue;
			item.plan = other.plan = saved.plan;
		}
	}
}
