import { evaluateMinor } from './minors.ts';
import { evaluateMajor } from './major.ts';
import { canonical, cohort, common, credits, departments, organization, type Course, type Profile, type Requirement, type Translate } from './model.ts';

const floors = common.degree.additionalMajorFloor;
const aiDepartments = ['AIC', 'AIS', 'AX', 'AIF'];

function majorCourse(c: Course) {
	return c.credit > 0 && (c.type === '전공필수' || c.type === '전공선택');
}

// docs/graduation/programs.md. Keep topics separate, since one catalog code
// can contain several unrelated lectures in the same term.
const topics: Record<string, string> = {
	'ME.49901-008': '학습기반제어', 'EE.49904-002': '기계 학습을 위한 하드웨어 가속',
	'EE.49901-005': '인공지능의 철학적 문제들', 'EE.49904-030': '시각인식개론',
	'EE.49904-041': '인공지능 융합 캡스톤 디자인', 'CBE.49900-029': 'AI를 이용한 생화공 문제 해결',
	'MS.49900-030': '전산재료과학개론', 'CS.49900-108': '데이터 사이언스 개론',
	'CS.49900-100': '지능로봇공학개론', 'EE.49904-012': '뇌, 기계, 사회',
	'CBE.49900-011': '생명공학을 위한 빅데이터 분석 및 기계학습',
	'CBE.49900-030': '반도체공학개론', 'PH.49903-007': '스핀트로닉스',
	'EE.49904-032': '시스템 소프트웨어의 이해 및 설계', 'MS.49900-014': '신소재공학의 최근 혁신',
	'EE.49904-021': '반도체나노구조'
};
const equivalent: Record<string, string> = {
	...departments.CS.retakeFromFall2026,
	'CS.49900-108': 'CS.30601', 'CS.49900-100': 'CS.40707',
	'EE.49904-012': 'EE.40069', 'CBE.49900-011': 'CBE.40064', 'EE.49904-021': 'EE.40073',
	// At most one course in each capstone / on-device AI family.
	'EE.49904-041': 'EE.40035', 'AIS.40006': 'EE.40035', 'AIS.40005': 'EE.40016'
};
const ai = {
	required: [['CS.20006', 'IE.20060', 'EE.20005'], ['CS.30706', 'EE.30031', 'IE.30043', 'MAS.40073']],
	fields: [
		['CS.30702', 'CS.40705', 'CS.40704'], ['CS.30705', 'ME.40059'], ['CS.20700', 'EE.40078', 'CS.40707'],
		['ME.49901-008', 'IE.40037', 'CS.40101', 'CS.40203', 'CS.30703', 'CS.50700', 'IE.50040', 'IE.50079', 'EE.49904-002'],
		['EE.40012', 'AI.50600', 'IE.20061', 'CS.30601'],
		['CS.50705', 'HSS.20130', 'HSS.40005', 'HSS.20010', 'EE.49901-005']
	],
	electives: [
		'ME.40053', 'MAS.30074', 'MAS.40056', 'IE.40071', 'EE.40076', 'EE.40081', 'EE.49904-030',
		'EE.40069', 'EE.40074', 'IE.30031', 'EE.49904-041', 'EE.40035', 'AIS.40006', 'EE.40016',
		'AIS.40005', 'CS.40504', 'CBE.40064', 'CBE.49900-029', 'CBE.50020', 'CBE.50044',
		'MS.20013', 'MS.40061', 'MS.40062', 'MS.49900-030', 'PH.40013', 'CH.40015', 'CoE.20002', 'EE.20014'
	]
};
const semiconductor = {
	// MS.40015 can fill either the second requirement or the devices field. Prefer other options first.
	required: [['EE.20001', 'EE.20011', 'MS.30081'], ['EE.30004', 'EE.30062', 'MS.40015']],
	fields: [
		['EE.30009', 'EE.40015'], ['EE.30003', 'EE.30072', 'EE.40003'], ['EE.30012', 'EE.40014', 'SS.30021'],
		['EE.40063', 'EE.40065', 'MS.40015'], ['MS.30031', 'MS.40081', 'MS.50091', 'CBE.49900-030']
	],
	electives: [
		'EE.40064', 'EE.40067', 'EE.40068', 'EE.40079', 'EE.50061', 'CBE.40073', 'PH.49903-007', 'ME.50049',
		'EE.50071', 'EE.50076', 'SS.40022', 'SS.40032', 'EE.30023', 'EE.40032', 'EE.49904-032', 'CS.40101',
		'CS.40200', 'EE.40073', 'MS.30033', 'MS.49900-014'
	]
};

