import catalog from '../../../docs/graduation/common-courses.json' with { type: 'json' };
import {
	canonical, cohort, common, credits, departments,
	type Course, type Profile, type Requirement, type Translate
} from './model.ts';

const { groups } = catalog;
type Rules = (typeof common.cohorts)[number];

function row(id: string, label: string, target: number | null): Requirement & { review: string[] } {
	return { id, label, target, earned: 0, used: [], needs: [], review: [] };
}

function general(profile: Profile, courses: Course[], rules: Rules, t: Translate) {
	const { year, term, international } = profile;
	const { writing, international: korean } = common.generalRequired;
	const result = row('general', international
		? t('교양필수 및 한국어', 'Mandatory general courses and Korean')
		: t('교양필수', 'Mandatory general courses'),
		rules.generalRequiredCredits + (international ? korean.koreanCredits - writing.credits : 0)
	);
	function requireOne(label: string, options: string[]) {
		const course = courses.find((c) => options.includes(c.code));
		if (course) result.used.push(course);
		else result.needs.push({ label, options });
	}

	if (year >= 2014) {
		const areas = common.generalRequired.englishCreditExemptions;
		areas.codes.forEach((code, i) => requireOne('English ' + areas.order[i], [code]));
	} else {
		groups.intermediateEnglish.forEach((code, i) => {
			const options = year >= 2009 ? [groups.english2009[i], code] : [code];
			requireOne(i ? 'English Reading & Writing' : 'English Speaking & Listening', options);
		});
		if (year === 2007 || year === 2008) requireOne('English Communication II', ['HSS.10022']);
		result.review.push(t('구 영어필수 과목의 대체 인정과 학점을 확인하세요.', 'Check credits and substitutions for earlier English requirements.'));
	}

	if (!international) {
		requireOne(t('논술 1과목', 'One writing course'), writing.codes);
	} else {
		const [early, , recent] = korean.koreanCourses;
		const codes = year >= 2013 && year <= 2018 ? early.both
			: year > 2019 || (year === 2019 && term === 3) ? recent.inOrder : null;
		if (codes) {
			codes.forEach((code, i) => requireOne(t('한국어', 'Korean ') + (i + (year >= 2019 ? 3 : 1)), [code]));
			const [first, second] = codes.map((code) => result.used.find((c) => c.code === code));
			if (year >= 2019 && first && second && first.semester >= second.semester) {
				result.review.push(t('한국어 3을 한국어 4보다 먼저 이수했는지 확인하세요.', 'Check that Korean 3 was completed before Korean 4.'));
			}
		} else {
			result.review.push(t('입학 학기에 적용되는 한국어 6학점 과목을 확인하세요.', 'Check which six credits of Korean apply to your admission term.'));
		}
		result.review.push(t('한국어의 이수구분과 대체 승인 내역을 확인하세요.', 'Check the classification of Korean courses and approved substitutions.'));
	}
	result.earned = credits(result.used);
	return result;
}

