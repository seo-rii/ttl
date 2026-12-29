import { courseKey, specialTopic } from './catalog.ts';
import { evaluateCommon } from './common.ts';
import { evaluateMajor } from './major.ts';
import { evaluateProgram } from './programs.ts';
import { canonical, cohort, common, credits, departments, organization, type Course, type Profile, type Requirement, type Translate } from './model.ts';

export const defaultProfile: Profile = {
	year: 2023, term: 1, major: 'CS', path: 'undecided', secondary: 'EE', international: false, talent: false
};

export function outstanding(row: Requirement) {
	return row.target !== null && (row.earned < row.target || row.needs.length > 0);
}

function recognized(courses: Course[], double: boolean, review: string[], t: Translate) {
	// Process the most recent attempt first, independently of selection order.
	const unique = new Map<string, Course>();
	for (const c of [...courses].sort((a, b) => b.semester.localeCompare(a.semester) || a.code.localeCompare(b.code))) {
		const key = courseKey(c);
		if (!unique.has(key)) unique.set(key, { ...c, code: canonical(c.code) });
	}
	if (unique.size < courses.length) review.push(t('재수강은 최근 이수 기록만 반영했습니다.', 'Only the latest attempt is counted.'));
	for (const combined of common.basic.combinedPhysicsFromSpring2019) {
		const record = unique.get(combined.code);
		if (record && record.semester >= '2019_1') {
			for (const code of combined.covers) {
				if (unique.delete(code)) review.push(t('통합 물리학과 중복되어 제외했습니다. ', 'Already covered by integrated physics. ') + code);
			}
		}
	}
	const recognized: Course[] = [];
	let topics = 0;
	let urp = 0;
	const perDepartment = new Map<string, number>();
	for (const c of [...unique.values()].reverse()) {
		if (specialTopic(c.code)) {
			const org = c.code.split('.')[0];
			const current = perDepartment.get(org) ?? 0;
			c.credit = Math.min(c.credit, 12 - current, (double ? 15 : 12) - topics);
			topics += c.credit;
			perDepartment.set(org, current + c.credit);
			if (!c.credit) continue;
		}
		if (c.code.startsWith('URP.') && ++urp > 2) continue;
		recognized.push(c);
	}
	if (urp > 2) review.push(t('URP는 처음 두 번만 반영했습니다.', 'Only the first two URP courses count.'));
	if (topics) review.push(t('특강은 학과별 12학점, 통산 ' + (double ? 15 : 12) + '학점까지 반영했습니다. 부제와 제외 대상 학사조직을 확인하세요.',
		'Special topics capped at 12 credits per department and ' + (double ? 15 : 12) + ' overall. Verify subtitles and exemptions.'));
	if (courses.some(c => /^(INT|SUK)\./.test(c.code) || c.type === '선택(석/박사)' || /\.[5-8]\d{4}$/.test(c.code))) {
		review.push(t('실습·인턴십과 대학원 과목은 학사 졸업에 인정된 학점만 입력하세요.', 'Include only approved undergraduate credits for internships, practica and graduate courses.'));
	}
	return recognized;
}

function otherChecks({ year, term, major, international }: Profile, t: Translate) {
	const { toeic, toeflIbt, newToefl, newTeps, ielts } = common.englishGraduation.minimum;
	const checks = [major === 'TS'
		? t('융합인재학부 P 학점 인정 내역', 'Pass credits in the School of Transdisciplinary Studies')
		: t('전체 평점평균 2.0 / 4.3 이상', 'Cumulative GPA of at least 2.0 / 4.3'),
		t('졸업 영어 한 가지 충족 또는 면제 승인', 'One English proficiency score or exemption') +
			' (TOEIC ' + toeic + ', TOEFL iBT ' + toeflIbt + ', New TOEFL ' + newToefl + ', New TEPS ' + newTeps + ', IELTS ' + ielts + ')'];
	if (year >= 2018) {
		checks.push(t('윤리 및 안전 각 영역 80점 이상' + (year >= 2022 ? ' (연구기술보안 포함)' : ''),
			'At least 80 in each Ethics and Safety module' + (year >= 2022 ? ' including research security' : '')));
	}
	if (international && year >= 2013) checks.push(t('TOPIK 2급 이상', 'TOPIK level 2 or higher'));
	if (international && (year > 2019 || (year === 2019 && term === 3))) {
		checks.push(year >= 2025 ? t('한국어 캠프 수료', 'Korean camp completion')
			: t('한국어 3 수강 전 겨울 캠프 또는 TOPIK 1급 이상', 'Winter camp or TOPIK level 1 before Korean 3'));
	}
	return checks;
}

function available(courses: Course[], rows: Requirement[]) {
	const used = new Set(rows.flatMap(row => row.used));
	return courses.filter(c => !used.has(c));
}

export function programKey(profile: Profile) {
	if (profile.path === 'undecided' || profile.path === 'advanced') return '';
	const program = profile.path === 'minor' ? profile.minorProgram ?? profile.secondary
		: profile.path === 'double' ? profile.secondary : '';
	return [profile.major, profile.path, program].join('/');
}