const key = (code: string) => equivalent[code] ?? code;
const base = (code: string) => code.split('-')[0];

function special(profile: Profile, courses: Course[], t: Translate): Requirement {
	const isAI = profile.path === 'ai';
	const plan = isAI ? ai : semiconductor;
	const review: string[] = [];
	const row: Requirement = {
		id: 'program', label: isAI ? t('AI 특별지정전공', 'Special major in AI') : t('반도체 특별지정전공', 'Special major in semiconductors'),
		target: floors.특별지정전공, used: [], earned: 0, needs: [], review
	};
	const eligible = new Set([...plan.required.flat(), ...plan.fields.flat(), ...plan.electives].map(key));
	const available = new Map<string, Course>();
	const used = new Set<string>();
	for (const course of courses) {
		const code = canonical(course.code);
		const matches = Object.keys(topics).filter(k => base(k) === code && eligible.has(key(k)));
		const subtitle = (course.subtitle ?? course.title.match(/<(.+)>/)?.[1])?.trim();
		const topic = matches.find(k => k.endsWith('-' + subtitle) ||
			(subtitle ?? course.title).replace(/\s/g, '') === topics[k].replace(/\s/g, ''));
		if (matches.length && !topic && (!subtitle || (isAI && subtitle === topics['EE.49901-005']))) {
			review.push(t(`${code} 특강 번호와 지정 부제 확인`, `Check the code and topic of ${code}`));
		}
		const id = key(topic ?? code);
		if (eligible.has(id) && course.credit > (available.get(id)?.credit ?? 0)) available.set(id, course);
	}
	function take(options: string[], minimum: number) {
		for (const id of options.map(key)) {
			const course = available.get(id);
			if (course && course.credit >= minimum) {
				available.delete(id);
				used.add(id);
				row.used.push(course);
				return course.credit;
			}
		}
		return 0;
	}
	const remaining = (options: string[]) => [...new Set(options.filter(code => !used.has(key(code))).map(base))];
	plan.required.forEach((options, index) => {
		if (take(options, 3)) row.earned += 3;
		else {
			row.needs.push({label: t(`필수 ${index + 1}영역 1과목 (3학점)`, `Required area ${index + 1} (3 credits)`), options});
			if (!index && (isAI ? ['CS', 'IE'].includes(profile.major) : profile.major === 'EE'))
				review.push(t('주전공 필수와 겹치면 특별지정전공 선택 3학점으로 대체 가능한지 확인', 'Check substitution of 3 elective credits for an overlapping home requirement.'));
		}
	});
	let fields = 0;
	const missing: string[] = [];
	for (const group of plan.fields) {
		if (fields === 2) break;
		if (take(group, 3)) fields++;
		else missing.push(...group);
	}
	row.earned += fields * 3;
	if (fields < 2) row.needs.push({
		label: t(`서로 다른 지정선택 영역에서 ${2 - fields}과목 추가 (각 3학점)`, `Take ${2 - fields} more 3-credit courses from distinct designated areas`),
		options: remaining(missing)
	});
	let elective = 0;
	while (elective < 6) {
		const amount = take(plan.electives, 1);
		if (!amount) break;
		elective += amount;
	}
	row.earned += Math.min(6, elective);
	if (elective < 6) row.needs.push({
		label: t(`선택 ${6 - elective}학점 추가`, `${6 - elective} more elective credits`),
		options: remaining(plan.electives)
	});
	return row;
}

function flexible(profile: Profile, courses: Course[], t: Translate): Requirement {
	const used = courses.filter(c => majorCourse(c) && organization(c) !== profile.major);
	const enough = new Set(used.map(organization)).size >= 2;
	return {
		id: 'program', label: t('자유융합전공', 'Individually designed major'), used,
		target: floors.자유융합전공, earned: credits(used),
		needs: enough ? [] : [{label: t('소속 외 서로 다른 학사조직 2곳 이상의 전공과목', 'Major courses from at least two other departments')}]
	};
}

interface SecondaryCurriculum {
	fromYear: number;
	toYear: number;
	fromTerm?: string;
	toTerm?: string;
	minor: number | null;
	doubleMajor: number | null;
}

