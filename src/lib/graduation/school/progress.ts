import type { Translate } from '../model.ts';
import type { Progress } from '../rules.ts';
import { doubtful, outstanding, type SchoolReport } from './evaluate.ts';

/** How much of the bar each open point keeps empty, whatever the credits say, and all of them together at most. */
const HELD_BACK = 0.03;
const MOST_HELD_BACK = 0.3;

const plural = (count: number, word: string) => word + (count === 1 ? '' : 's');

/**
 * How far a plan is from the degree, and how to say it, one thing at a time: credits, requirements, the second
 * department, what is not known or not settled, and last the conditions to tick off. Only what has none of these left
 * is complete.
 */
export function schoolProgress(report: SchoolReport, t: Translate): Progress {
	const { rows, conditions, total, totalTarget, remaining, missingProgram, partial } = report;
	const open = rows.filter(outstanding).length;
	const uncertain = rows.filter(doubtful).length;
	const met = rows.length - open - uncertain;
	const checks = uncertain + (totalTarget === null ? 1 : 0) + (partial ? 1 : 0);
	const ticks = conditions.filter(({ done, none }) => !done && !none).length;
	const complete = !remaining && !open && !missingProgram && !checks && !ticks;

	const share = t(`요건 ${rows.length}개 중 ${met}개 충족`, `${met} of ${rows.length} requirements met`);
	const enough = totalTarget === null ? t(`${total}학점, 졸업학점 자료 없음, `, `${total} credits, no data on the total, `)
		: t(`학점 충족(${total}학점), `, `Enough credits (${total}), `);

	function words(): Pick<Progress, 'headline' | 'detail' | 'brief' | 'caveat'> {
		if (remaining) {
			const credits = plural(remaining, 'credit');
			return {
				headline: { before: t('졸업까지 ', ''), count: remaining, after: t('학점', ` ${credits} to graduation`) },
				detail: t(`${totalTarget}학점 중 ${total}학점, `, `${total} of ${totalTarget} credits, `) + share,
				brief: [t('졸업까지', 'To graduation'), t(`${remaining}학점`, `${remaining} ${credits}`)]
			};
		}
		if (open) {
			return {
				headline: { before: t('남은 요건 ', ''), count: open, after: t('개', ` ${plural(open, 'requirement')} left`) },
				detail: enough + share, brief: [t('남은 요건', 'Requirements left'), t(`${open}개`, String(open))]
			};
		}
		if (missingProgram) {
			return {
				headline: { before: '', after: t('제2전공 미정', 'Second major undecided') },
				detail: enough + share, brief: [t('제2전공', 'Second major'), t('미정', 'undecided')]
			};
		}
		if (checks) {
			return {
				headline: { before: t('확인할 요건 ', ''), count: checks, after: t('개', ` ${plural(checks, 'requirement')} to check`) },
				detail: enough + share, brief: [t('확인할 요건', 'To check'), t(`${checks}개`, String(checks))]
			};
		}
		if (ticks) {
			return {
				headline: { before: t('확인할 졸업조건 ', ''), count: ticks, after: t('개', ` ${plural(ticks, 'condition')} to confirm`) },
				detail: enough + share, brief: [t('확인할 조건', 'To confirm'), t(`${ticks}개`, String(ticks))]
			};
		}
		return {
			headline: { before: '', after: t('졸업요건 모두 충족', 'All requirements met') },
			detail: t(`${total}학점, 요건 ${rows.length}개 충족, 최종 판정은 학과 확인`, `${total} credits, ${rows.length} requirements met. The department decides`),
			brief: [t('졸업요건', 'Requirements'), t('충족', 'met')],
			caveat: t('최종 판정은 학과 확인', 'The department decides')
		};
	}

	const said = words();
	const { before, count = '', after } = said.headline;
	const held = Math.min(MOST_HELD_BACK, HELD_BACK * (open + checks + ticks + (missingProgram ? 1 : 0)));
	return {
		complete, met, ...said, sentence: before + count + after,
		value: complete ? 1 : totalTarget === null ? undefined : Math.min(total / totalTarget, 1 - held)
	};
}
