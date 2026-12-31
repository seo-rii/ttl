import type { CoursePlan } from '../src/lib/core/types.ts';

/** Keep the published teaching fields only. Remove contact details and meeting links
 * even if an instructor also typed them in a topic or a textbook field. */
export function plain(value?: string | null) {
	return (value ?? '').replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
		.replace(/<br\b[^>]*>|<\/(?:p|div|li)>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, ' ')
		.replace(/&(?:nbsp|#160);/gi, ' ').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'")
		.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
		.replace(/&#(x[a-f0-9]+|\d+);/gi, (_, value) => {
			const cp = +value || Number('0' + value);
			return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
		})
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u200b\ufeff]/g, '')
		.split(/\r?\n/).map((s) => s.trim().replace(/\s+/g, ' '))
		.filter((s) => !/(?:[\u0080-\u009f\ufffd]|\S+@[\w.-]+\.\w+|https?:\/\/|www\.|(?:\+82[ -.])?0(?:1[016789]|2|[3-6]\d)[- .]\d{3,4}[- .]\d{4}|01[016789]\d{7,8}|비밀번호|암호:|passcode|meeting id|zoom id|office hours|교수연구실|전화번호|연락처)/i.test(s))
		.join('\n').trim();
}

export function rows(html: string) {
	return [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((row) =>
		[...row[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((cell) => plain(cell[1])));
}

export function weights(pairs: [string, string | number][]) {
	return pairs.flatMap(([name, raw]) => {
		const n = Number(String(raw).replace('%', '').trim());
		return name && n > 0 && n <= 100 && !/^(계|합계|총계|total)$/i.test(name) ? [name + ' ' + n + '%'] : [];
	}).join(' · ');
}

export function week(label: number | string, ...contents: string[]) {
	const text = [...new Set(contents.map((s) => s?.replace(/\s+/g, ' ').trim()).filter(Boolean))].join(' · ');
	return text && label ? label + '주차 · ' + text : '';
}

export function cleanPlan(plan: CoursePlan): CoursePlan | undefined {
	const fields: CoursePlan = {};
	for (const field of ['overview', 'objectives', 'grading', 'textbooks'] as const) {
		const text = plain(plan[field]);
		if (text.length > 1 && !/^[-_.\s]+$|^(?:n\/a|없음|해당\s*없음|미등록|미입력|null|none|조회된 내용이 없습니다\.?)$/i.test(text)) fields[field] = text;
	}
	const weeks = plan.weeks?.map(plain).filter(Boolean);
	if (weeks?.length) fields.weeks = weeks;
	if (Object.keys(fields).length) return fields;
}

/** Accept only the headings and tables of a verified, matching public syllabus. */
export function htmlPlan(id: 'postech' | 'konkuk', html: string): CoursePlan | undefined {
	const sections = new Map<string, string>();
	const heading = id === 'postech' ? 'h4' : 'h1';
	for (const block of html.split(new RegExp('<' + heading + '\\b[^>]*>', 'i')).slice(1)) {
		const [name, body] = block.split('</' + heading + '>');
		if (body) sections.set(plain(name).replace(/^\d+\.\s*/, ''), body);
	}
	const get = (key: string) => sections.get(key) ?? '';
	if (id === 'postech') {
		const field = (key: string) => plain(/<div class="textarea">([\s\S]*?)<\/div>/.exec(get(key))?.[1]);
		const [names, values, note] = rows(get('성적평가'));
		const grading = names && values ? weights(names.map((label, i) => [label, values[i]])) : '';
		return cleanPlan({
			objectives: field('강의목표'),
			grading: [grading, note?.[0] === '비고' && note[1]].filter(Boolean).join('\n'),
			textbooks: rows(get('강의교재')).slice(1).filter(([name]) => name).map((r) => r.slice(0, 4).filter(Boolean).join(', ')).join('\n'),
			weeks: field('강의진도계획').split('\n')
		});
	}
	const info = rows(get('일반사항'));
	const grading = rows(get('평가비율')).slice(1);
	return cleanPlan({
		objectives: info.find(([label]) => label?.includes('강의목표'))?.[1],
		grading: weights(grading.map(([name, score]) => [name?.replace(/비율$/, ''), score])),
		textbooks: rows(get('강의교재')).slice(1).filter((r) => r[2]).map((r) => r.slice(2).filter(Boolean).join(', ')).join('\n'),
		weeks: rows(get('주별강의계획서')).slice(1).filter(([label]) => /^\d+$/.test(label))
			.map(([label, , topic, content]) => week(label, topic, content))
	});
}
