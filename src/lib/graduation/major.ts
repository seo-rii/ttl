import {
	canonical, cohort, departments, mutualCourses, organization,
	type Course, type Department, type Profile, type Requirement, type Translate
} from './model.ts';

interface Group {
	allOf?: string[];
	of?: string[];
	atLeastCourses?: number;
	atLeastCredits?: number;
}

interface Rules {
	requiredCourses?: { allOf?: string[]; allOfTitles?: string[] };
	requiredGroups?: Group[];
	electiveGroups?: Group[];
	otherDepartmentElectives?: {
		options: string[];
		maxCredits?: number;
		chooseAtMostOnePerGroup?: string[][];
		substitutions?: Record<string, string>;
		courseListDifferences?: string[];
	};
}

interface Curriculum extends Rules {
	fromYear: number;
	toYear: number;
	fromTerm?: string;
	toTerm?: string;
	required: number | null;
	elective: number | null;
	research: number | null;
	advanced: number | null;
	electiveWithMinorOrDoubleMajor?: number;
	electiveCreditsByGroup?: Record<string, number>;
	review?: string;
}

interface MajorRules extends Rules {
	cohorts: Curriculum[];
	substitutes?: Record<string, string[]>;
	advancedCourses?: Group;
	advancedOptions?: string[];
	researchCourses: {
		thesis: string;
		included?: Record<string, number>;
		alternatives?: Record<string, number>;
		otherRequirements?: Group;
		alternativeSeminarFromFall2026?: string;
		internationalSeminarAlternative?: string;
	};
	transition?: {
		required: string[];
		elective?: string[];
		requiredMax: number;
		electiveMaxIncludingExcess?: number;
	};
}

const capstones = ['CD.40001', 'CD.40002'];
const coeLimits: Partial<Record<Department, number>> = {
	NQE: 3, CE: 6, BiS: 6, IE: 3, ME: 3, AE: 3, CS: 6, SSE: 3, AX: 6, AIC: 6, AIS: 6, AIF: 6
};
const coeCounts: Partial<Record<Department, number>> = { ID: 1, CBE: 1, MS: 2 };

function review(row: Requirement, text: string) {
	row.review ??= [];
	if (!row.review.includes(text)) row.review.push(text);
}

function isMajorCourse(course: Course) {
	return course.type === '전공필수' || course.type === '전공선택' ||
		(course.type === '전공' && !course.code.includes('.9'));
}

/** An undergraduate major course, or a level-5 course its department opens to undergraduates. */
function isUndergraduateMajor(course: Course) {
	return Number(course.code.split('.')[1]) < 50000 ? isMajorCourse(course) : mutualCourses.has(course.code);
}

function advancedOptions(major: Department, year: number, rules: MajorRules, groups: Group[]) {
	switch (major) {
		case 'CBE':
			return ['CBE.20006', 'CBE.20061', 'CBE.30031', 'CBE.30032', 'CBE.30051',
				year >= 2025 ? 'CBE.20002' : 'CBE.30011'];
		case 'TS':
			return groups.flatMap(group => group.of ?? []);
		default:
			return rules.advancedOptions?.map(canonical);
	}
}