function activities({ year }: Profile, courses: Course[], rules: Rules, t: Translate) {
	const { leadership, collegeLife, ethics, physicalEducation: pe, service } = common.activities;
	const result = row('activities', t('교양필수 활동', 'Mandatory activities'), rules.nominalAU);
	result.unit = 'AU';
	function requireAU(label: string, options: string[], amount = 1, limitPerCourse = amount) {
		let left = amount;
		for (const course of courses) {
			if (left <= 0) break;
			if (course.au <= 0 || !options.includes(course.code) || result.used.some((c) => c.code === course.code)) continue;
			result.used.push(course);
			const used = Math.min(left, course.au, limitPerCourse);
			result.earned += used;
			left -= used;
		}
		if (left > 0) result.needs.push({
			label: label + ' ' + left + 'AU',
			options: options.filter((code) => !result.used.some((c) => c.code === code))
		});
	}

	if (year >= leadership.oneFromEachGroupFromYear) {
		requireAU(t('리더십 I 또는 II', 'Leadership I or II'), leadership.groups[0]);
		requireAU(t('리더십 III 또는 IV', 'Leadership III or IV'), leadership.groups[1]);
	} else if (year >= leadership.fromYear) {
		requireAU(t('서로 다른 리더십', 'Distinct leadership courses'), groups.leadership, leadership.distinctCourses, leadership.auEach);
	}
	if (year >= collegeLife.fromYear) {
		requireAU(t('즐거운 대학생활', 'Happy College Life'), [collegeLife.required[0].code]);
		requireAU(t('신나는 대학생활', 'Exciting College Life'), [collegeLife.required[1].code]);
	} else {
		requireAU(t('봉사활동', 'Community service'), groups.communityService, year <= 2006 ? service[0].au : service[1].au);
	}
	if (year <= 2017) requireAU(t('윤리 및 안전 II', 'Ethics and Safety II'), [ethics.through2017.code]);
	if (year <= 2008) result.review.push(t('윤리 및 안전 II 도입 전의 AU 인정 기준을 확인하세요.', 'Check the AU rules before Ethics and Safety II was introduced.'));

	let totalTarget = rules.totalCredits;
	let convertedCredits = 0;
	if (year <= pe.throughYear) {
		const sports = courses.filter((c) => c.au > 0 && (groups.physicalEducation.includes(c.code) || c.type === '교양필수(체육)'));
		const au = sports.reduce((sum, c) => sum + c.au, 0);
		const conversion = pe.cases.find((rule) => rule.completedAU === au);
		if (conversion) {
			result.target = rules.nominalAU - pe.nominalAU;
			totalTarget += conversion.totalCreditIncrease;
			convertedCredits = conversion.conversionCredits;
		} else {
			result.used.push(...sports);
			result.earned += Math.min(pe.nominalAU, au);
			if (au < pe.nominalAU) result.review.push(t('체육 1·3AU의 전환은 개별 확인이 필요합니다.', 'Check the conversion of 1 or 3 PE AUs individually.'));
		}
	}
	return { activity: result, totalTarget, convertedCredits };
}

// The 2026 catalog lists eligible options. Earlier terms retain their own field/type
// unless the course is one of the 15 explicitly reclassified retroactively.
const hss = common.hss;
const coreOptions = [...Object.values(hss.coreByField2026).flat(), ...hss.extraSocialCoreFall2026];
const languages = ['HSS.10075', 'HSS.10076', 'HSS.10077', 'HSS.10078', 'HSS.10079', 'HSS.20026'];

