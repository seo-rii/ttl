import { courseKey, normalize } from './catalog.ts';
import { common, minorPrograms, type Course, type Profile, type Requirement, type Translate } from './model.ts';

// docs/graduation/programs.md. Match unmapped legacy numbers only against an
// actual offering's old code. A change of prefix alone does not imply equivalence.
const listings = {
	CTP: [
		'CTP.30003', 'CTP.30011', 'CTP.30021', 'CTP.30071', 'CTP.30072', 'CTP.40002', 'CTP.40003',
		'CTP.40004', 'CTP.40031', 'CTP.40041', 'CTP.40043', 'CTP.40045', 'CTP.40052', 'CTP.40071',
		'CTP.49900', 'CTP.49905', 'CTP.49906', 'HSS.30022', 'HSS.30024', 'HSS.30039', 'HSS.35300',
		'HSS.35301', 'HSS.39921', 'HSS.39944'
	],
	STP: [
		'STP.10010', 'STP.20010', 'STP.20011', 'STP.20012', 'STP.20013', 'STP.20014', 'STP.20015',
		'STP.20019', 'STP.20030', 'STP.20043', 'STP.20113', 'STP.30010', 'STP.30012', 'STP.30013',
		'STP.30014', 'STP.30015', 'STP.30016', 'STP.30017', 'STP.39911', 'STP.40011', 'STP.40012',
		'STP.40013', 'STP.40014', 'STP.40015', 'STP.49983', 'STP.49984', 'STP.49988',
		'HSS.20000', 'HSS.20112', 'HSS.20003', 'HSS.20032', 'HSS.20044', 'HSS.30045'
	],
	FSM: ['FSM.40001', 'GGS.50004', 'IP.40010'],
	DHS: ['HSS.50010', 'HSS.50053', 'DHS.20011', 'DHS.40007']
};
const legacyNumbers = {
	FSM: ['FSM201', 'FSM301', 'FSM402', 'FSM403', 'FSM404'],
	DHS: ['HSS511', 'HSS551', 'DHS405']
};
const ctpEquivalents: Record<string, string> = {
	'CTP.40042': 'CTP.30011', 'CTP.30002': 'CTP.30071', 'CTP.40051': 'CTP.40004',
	'CTP.30051': 'CTP.40052', 'HSS.10120': 'HSS.30024', 'HSS.30037': 'HSS.30039'
};
const earlyStp: Record<string, string> = {
	'HSS.10141': 'STP.20010', 'HSS.10030': 'STP.20030', 'HSS.10143': 'STP.20043'
};

function stpCourse(course: Course, legacy: boolean) {
	const {code, old, semester} = course;
	if (/연구|인턴십/.test(course.type)) return;
	if (legacy) {
		if (earlyStp[code]) return semester < '2013_1' ? earlyStp[code] : undefined;
		if (['HSS.20000', 'HSS.20112', 'HSS.10111'].includes(code) || old === 'HSS231')
			return semester <= '2013_1' ? code : undefined;
		if (old === 'HSS451') return semester <= '2013_3' ? code : undefined;
		if (code === 'HSS.30045' && semester < '2015_3') return;
	}
	if (listings.STP.includes(code) || (course.type === '전공필수' && /^STP\.[234]/.test(code))) return code;
}

const statistics = ['MAS.20050', 'MAS.30050', 'MAS.30055'];
const quantitative = [...statistics, 'ECN.30001', 'MAS.40056'];
const core = ['ECN.30011', 'ECN.30012', 'ECN.40002', 'ECN.40013', 'ECN.40015', 'MAS.40076'];
const convergence = ['MAS.30071', 'MAS.40071', 'ECN.40003'];
const business = [
	'BTM.30001', 'BTM.30011', 'BTM.30012', 'BTM.40002', 'BTM.40008', 'BTM.40013',
	'BTM.40015', 'BTM.40017', 'BTM.40018', 'BTM.49903'
];
const principles = [
	['BTM.20010', 'ECN.20001', 'MSB.20015', 'BTM.20015'],
	['BTM.20011', 'ECN.20002', 'MSB.30016', 'BTM.30016']
];