/** Use the curriculum at admission, but the credits and classification at the time of study. */
export function evaluateMajor(profile: Profile, courses: Course[], t: Translate, asSecondary = false): Requirement[] {
	const { major, year, term, path, international } = profile;
	const dept: MajorRules = departments[major];
	const eligibilityYear = ['AIC', 'AIS', 'AX', 'AIF'].includes(major) ? 2025 : major === 'TS' ? 2021 : year;
	const curriculumYear = Math.max(year, eligibilityYear);
	const spec = cohort(dept.cohorts, curriculumYear, term);
	const rules = { ...dept, ...spec };
	const double = path === 'double';
	const row = (id: string, label: string, target?: number | null): Requirement =>
		({ id, label, target: target ?? null, earned: 0, needs: [], used: [] });
	const required = row('required', t('전공필수', 'Required major courses'), spec?.required);
	const elective = row('elective', t('전공선택', 'Major electives'),
		((double || path === 'minor') && spec?.electiveWithMinorOrDoubleMajor) || spec?.elective);
	const research = row('research', t('연구', 'Research'), spec?.research);
	const advanced = row('advanced', t('심화전공', 'Advanced major'), spec?.advanced);
	const result = [required, elective, research];
	if (path === 'advanced') result.push(advanced);
	for (const item of result) {
		if (item.target === null) review(item, t('해당 입학 학기의 적용 기준을 학과에 확인하세요.',
			'Confirm the applicable curriculum for this admission term with the department.'));
	}
	if (!spec || spec.required == null) return result;
	if (curriculumYear !== year) review(required,
		t(curriculumYear + '년 이후 교육과정 적용을 학과에 확인하세요.',
			'Confirm eligibility for the ' + curriculumYear + ' curriculum.'));
	if (spec.review && ['ME', 'MS', 'EE', 'MSB'].includes(major)) {
		review(major === 'EE' ? research : required, t(spec.review,
			'Department guides disagree for this cohort. Confirm the applicable requirements.'));
	}
	const remaining = new Set(courses.filter(c => c.credit > 0));
	const available = (code: string) => [...remaining].find(c => c.code === canonical(code));
	function assign(item: Requirement, course: Course, amount = course.credit) {
		if (!remaining.delete(course)) return;
		item.used.push(course);
		item.earned += amount;
	}
	function one(item: Requirement, code: string, alternatives: string[] = []) {
		const options = [code, ...alternatives].map(canonical);
		const match = options.map(available).find(c => c !== undefined);
		if (match) assign(item, match);
		else item.needs.push({ label: options[0], options });
	}
	function group(item: Requirement, condition: Group, label: string) {
		for (const code of condition.allOf ?? []) one(item, code);
		const options = condition.of?.map(canonical);
		if (!options) return;
		const byCredit = condition.atLeastCredits !== undefined;
		let missing = condition.atLeastCredits ?? condition.atLeastCourses ?? 1;
		const unmet = [];
		for (const code of options) {
			if (missing <= 0) return;
			const match = available(code);
			if (match) {
				assign(item, match);
				missing -= byCredit ? match.credit : 1;
			} else if (!courses.some(c => c.code === code && c.credit > 0)) unmet.push(code);
		}
		if (missing > 0) item.needs.push({
			label: label + ' ' + (byCredit ? t(missing + '학점', missing + ' credit(s)') :
				t(missing + '과목', missing + ' course(s)')),
			options: unmet
		});
	}

	// The historical course-list spelling can differ from that in the current catalog.
	const substitute: Record<string, string[]> = { ...dept.substitutes };
	if (major === 'AE') substitute['AE.21000'] = ['ME.20011'];
	if (major === 'CBE') substitute['CBE.20021'] = ['CBE.30022'];
	if (major === 'ME') substitute['ME.40000'] = [capstones[0]];
	if (major === 'MSB') {
		for (const [old, replacements] of Object.entries(dept.substitutes ?? {})) {
			for (const code of replacements) (substitute[code] ??= []).push(canonical(old));
		}
	}
	const fixed = rules.requiredCourses?.allOf ?? [];
	if (major === 'CE' && year >= 2013 && year < 2021) {
		// From 2022 the newer CE courses can also satisfy the older curriculum.
		const modern = (dept.requiredCourses?.allOf ?? []).filter(code => {
			const taken = available(code);
			return !taken || taken.semester >= '2022_1';
		});
		group(required, { of: [...fixed, ...modern], atLeastCourses: fixed.length },
			t('신·구 전필 중', 'From the current or former required list'));
		if (required.used.some(c => modern.includes(c.code))) review(required,
			t('신·구 전필의 재수강 및 대체 관계를 확인하세요.',
				'Verify equivalence of the old and new required courses.'));
	} else {
		for (const code of fixed) one(required, code, substitute[canonical(code)]);
		if (major === 'AX' && required.needs.some(n => ['AX.40001', 'AX.40002'].includes(n.label))) review(required,
			t('AX 리빙랩 I·II는 2028년부터 열립니다.', 'AX Living Lab I and II are offered from 2028.'));
	}
	if (rules.requiredCourses?.allOfTitles) {
		const normalize = (title: string) => title.normalize('NFKC').replaceAll(/\s/g, '');
		for (const title of rules.requiredCourses.allOfTitles) {
			const match = [...remaining].find(c => organization(c) === major && normalize(c.title) === normalize(title));
			if (match) assign(required, match);
			else required.needs.push({ label: title });
		}
		review(required, t('구 요람의 과목명으로 대조했습니다. 과목 번호 및 대체 이력을 확인하세요.',
			'These requirements use legacy titles. Verify their codes and replacements.'));
	}
	const requiredGroups = rules.requiredGroups ?? [];
	for (const [i, condition] of requiredGroups.entries()) {
		// AI college transition uses the semester taken, independently of admission year.
		const transition = i === 0 ? dept.transition : undefined;
		const extra = transition?.required.filter(code => {
			const course = available(code);
			return course && course.semester <= '2026_1' && course.credit <= transition.requiredMax;
		}) ?? [];
		group(required, { ...condition, of: [...(condition.of ?? []), ...extra] },
			t('전필 선택군 ' + (i + 1), 'Required group ' + (i + 1)));
	}
	if (!rules.requiredCourses && !requiredGroups.length && spec.required > 0) {
		for (const c of remaining) {
			if (organization(c) === major && c.type === '전공필수') assign(required, c);
		}
		review(required, t('당시 전필 목록을 확인해야 합니다. 수강 학기 전필 분류만 합산했습니다.',
			'Verify the historical required list. Only courses classified as required in the term taken are counted.'));
	}

	// Research is allocated before electives so a thesis substitute earns credit only once.
	const researchRules = dept.researchCourses;
	const waived = double && major !== 'MSB';
	if (waived) research.target = major === 'SSE' ? 1 : 0;
	else if (major === 'IE' && international) research.target = 3;

	function researchCredits(codes: string[], needed: number, label: string) {
		const terms = new Set<string>();
		for (const code of codes.map(canonical)) {
			for (const course of remaining) {
				if (course.code !== code || needed <= 0) continue;
				const perTerm = code === 'BCS.91100';
				if (perTerm && terms.has(course.semester)) continue;
				terms.add(course.semester);
				const earned = Math.min(needed, course.credit, perTerm ? 1 : Infinity);
				assign(research, course, earned);
				needed -= earned;
			}
		}
		if (needed > 0) research.needs.push({
			label: label + ' ' + t(needed + '학점', needed + ' credit(s)'), options: codes.map(canonical)
		});
	}
	if (!waived) {
		const thesis = canonical(researchRules.thesis);
		const replacements = major === 'CE' && year < 2021 ? [] : Object.keys(researchRules.alternatives ?? {});
		if (['CH', 'AE', 'MS', 'CBE', 'IE'].includes(major)) replacements.push(...capstones);
		if (major === 'ME') replacements.push(capstones[1]);
		if (major === 'MAS' && !available(thesis)) {
			for (const [code, limit] of Object.entries(researchRules.alternatives ?? {})) {
				const course = available(code);
				if (course) assign(research, course, Math.min(limit, course.credit));
			}
			if (research.earned < 3) research.needs.push({
				label: t('졸업연구 또는 현대수학의 이해 2학점과 개별연구 1학점',
					'Thesis or Understanding Modern Mathematics (2) plus individual study (1)'),
				options: [thesis, ...replacements.filter(code => !research.used.some(c => c.code === code))]
			});
		} else {
			researchCredits([thesis, ...replacements], 3, t('졸업연구', 'Thesis'));
		}
		if (research.used.some(c => c.code !== thesis)) review(research,
			t('졸업연구 대체 승인과 실제 인정 구분을 확인하세요.', 'Verify approval and classification of the thesis substitution.'));
		if (research.earned < 3 && courses.some(c => c.code === 'URP.91000' ||
			c.type === '인턴십' || c.type === '현장실습및연구' || (major === 'EE' && capstones.includes(c.code)))) {
			review(research, t('URP(B)·실습·인턴십·캡스톤 등의 졸업연구 대체는 학과 승인이 필요합니다.',
				'Check approval before counting a URP B, practicum, internship or capstone as the thesis.'));
		}
		if (major === 'BS') review(research, t('개별연구 1학점과 세미나 이수 조건을 학과에 확인하세요.',
			'Confirm the individual study and seminar requirements with the department.'));
	}
	if (!waived || major === 'SSE') {
		for (const [code, amount] of Object.entries(researchRules.included ?? {})) {
			if (major === 'IE' && international) continue;
			const options = [code];
			if (spec.fromTerm === 'fall' && researchRules.alternativeSeminarFromFall2026) {
				options.push(researchRules.alternativeSeminarFromFall2026);
			}
			if (international && researchRules.internationalSeminarAlternative) {
				options.push(researchRules.internationalSeminarAlternative);
			}
			researchCredits(options, amount, canonical(code));
		}
	}
	if (major === 'BCS' && !waived && courses.some(c => c.type === '세미나' && organization(c) !== major)) {
		review(research, t('본과 세미나 2학점 이상 이수 시 승인된 타과 세미나 2학점까지 대체 가능합니다.',
			'Up to two approved external seminar credits can supplement two or more BCS seminar credits.'));
	}
	if (major === 'SSE') {
		if (!waived) {
			let needed = 2;
			for (const c of remaining) {
				if (!needed) break;
				if (!['SS.94000', 'SS.91100'].includes(c.code)) continue;
				const recognized = Math.min(needed, c.credit);
				assign(research, c, recognized);
				needed -= recognized;
			}
		}
		review(research, t('삼성전자 대여장학생의 SS.94000 2학점 및 복수전공 시 잔여 연구학점을 확인하세요.',
			'Verify SS.94000 (2 credits) for Samsung scholars and the research minimum for double majors.'));
	}
	if (major === 'MSB' && double) review(research, t('복수전공 의무와 별도로 연구 4학점 적용 여부를 확인하세요.',
		'Check the 4-credit research requirement even with a mandatory double major.'));
	for (const code of researchRules.otherRequirements?.allOf ?? []) {
		// Chemistry requires attendance separately. The credits belong to the elective pool.
		if (!available(code)) research.needs.push({ label: code, options: [canonical(code)] });
	}

	const groups = rules.electiveGroups ?? [];
	for (const [i, condition] of groups.entries()) {
		group(elective, condition, major === 'CS' ? t('캡스톤', 'Capstone') :
			t('전선 선택군 ' + (i + 1), 'Elective group ' + (i + 1)));
	}
	if (spec.electiveCreditsByGroup) {
		const totals = Object.entries(spec.electiveCreditsByGroup).map(([key, value]) => key + ' ' + value).join(' / ');
		review(elective, t('전선 그룹별 최소 학점과 I군 5과목 이수를 확인하세요. ', 'Verify five group I courses and group minima. ') + totals);
	}
	const advancedList = advancedOptions(major, year, dept, requiredGroups);
	const pursuingAdvanced = path === 'advanced' && advanced.target !== null;
	if (pursuingAdvanced) {
		for (const code of dept.advancedCourses?.allOf ?? []) {
			if (elective.used.some(c => c.code === canonical(code))) continue;
			if (groups.some(g => g.allOf?.includes(code))) continue;
			one(advanced, code);
		}
		if (major === 'ID' && year >= 2021) review(advanced,
			t('ID409·414는 전선에 한 번만 반영했습니다. 심화 배정을 확인하세요.',
				'ID409 and ID414 count once as electives. Check their advanced allocation.'));
		if (major === 'ME' && year < 2024) {
			for (const code of groups[0]?.of ?? []) {
				if (!elective.used.some(c => c.code === code) && !available(code)) {
					advanced.needs.push({ label: code, options: [code] });
				}
			}
		}
	}

	// Keep electives with restrictions out of the general pool until their caps are applied.
	const external = rules.otherDepartmentElectives;
	const externalOptions = new Set(external?.options);
	const exclusive = external?.chooseAtMostOnePerGroup?.map(pair => new Set(pair)) ?? [];
	for (const [original, replacement] of Object.entries(external?.substitutions ?? {})) {
		const pair = exclusive.find(set => set.has(original));
		if (pair) pair.add(replacement);
		else if (externalOptions.has(original)) exclusive.push(new Set([original, replacement]));
	}
	const allowedExcess = [
		...(groups.flatMap(g => g.of ?? [])),
		...(major === 'TS' || major === 'SSE' || major === 'AIS' || major === 'AIC' ||
			(major === 'EE' && year >= 2018) ? requiredGroups.flatMap(g => g.of ?? []) : []),
		...(major === 'MAS' ? ['MAS.20050'] : []),
		...(major === 'BS' && year < 2024 ? ['BS.20023'] : []),
		...(major === 'CBE' ? [year >= 2025 ? 'CBE.20002' : 'CBE.30011'] : []),
		...(major === 'MS' && year < 2026 ? ['MS.20016', 'MS.30060'] : []),
		...(major === 'NQE' && year < 2026 ? ['NQE.30005'] : [])
	].map(canonical);
	const candidates: Course[] = [];
	const totals = new Map<string, number>();
	function limited(c: Course, key: string, max: number, maxCourses = Infinity) {
		const credit = totals.get(key) ?? 0;
		const count = totals.get(key + '#') ?? 0;
		if (credit >= max || count >= maxCourses) return;
		const recognized = Math.min(max - credit, c.credit);
		totals.set(key, credit + recognized);
		totals.set(key + '#', count + 1);
		assign(elective, c, recognized);
		if (recognized < c.credit) review(elective, t('상한에 걸친 과목의 부분 학점 인정을 확인하세요.',
			'Check recognition of partial credits for courses exceeding a limit.'));
	}
	const crossDeptReview = t('타 학과 과목의 전공선택 승인 및 수강 학기별 인정 범위를 확인하세요.',
		'Confirm approval and term-specific limits for courses from other departments.');
	const duplicatePairs = [
		...(major === 'CS' ? Object.entries(departments.CS.retakeFromFall2026) : []),
		...(major === 'CBE' ? [['CBE.20021', 'CBE.30022'], ['CBE.30003', 'CBE.20008']] : []),
		...(major === 'ME' ? [['ME.20005', 'ME.30003']] : [])
	];
	const excluded = new Set<string>();
	for (const [old, replacement] of duplicatePairs) {
		const newer = courses.find(c => c.code === replacement);
		if (!newer || !courses.some(c => c.code === old)) continue;
		if (major === 'CS' && newer.semester < '2026_3') continue;
		excluded.add(available(old) && !available(replacement) ? old : replacement);
		review(elective, t('재수강·대체 관계와 실제 인정 과목을 확인하세요. ',
			'Check the retake and which course was credited. ') + old + ' / ' + replacement);
	}
	for (const c of remaining) {
		const { code, semester } = c;
		if (excluded.has(code)) continue;
		const home = organization(c) === major;
		const otherMajor = isMajorCourse(c) && !home;
		if (capstones.includes(code)) {
			if (['BiS', 'CE', 'NQE', 'ID', 'CH', 'AE', 'MS', 'EE', 'CS', 'MSB'].includes(major) ||
				(major === 'ME' && code === capstones[1])) {
				limited(c, 'CD', ['CS', 'MSB'].includes(major) ? 3 : 6, major === 'CS' ? 1 : 2);
			}
		} else if ((code.startsWith('CoE.') && (major !== 'AE' || code === 'CoE.49901')) ||
			(major === 'CS' && code === 'CS.49900' && semester >= '2023_3')) {
			const websiteOnly = ['AIC', 'AIS', 'AIF'].includes(major);
			// The College of AI accepts only major electives, and these three only for the home major.
			if ((major === 'AX' || websiteOnly) && (c.type !== '전공선택' || (websiteOnly && asSecondary))) continue;
			if (major === 'CS' && semester < '2023_3') review(elective, crossDeptReview);
			else if (coeLimits[major] || coeCounts[major]) limited(c, 'CoE', coeLimits[major] ?? Infinity, coeCounts[major]);
			if (websiteOnly) review(elective,
				t('CoE 전공선택을 6학점까지 인정하는 것은 학과 홈페이지 기준이며 2026 학사요람에는 없습니다. 학과에 확인하세요.',
					'Up to 6 credits of CoE electives count under the department website, not the 2026 bulletin. Check with the department.'));
		} else if ((major === 'CH' && ['CH.91101', 'CH.93000', 'CH.91100'].includes(code)) ||
			(['CS', 'AIC', 'AIS', 'AX', 'AIF'].includes(major) && code.endsWith('.91100')) ||
			((major === 'EE' || major === 'SSE') && home && code.endsWith('.91100'))) {
			limited(c, 'independent', 4);
		} else if (major === 'SSE' && code === 'URP.91100') {
			review(elective, t('URP 지도교수의 본과 소속을 확인하세요.', 'Verify the department of the URP advisor.'));
		} else if (external?.courseListDifferences?.includes(code) || (major === 'MAS' && code === 'BiS.40026')) {
			review(elective, crossDeptReview);
		} else if (externalOptions.has(code) || exclusive.some(set => set.has(code))) {
			const pair = exclusive.find(set => set.has(code));
			if (pair && elective.used.some(course => pair.has(course.code))) continue;
			limited(c, 'external', external?.maxCredits ?? Infinity);
			review(elective, crossDeptReview);
		} else if (major === 'BS' && code === 'BiS.22005' && semester <= '2014_3' && !courses.some(x => x.code === 'BS.40053')) {
			assign(elective, c);
		} else if (major === 'AIC' && code.startsWith('CS.') &&
			(isUndergraduateMajor(c) || (semester <= '2026_1' &&
				(dept.transition?.required.includes(code) || dept.transition?.elective?.includes(code))))) {
			limited(c, 'CS', dept.transition?.electiveMaxIncludingExcess ?? 12);
		} else if (major === 'AIS' && code.startsWith('EE.') && isUndergraduateMajor(c)) {
			if (semester <= '2026_1' && dept.transition?.required.includes(code)) {
				if ((totals.get('transition') ?? 0) + c.credit > 12) review(elective, crossDeptReview);
				limited(c, 'transition', 12);
			} else assign(elective, c);
		} else if (major === 'SSE' && code.startsWith('EE.') && (c.type === '전공선택' || allowedExcess.includes(code))) {
			assign(elective, c);
		} else if (major === 'AIF' && /^(AIC|AIS|AX)\./.test(code) && isUndergraduateMajor(c)) {
			limited(c, 'AI', 12);
		} else if (major === 'AIF' && /^(CTP|DHS|FSM|IP|STP|GCT|HSS)\./.test(code) && isUndergraduateMajor(c)) {
			// The College of Liberal Arts and Convergence Science.
			limited(c, 'liberalArts', 6);
		} else if (major === 'BCS' && otherMajor && /^(PH|MAS|CH|BS|ME|AE|CE|EE|CS|BiS|CBE|ID|IE|MS|NQE|SS)\./.test(code)) {
			limited(c, 'external', 15);
			review(elective, crossDeptReview);
		} else if (allowedExcess.includes(code) || (home && (c.type === '전공선택' ||
			(major === 'ME' && year >= 2022 && c.type === '전공필수')))) {
			candidates.push(c);
		} else if ((home && (isMajorCourse(c) || code.match(/\.5\d{4}$/))) ||
			(major === 'CS' && code.startsWith('IS.5')) ||
			(otherMajor && (major === 'TS' || major === 'IE' || (major === 'ME' && year <= 2020) ||
				(major === 'CE' && year < 2023) || (major === 'MAS' && year < 2023)))) {
			review(elective, t('전필 초과분·타과 과목·대학원 과목 중 인정 가능한 전선이 있는지 확인하세요.',
				'Check eligibility of excess requirements, external courses or graduate courses.'));
		}
	}

	// Satisfy the ordinary elective minimum first, using courses ineligible for advanced credit first.
	function canAdvance(c: Course) {
		if (!pursuingAdvanced || organization(c) !== major) return false;
		if (advancedList) return advancedList.includes(c.code);
		if (major === 'CS' || major === 'AIC' || major === 'BiS') return Number(c.code.split('.')[1]) >= 30000;
		if (major === 'BCS') return Number(c.code.split('.')[1]) >= 20000;
		return true;
	}
	for (const c of candidates) {
		if (!canAdvance(c)) assign(elective, c);
	}
	for (const c of candidates) {
		if (!remaining.has(c)) continue;
		const useAdvanced = elective.earned >= (elective.target ?? Infinity) && advanced.earned < (advanced.target ?? 0);
		assign(useAdvanced ? advanced : elective, c);
	}
	if (major === 'AX' && elective.target !== null && elective.earned < elective.target) review(elective,
		t('타 학과 전공은 멘토교수와 논의해 승인받으면 전공선택으로 인정됩니다. 자동으로 더하지 않았습니다.',
			'Major courses from other departments can count as electives once discussed with your mentor professor and approved. They are not added automatically.'));
	if (advancedList && pursuingAdvanced && advanced.target !== null && advanced.earned < advanced.target) {
		const options = advancedList.filter(code => !courses.some(c => c.code === code));
		const missing = advanced.target - advanced.earned;
		advanced.needs.push({
			label: t('심화 지정과목 ' + missing + '학점', missing + ' credits from designated advanced courses'),
			options
		});
		if (major === 'AE') review(advanced, t('500단위 상호인정 과목의 심화 학점 적용을 확인하세요.',
			'Check advanced credit for approved 500-level courses.'));
	}
	return result;
}