function humanities({ year, term, path }: Profile, courses: Course[], rules: Rules, t: Translate) {
	const double = path === 'double';
	const result = row('hss', t('인문사회선택', 'Humanities and social sciences'), double ? hss.doubleMajor.credits : hss.credits);
	const fields = new Set<string>();
	let classifiedCredits = 0;
	let core = false;
	for (const course of courses) {
		const { code, type, semester, credit } = course;
		const language = languages.includes(code) && (year < 2021 || (year === 2021 && term === 1));
		const retroactive = hss.retroactiveCore.includes(code);
		const extra = semester === '2026_3' && hss.extraSocialCoreFall2026.includes(code);
		if (!type.startsWith('인문사회선택') && !language && !retroactive && !extra) continue;
		result.used.push(course);
		const field = type.match(/\((인문|사회|문학예술)/)?.[1] ??
			(extra ? '사회' : Object.entries(hss.coreByField2026).find(([, codes]) => codes.includes(code))?.[0]);
		if (field) {
			fields.add(field === '문학예술' ? '문학과 예술' : field);
			classifiedCredits += credit;
		}
		if (credit >= hss.coreFromSpring2022.credits && (type.includes('핵심') || retroactive || extra ||
			(semester.startsWith('2026_') && type === '인문사회선택' && coreOptions.includes(code)))) core = true;
	}
	result.earned = credits(result.used);
	if (rules.hssCoreRequired && !core) result.needs.push({
		label: t('핵심 1과목 3학점', 'One 3-credit core course'), options: coreOptions
	});
	if (!double && (fields.size < hss.minimumFields || classifiedCredits < hss.creditsAcrossFields)) {
		if (classifiedCredits < result.earned || year <= 2008) {
			result.review.push(t('계열 정보가 부족합니다. 서로 다른 2계열에서 총 6학점 이수를 확인하세요.', 'Verify six credits across two fields against the course catalog.'));
		} else {
			result.needs.push({ label: t('2계열에서 각 1과목 이상, 합계 6학점', 'At least one course in each of two fields, totaling 6 credits') });
		}
	}
	if (year >= 2007 && year <= 2010) {
		const minimum = double ? hss.englishTaughtFor2007To2010.doubleMajor : hss.englishTaughtFor2007To2010.credits;
		result.review.push(t('영어강의 ' + minimum + '학점 이수 여부를 확인하세요.', 'Verify ' + minimum + ' credits taught in English.'));
	}
	return result;
}

const basicNames: Record<string, string> = {
	'물리학 I': 'Physics I', '물리학 II': 'Physics II', 물리학실험: 'Physics lab',
	생물학: 'Biology', '미적분학 I': 'Calculus I', '미적분학 II': 'Calculus II',
	화학: 'Chemistry', 화학실험: 'Chemistry lab', 프로그래밍: 'Programming'
};

function basic({ year, major, talent }: Profile, courses: Course[], rules: Rules, t: Translate) {
	const { industrialDesign: id, talentAdmission, additionalRequired: design, combinedPhysicsFromSpring2019: combined } = common.basic;
	const earlyDesign = major === 'ID' && year <= id.throughYear;
	const target = earlyDesign ? (year <= 2007 ? id.requiredCreditsThrough2007 : id.requiredCredits2008To2011) : rules.basicRequiredCredits;
	const flexible = talent && year >= talentAdmission.fromYear;
	const result = row('basic', t('기초필수', 'Basic required'), flexible ? talentAdmission.requiredMinimum : target);
	for (const group of common.basic.onePerGroup) {
		if (earlyDesign && id.omit.includes(group.name)) continue;
		const options = [...group.anyOf];
		if (group.additionalChoice && group.alsoFromYear && year >= group.alsoFromYear) options.push(group.additionalChoice);
		const integrated = combined.filter((c) => c.covers.some((code) => options.includes(code)));
		const course = courses.find((c) => c.semester >= '2019_1' && integrated.some((i) => i.code === c.code))
			?? courses.find((c) => options.includes(c.code));
		if (course) {
			if (!result.used.includes(course)) result.used.push(course);
			// A combined course covers multiple groups. Only one lab credit is required.
			result.earned += Math.min(group.credits, course.credit);
		} else if (!flexible) {
			result.needs.push({ label: t(group.name, basicNames[group.name]), options: [...options, ...integrated.map((c) => c.code)] });
		}
	}
	if (year >= design.fromYear && year <= design.toYear) {
		const course = courses.find((c) => c.code === design.code);
		if (course) {
			result.used.push(course);
			result.earned += course.credit;
		} else result.needs.push({ label: t(design.name, 'Design and communication'), options: [design.code] });
	}
	for (const integrated of combined) {
		if (result.used.some((c) => c.code === integrated.code) && courses.some((c) => integrated.covers.includes(c.code))) {
			result.review.push(t('통합 물리학과 구성 과목의 중복 수강에 따른 취득학점을 확인하세요.', 'Verify transcript credit for overlapping integrated physics courses.'));
		}
	}
	if (result.used.some((c) => c.code === 'PH.10072')) {
		result.review.push(t('통합 물리학 II 실험 1학점의 기초필수·선택 구분을 확인하세요.', 'Check the classification of the lab credit in integrated Physics II.'));
	}
	return result;
}

type Designation = { allOf: string[] } | { atLeastCourses: number; of: string[] };
interface BasicPolicy {
	fromYear: number;
	toYear: number;
	basic?: Designation;
	basicWithDoubleMajor?: Designation;
	basicElectivesWithDoubleMajor?: number | null;
}

function basicElective(profile: Profile, courses: Course[], rules: Rules, required: Requirement, t: Translate) {
	const { year, term, major, path } = profile;
	const department = departments[major];
	const applicable = cohort<BasicPolicy>(department.cohorts, year, term);
	const policy: Partial<BasicPolicy> = { ...department, ...applicable };
	const double = path === 'double';
	const designation = double ? policy.basicWithDoubleMajor : policy.basic;
	const { talentAdmission, electiveExclusion } = common.basic;
	const talent = profile.talent && year >= talentAdmission.fromYear;
	let target = rules.basicElectiveCredits;
	if (double) target = year >= 2008 && year <= 2011 ? 3 : policy.basicElectivesWithDoubleMajor ?? null;
	if (talent) target = talentAdmission.totalMinimum - Math.max(talentAdmission.requiredMinimum, required.earned);
	const result = row('basicElective', t('기초선택', 'Basic electives'), target);
	if (major === 'BiS') {
		result.review.push(t('응용미분방정식의 학과 표기와 기초과목표 코드가 달라 MAS.20001 인정을 확인하세요.', 'Verify MAS.20001 as the department and basic course lists differ.'));
	}
	if (major === 'PH' && (year === 2021 || year === 2022)) {
		result.review.push(t('이 학번의 실험 II 기초선택 지정 여부를 확인하세요.', 'Check the Physics Lab II requirement for this admission year.'));
	}
	if (!applicable || target === null || (double && policy.basic && !designation) || (talent && double)) {
		result.review.push(t('학과별 기초선택 하한과 지정 과목의 적용 여부를 확인하세요.', 'Verify departmental basic elective credits and designated courses.'));
	}

	const eligible = courses.filter((c) => c.type.startsWith('기초선택') || (year < 2020 && c.code === 'PH.10052'));
	const exclusion = eligible.filter((c) => electiveExclusion.codes.includes(c.code));
	const excludeSecond = exclusion.length > electiveExclusion.maximumCourses &&
		exclusion.some((c) => !c.semester || c.semester >= '2023_1');
	if (excludeSecond) result.review.push(t('두 선형대수 과목 중 MAS.10009만 기초선택으로 반영했습니다.', 'Only MAS.10009 counts as a basic elective among the two linear algebra courses.'));
	const covered = common.basic.combinedPhysicsFromSpring2019
		.filter((combined) => required.used.some((c) => c.code === combined.code))
		.flatMap((combined) => combined.covers);
	result.used = eligible.filter((c) => !covered.includes(c.code) &&
		!(excludeSecond && c.code === electiveExclusion.codes[1]));
	result.earned = credits(result.used);
	if (designation) {
		const all = 'allOf' in designation;
		const codes = all ? designation.allOf : designation.of;
		const missing: string[][] = [];
		for (const code of codes) {
			const alternatives: string[] = [canonical(code)];
			if ('substitutes' in department) {
				const substitutes: Record<string, string[]> = department.substitutes;
				alternatives.push(...(substitutes[code] ?? []).map(canonical));
			}
			if (!result.used.some((c) => alternatives.includes(c.code))) missing.push(alternatives);
		}
		if (all) {
			for (const options of missing) result.needs.push({ label: t('학과 지정 기초선택', 'Departmental basic elective'), options });
		} else {
			const left = designation.atLeastCourses - (codes.length - missing.length);
			if (left > 0) result.needs.push({
				label: t('지정 과목 중 ' + left + '과목', 'Choose ' + left + ' departmental courses'), options: missing.flat()
			});
		}
	}
	return result;
}

export function evaluateCommon(profile: Profile, courses: Course[], t: Translate) {
	const rules = cohort(common.cohorts, profile.year, profile.term);
	if (!rules) throw new RangeError(t('지원하지 않는 입학연도입니다.', 'Unsupported admission year.'));
	const mandatory = general(profile, courses, rules, t);
	const { activity, totalTarget, convertedCredits } = activities(profile, courses, rules, t);
	const required = basic(profile, courses, rules, t);
	// A designated course can be listed under another type in the term taken.
	const assigned = new Set([...mandatory.used, ...activity.used, ...required.used]);
	const remaining = courses.filter((c) => !assigned.has(c));
	const social = humanities(profile, remaining, rules, t);
	const electives = basicElective(profile, remaining.filter((c) => !social.used.includes(c)), rules, required, t);
	const rows: Requirement[] = [mandatory, activity, social, required, electives];
	const review: string[] = [];
	if (profile.talent && profile.year < common.basic.talentAdmission.fromYear) {
		review.push(t('특기입학 기초과목 예외는 2015학번부터 적용됩니다.', 'The special admission exception applies from 2015.'));
	}
	return { rows, totalTarget, convertedCredits, review };
}