export function canPreferProgram(profile: Profile, course: Course, t: Translate) {
	if (!programKey(profile) || !course.credit) return false;
	if (!(course.type.startsWith('인문사회선택') || course.type === '기초선택'
		|| (course.type === '전공선택' && organization(course) === profile.major))) return false;
	return evaluateProgram(profile, [course], t).some(row => row.used.includes(course));
}

export type Report = ReturnType<typeof simulate>;

export function simulate(input: Profile, selected: Course[], t: Translate) {
	const review: string[] = [];
	const profile = { ...input };
	if (profile.year < 2016 && (profile.path === 'advanced' || profile.path === 'flexible')) {
		profile.year = 2016;
		review.push(t('심화·자유융합 신청에 따라 2016학번 기준을 적용했습니다.', 'The selected program switches the curriculum to 2016.'));
	}
	const { year, term, major, secondary, path } = profile;
	const rule = cohort(common.cohorts, year, term);
	const second = path === 'double' || path === 'minor';
	if (second && !profile.minorProgram && (secondary === major || secondary === 'SSE')) profile.path = 'undecided';
	const needsDouble = profile.path !== 'double' && (major === 'MSB' || major === 'AIF');
	const needsProgram = profile.path === 'undecided' && !!rule?.additionalMajorRequired;
	if (needsProgram) {
		review.push(t('추가전공을 하나 이상 선택해야 합니다.', 'Select at least one additional program.'));
	}
	if (needsDouble) {
		review.push(major === 'MSB'
			? t('기술경영학부는 이공계 복수전공이 필요합니다. 복수학위 예외를 확인하세요.', 'MSB requires a STEM double major. Check dual-degree exceptions.')
			: t('AI미래학과는 복수전공이 필요합니다.', 'AI Futures requires a double major.'));
	}
	if (major === 'AX' || (second && !profile.minorProgram && secondary === 'AX')) {
		review.push(t('AX학과 요건은 아직 2026 학사요람에 없어 학과 홈페이지 기준으로 계산했습니다. 신청 전에 학과에 확인하세요.',
			'AX is not in the 2026 bulletin yet, so its requirements come from the department website. Confirm them with the department.'));
	}
	const courses = recognized(selected, profile.path === 'double', review, t);
	const key = programKey(profile);
	const preferred = courses.filter(c => key && c.preferredProgram === key && canPreferProgram(profile, c, t));
	const automatic = courses.filter(c => !preferred.includes(c));
	const { rows, totalTarget, convertedCredits, review: notes } = evaluateCommon(profile, automatic, t);
	review.push(...notes);
	const remaining = available(automatic, rows);
	let primary = evaluateMajor(profile, remaining, t);
	// Reserve external electives for the selected program if it actually accepts them.
	// Required courses and research keep priority. Re-evaluate so caps and choice
	// groups are applied to the remaining candidates, not just subtracted from totals.
	const external = primary.find(row => row.id === 'elective')!.used.filter(c => organization(c) !== major);
	if (external.length && path !== 'undecided' && path !== 'advanced') {
		const candidates = [...preferred, ...available(remaining, primary), ...external];
		const accepted = evaluateProgram(profile, candidates, t).flatMap(row => row.used);
		const reserved = external.filter(c => accepted.includes(c));
		if (reserved.length) primary = evaluateMajor(profile, remaining.filter(c => !reserved.includes(c)), t);
	}
	rows.push(...primary);
	const program = evaluateProgram(profile, [...preferred, ...available(remaining, primary)], t);
	for (const course of preferred) {
		if (program.some(row => row.used.includes(course))) continue;
		review.push(course.code + t('은 추가전공 한도 또는 선택군 제한 때문에 총학점에만 반영했습니다.',
			' is counted only in the total due to program limits.'));
	}
	rows.push(...program);
	if (second && !profile.minorProgram && (year < 2016 || path === 'double')) {
		const maximum = year < 2016 ? common.degree.doubleMajor.maxSharedMajorCreditsUnderOldRules
			: common.degree.doubleMajor.maxSharedMajorCreditsFrom2016;
		review.push(t('전공 간 중복 인정을 자동 적용하지 않았습니다. 지정 과목의 승인 범위는 최대 ' + maximum + '학점입니다.',
			'Shared courses need approval. Up to ' + maximum + ' credits may qualify and are counted only once here.'));
	}
	const total = credits(courses) + convertedCredits;
	return {
		total, totalTarget, convertedCredits, baseTarget: rule?.totalCredits, remaining: Math.max(0, totalTarget - total),
		/** What the degree asks for beside the main major while the profile has no such thing: a double major, or any program. */
		missingProgram: needsDouble ? 'double' as const : needsProgram ? 'any' as const : undefined,
		rows, unassigned: available(courses, rows).filter(c => c.credit > 0),
		review, checks: otherChecks(profile, t), source: departments[major].requirements.url
	};
}