function economics(profile: Profile, courses: Course[], row: Requirement, t: Translate) {
	const year = profile.secondaryYear ?? profile.year;
	const term = profile.secondaryTerm ?? profile.term;
	const modern = year >= 2023;
	const grouped = year === 2016 || year === 2017;
	const review = row.review ??= [];
	if (year < 2016) {
		review.push(t('2015년 기준을 사용했습니다. 구 요람별 선택 영역과 중복 인정 한도를 확인하세요.',
			'The 2015 rules are shown. Check the applicable elective groups and sharing limits.'));
		if (profile.major === 'MSB') review.push(t('IT경영학 전공자는 이 기준으로 신청할 수 없습니다.',
			'This curriculum excludes IT Management students.'));
	} else if (grouped) {
		review.push(t('2016년판의 계량·고유·융합 기준을 적용했습니다. 2022년판 경과조치와 적용 시점을 확인하세요.',
			'The 2016 elective groups are shown. Check the transition in the 2022 bulletin.'));
	}
	for (const [i, codes] of principles.entries()) {
		const course = courses.find(c => codes.includes(c.code) || c.old === (i ? 'BTM316' : 'BTM215'));
		if (course) {
			row.used.push(course);
			row.earned += Math.min(3, course.credit);
		}
		if (!course || course.credit < 3) row.needs.push({
			label: i ? t('거시경제학 3학점', 'Macroeconomics (3 credits)') : t('미시경제학 3학점', 'Microeconomics (3 credits)'),
			options: modern ? codes : [codes[1], codes[0], ...codes.slice(2)]
		});
	}
	const options = modern
		? [...statistics, 'MAS.30071', 'MAS.40056', 'MAS.40071', ...business]
		: [...quantitative, ...core, ...convergence];
	if (!modern && !grouped) options.push('MSB.40008');
	if (year > 2026 || (year === 2026 && term === 3)) options.push('BTM.40011', 'BTM.40012');
	const limited = year < 2018 ? statistics : [...statistics, 'MAS.40056'];
	function group(code: string) {
		if (limited.includes(code)) return 'statistics';
		if (['ECN.40015', 'MAS.40076'].includes(code)) return 'econometrics';
		return code;
	}
	const candidates = new Map<string, Course>();
	for (const course of courses) {
		const {code, old, type} = course;
		if (row.used.includes(course) || /연구|인턴십/.test(type)) continue;
		const oldElective = !modern && (old === 'ECN481' || old === 'ECN455' ||
			(!grouped && code.startsWith('ECN.') && type === '전공선택' && !principles.some(p => p.includes(code))));
		if (!options.includes(code) && !oldElective && !(modern && old === 'BTM484')) {
			if ((modern && /^ECN\.[34]/.test(code)) || (!modern && business.includes(code))) {
				review.push(t(`${code}의 ECN·BTM 선택과목 대체표를 확인하세요.`, `Verify the ECN/BTM elective substitution for ${code}.`));
			}
			continue;
		}
		const id = old === 'BTM484' ? 'BTM.49903' : group(code);
		if (!candidates.has(id)) candidates.set(id, course);
	}

	// Reserve the required 2016 groups first. Surplus electives remain available
	// to the home department, even if the user added those courses first.
	let electives = 0;
	function take(choices: string[], old: string, limit: number) {
		let amount = 0;
		for (const [key, course] of candidates) {
			if (amount >= limit || electives >= 12) break;
			if (!choices.includes(course.code) && (!old || course.old !== old)) continue;
			candidates.delete(key);
			row.used.push(course);
			amount += course.credit;
			electives += course.credit;
		}
		return amount;
	}
	function remaining(choices: string[]) {
		return choices.filter(code => !row.used.some(c => group(c.code) === group(code)));
	}
	if (grouped) {
		const coreCredits = take(core, 'ECN481', 6);
		const quantitativeCredits = take(quantitative, '', 6);
		const convergenceCredits = take(convergence, 'ECN455', 3);
		if (quantitativeCredits < 3) row.needs.push({label: t('계량 3학점 이상', 'Quantitative methods (3 credits)'), options: remaining(quantitative)});
		if (coreCredits < 6) row.needs.push({label: t('고유 6학점 이상', 'Core economics (6 credits)'), options: remaining(core)});
		if (quantitativeCredits === 3 && convergenceCredits < 3) row.needs.push({
			label: t('계량 3학점만 이수 시 융합 3학점', 'With only 3 quantitative credits, take 3 convergence credits'),
			options: remaining(convergence)
		});
	}
	for (const course of candidates.values()) {
		if (electives >= 12) break;
		row.used.push(course);
		electives += course.credit;
	}
	row.earned += Math.min(12, electives);
	if (electives < 12) row.needs.push({
		label: t(`경제학 선택 ${12 - electives}학점 추가`, `${12 - electives} more economics elective credits`),
		options: remaining(options)
	});
}