function secondary(profile: Profile, courses: Course[], t: Translate): Requirement {
	const {secondary: major} = profile;
	const double = profile.path === 'double';
	const aiCollege = aiDepartments.includes(major);
	// Older cohorts may enter the new AI departments under the 2025 rules.
	const requestedYear = profile.secondaryYear ?? profile.year;
	const year = aiCollege && requestedYear < 2025 ? 2025 : requestedYear;
	const term = profile.secondaryTerm ?? profile.term;
	const spec = cohort<SecondaryCurriculum>(departments[major].cohorts, year, term);
	const review: string[] = [];
	const row: Requirement = {
		id: 'program', label: major + ' ' + (double ? t('복수전공', 'double major') : t('부전공', 'minor')),
		target: null, earned: 0, used: [], needs: [], review
	};
	if (profile.major === major || major === 'SSE') {
		review.push(major === 'SSE' ? t('반도체시스템공학과는 부·복수전공으로 선택할 수 없습니다.', 'SSE is unavailable for secondary programs.')
			: t('주전공과 다른 학과를 선택하세요.', 'Choose a different department from your home major.'));
		return row;
	}
	const target = double ? spec?.doubleMajor : spec?.minor;
	if (target == null) {
		review.push(t('이 학기 부·복수전공 요건을 확인하세요.', 'Check the secondary curriculum for this term.'));
		return row;
	}
	row.target = Math.max(target, double ? floors.복수전공 : floors.부전공);
	if (target !== row.target) review.push(t(`학과표 ${target}학점과 공통 ${row.target}학점이 달라 확인이 필요합니다.`,
		`Confirm the department's ${target} vs. the common ${row.target} credits.`));

	if (major === 'TS') {
		const groups = departments.TS.requiredGroups;
		const list = (double || year >= 2023 ? groups : groups.slice(0, 1)).flatMap(g => g.of);
		for (const code of list) {
			const found = courses.find(c => c.code === code && c.credit > 0);
			if (found) row.used.push(found);
			else if (double) row.needs.push({label: code, options: [code]});
		}
		row.earned = credits(row.used);
		if (!double && row.earned < row.target) row.needs.push({
			label: t('강독·실험 지정 목록에서 이수', 'Choose from the designated TS courses'),
			options: list.filter(k => !row.used.some(c => c.code === k))
		});
		return row;
	}

	const [required, elective, research] = evaluateMajor({...profile, year, term, major, path: 'double'}, courses, t, true);
	const own = courses.filter(c => majorCourse(c) && organization(c) === major);
	const requiredChoices = required.needs.flatMap(n => n.options ?? []);
	const requiredCount = (n: number) => {
		const missing = n - required.used.length;
		if (missing > 0) row.needs.push({
			label: t(`전공필수 ${missing}과목 추가`, `${missing} more required courses`), options: requiredChoices
		});
	};
	const requiredCredits = (minimum: number) => {
		const missing = minimum - required.earned;
		if (missing > 0) row.needs.push({
			label: t(`전공필수 ${missing}학점 추가`, `${missing} more credits in required courses`), options: requiredChoices
		});
	};
	const choose = (options: string[], n = 1) => {
		const available = options.filter(code => !row.used.some(c => c.code === code));
		const missing = n - (options.length - available.length);
		if (missing > 0) row.needs.push({
			label: t(`지정 과목 중 ${missing}과목 추가`, `${missing} more designated courses`), options: available
		});
	};

	review.push(...required.review ?? []);
	row.used = [...new Set([...required.used, ...own])];
	if (major === 'MSB') {
		if (year >= 2013) requiredCount(2);
		else review.push(t('2012학번 부·복수전공 전필 분류를 확인하세요.', 'Check the 2012 required subjects.'));
		if (year < 2026 || term === 1) {
			const minima = double ? (year === 2012 ? 'I 18 / II 16' : year === 2013 ? 'I 18 / II 10 / III 6' : 'I 15 / II 10 / III 6') : 'I 6 / II 6';
			review.push(t('전선 그룹별 인정 학점을 확인하세요. ', 'Verify credits by elective group. ') + minima);
		}
	} else if (double || aiCollege) {
		// Use the department's named requirements and substitutions, but the
		// secondary program has its own combined credit floor.
		const replaceFX = aiCollege && aiDepartments.includes(profile.major);
		row.needs.push(...required.needs.filter(n => !replaceFX || !n.options?.includes('FX.20001')));
		if (replaceFX) {
			review.push(t('FX.20001은 해당 학과 전선 3학점으로 대체합니다.', 'Replace FX.20001 with 3 departmental elective credits.'));
		}
		if (double) {
			if (major !== 'ME') row.needs.push(...elective.needs);
			if (major === 'CH') row.needs.push(...research.needs);
			review.push(...elective.review ?? []);
			if (major === 'CBE' && year < 2014) review.push(t('당시 전필과 현행 복수전공 전필 21학점 적용 여부를 확인하세요.', 'Confirm whether 21 required credits apply retrospectively.'));
		}
		if (required.target && !required.needs.length) requiredCredits(required.target);
		const includeElectives = double || major === 'AIS';
		let accepted = includeElectives ? elective.used : own.filter(c => !required.used.includes(c));
		// An AX minor is exactly its six required courses. One elective can only stand in for FX.20001.
		if (major === 'AX' && !double) accepted = accepted.slice(0, replaceFX ? 1 : 0);
		row.used = [...required.used, ...accepted].filter(c => !replaceFX || c.code !== 'FX.20001');
		row.earned = required.earned + (includeElectives ? elective.earned : credits(accepted));
		if (replaceFX) row.earned -= credits(required.used.filter(c => c.code === 'FX.20001'));
		if (major === 'AIC' && double) {
			const cs = credits(accepted.filter(c => organization(c) === 'CS'));
			// evaluateMajor already limits CS to 12. The double-major limit is 10.
			row.earned -= Math.max(0, Math.min(cs, departments.AIC.transition.electiveMaxIncludingExcess) - 10);
			if (cs > 10) review.push(t('복수전공에서 CS 전선은 10학점까지 인정합니다.', 'Only 10 CS elective credits count toward this double major.'));
		}
		return row;
	} else {
		switch (major) {
			case 'PH': choose(['PH.30001']); choose(['PH.30051']); break;
			case 'ID': choose(['ID.20013']); choose(['ID.30001']); break;
			case 'CH':
			case 'BS': requiredCredits(12); break;
			case 'BCS': requiredCount(1); break;
			case 'NQE': requiredCredits(year < 2026 ? 15 : 12); break;
			case 'CBE':
				requiredCredits(9);
				choose(['CBE.20001', 'CBE.30001']);
				choose([year < 2025 ? 'CBE.20002' : 'CBE.30022']);
				break;
			case 'CE':
			case 'BiS':
				row.needs.push(...required.needs);
				if (!required.needs.length && required.target) requiredCredits(required.target);
				break;
			case 'MS': {
				requiredCredits(9);
				const extra = credits(own.filter(c => !required.used.includes(c)));
				if (year >= 2026 && extra < 9) row.needs.push({label: t(`전공선택 ${9 - extra}학점 추가`, `${9 - extra} more elective credits`)});
				break;
			}
			case 'ME':
				if (year < 2016) {
					choose(['ME.20000']);
					choose(['ME.20005', 'ME.30003']);
					choose(['ME.40000', 'CD.40001']);
					choose(departments.ME.cohorts[1].electiveGroups[0].of, 4);
				} else requiredCount(2);
				break;
			case 'AE': if (year < 2016) requiredCount(4); else requiredCredits(9); break;
			case 'CS': requiredCredits(15); break;
			case 'EE':
				if (year < 2016) {
					if (own.length < 6) row.needs.push({label: t('해당 학번의 지정 6과목', 'Six courses designated for your cohort')});
					review.push(t('당시 요람의 지정 6과목을 확인하세요.', 'Verify the six courses against the original bulletin.'));
				} else {
					requiredCredits(12);
					choose(['EE.30005']);
				}
				break;
		}
	}
	row.earned = credits(row.used);
	return row;
}

/** The caller has already removed all courses assigned to other requirements. */
export function evaluateProgram(profile: Profile, courses: Course[], t: Translate): Requirement[] {
	switch (profile.path) {
		case 'ai':
		case 'semiconductor': return [special(profile, courses, t)];
		case 'flexible': return [flexible(profile, courses, t)];
		case 'minor': return [profile.minorProgram ? evaluateMinor(profile, courses, t) : secondary(profile, courses, t)];
		case 'double': return [secondary(profile, courses, t)];
		default: return [];
	}
}