/** Input excludes courses already allocated to common or home requirements. */
export function evaluateMinor(profile: Profile, courses: Course[], t: Translate): Requirement {
	const program = profile.minorProgram!;
	const {ko, en} = minorPrograms[program];
	const year = profile.secondaryYear ?? profile.year;
	const review: string[] = [];
	const target = common.degree.additionalMajorFloor.부전공;
	const row: Requirement = {
		id: 'program', label: t(ko + ' 부전공', en + ' minor'), target,
		used: [], earned: 0, needs: [], review
	};
	const latest = courses.filter(c => c.credit > 0).sort((a, b) => b.semester.localeCompare(a.semester));
	if (program === 'ECN') {
		economics(profile, latest, row, t);
		return row;
	}
	if (program === 'DHS' && year < 2024) {
		row.target = null;
		review.push(t('2024년 봄부터의 부전공 신청자 기준입니다. 실제 신청 학기를 선택하세요.',
			'These rules apply to applications from spring 2024. Select the application term.'));
		return row;
	}
	if (program === 'FSM' && year < 2024) review.push(t('2024년판에 이전 학번의 경과조치가 없어 적용 여부를 확인하세요.',
		'The 2024 bulletin gives no earlier transition rules. Confirm eligibility.'));
	if (program === 'DHS') review.push(t('신청 학기가 2024년 봄 이후인지, 같은 이름의 인문사회선택 대체가 승인됐는지 확인하세요.',
		'Verify application from spring 2024 and approval for any same-title HSS substitutions.'));
	if (program === 'CTP' && year < 2017) review.push(t('2017년 이후 기준을 선택한 경우입니다.', 'Assumes opting into the 2017 curriculum.'));
	if (program === 'STP' && year < 2016) review.push(t('구 기준의 중복 인정은 STP.10010을 제외하고 최대 9학점입니다. 중복은 자동 반영하지 않습니다.',
		'Legacy sharing up to 9 credits excludes STP.10010 and requires manual verification.'));
	const counted = new Set<string>();
	for (const course of latest) {
		if (row.earned >= target) break;
		const {code, credit} = course;
		let id = courseKey(course);
		let amount = credit;
		if (program === 'CTP') {
			const mapped = ctpEquivalents[code] ?? code;
			if (!listings.CTP.includes(mapped)) continue;
			if (mapped !== code) id = mapped;
			if (code === 'HSS.39921' || code === 'HSS.39944') {
				const topic = normalize(course.subtitle ?? course.title.match(/<(.+)>/)?.[1] ?? '').replaceAll('：', ':');
				if (!topic) review.push(t(`${code} 지정 특강 부제를 확인하세요.`, `Verify the designated topic for ${code}.`));
				if (topic !== 'sf영화:외계세계탐험' && !(code === 'HSS.39921' && topic === '영미과학영화:인공지능에대한상상')) continue;
				id = topic;
			}
		} else if (program === 'STP') {
			const mapped = stpCourse(course, year < 2016);
			if (!mapped) continue;
			if (mapped !== code) id = mapped;
			amount = Math.min(credit, code === 'STP.49984' ? 1 : 3);
		} else if (!listings[program].includes(code) && !legacyNumbers[program].includes(course.old ?? code)) {
			continue;
		}
		if (counted.has(id)) continue;
		counted.add(id);
		row.used.push(course);
		row.earned += amount;
	}
	if (row.earned < target) {
		const options = listings[program].filter(code => !counted.has(code) &&
			!(program === 'STP' && year < 2016 && ['HSS.20000', 'HSS.20112'].includes(code)));
		row.needs.push({label: t('부전공 지정 선택과목에서 이수', 'Choose designated minor electives'), options});
		if (program === 'FSM' || program === 'DHS') {
			review.push(t('현재 번호가 확인되지 않은 구 과목은 원 번호로 대조했습니다. ', 'Courses without mapped numbers use legacy codes. ') +
				legacyNumbers[program].join(', '));
		}
	}
	return row;
}
