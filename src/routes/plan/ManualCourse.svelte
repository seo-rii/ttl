<script lang="ts">
	import { Button, Input, Select } from 'nunui';
	import { courseKey, courseTypes, englishType, normalize } from '#lib/graduation/catalog.ts';
	import { canonical, type Course } from '#lib/graduation/model.ts';
	import { years } from '#lib/graduation/storage.ts';
	import type { Planner } from './planner.svelte.ts';

	let { planner, query, mobile, onadd }: {
		planner: Planner;
		/** What was searched for. It fills in the form when it is a course code. */
		query: string;
		mobile: boolean;
		onadd: (course: Course) => void;
	} = $props();
	let { t } = $derived(planner);

	function findCourse(input: string) {
		const key = normalize(input);
		return planner.index?.offerings.find(c => normalize(c.code) === key || (c.old && normalize(c.old) === key));
	}
	// Seed once so later catalog updates never overwrite an edited entry.
	// svelte-ignore state_referenced_locally
	const record = findCourse(query);
	// svelte-ignore state_referenced_locally
	let code = $state(record?.code ?? (/^[a-z]+[.]?\d+$/i.test(query) ? query : ''));
	let title = $state(record?.title ?? '');
	let type = $state(record?.type ?? '자유선택');
	let credit = $state<number | ''>(record?.credit ?? '');
	let au = $state(record?.au ?? 0);
	// svelte-ignore state_referenced_locally
	let semester = $state(planner.term);

	let semesters = $derived(years.flatMap(year => [4, 3, 2, 1].map(part => ({
		value: year + '_' + part,
		label: planner.termLabel(year + '_' + part)
	}))));
	const additionalTypes: Record<string, string> = {
		'교양필수(체육)': 'Physical education',
		'인문사회선택(인문-일반)': 'Humanities · General',
		'인문사회선택(사회-일반)': 'Social sciences · General',
		'인문사회선택(문학예술-일반)': 'Literature and arts · General',
		'인문사회선택(인문-핵심)': 'Humanities · Core',
		'인문사회선택(사회-핵심)': 'Social sciences · Core',
		'인문사회선택(문학예술-핵심)': 'Literature and arts · Core'
	};
	const types = new Set([...courseTypes, ...Object.keys(additionalTypes)]);
	if (record) types.add(record.type);
	let typeOptions = $derived([...types].map(value => ({
		value, label: t(value, additionalTypes[value] ?? englishType(value))
	})));

	let resolved = $derived.by(() => {
		const input = code.trim();
		return findCourse(input)?.code ?? canonical(input.toUpperCase()).replace(/^BIS\./, 'BiS.').replace(/^COE\./, 'CoE.');
	});
	let course = $derived<Course>({
		code: resolved, title: title.trim(), semester, type, credit: Number(credit), au: Number(au), subtitle: title.match(/<(.+)>/)?.[1]
	});
	let duplicate = $derived(planner.taken.has(courseKey(course)));
	// Button forwards type to the native element, but its props only declare generic HTML attributes.
	const submitButton = { type: 'submit', full: true };
</script>

<form onsubmit={(e) => {
	e.preventDefault();
	if (course.code && course.title && !duplicate) onadd(course);
}}>
	<p>{t('성적표에 적힌 학점과 이수구분을 넣어 주세요. 특강은 과목명 뒤에 <부제>를 적어요.',
		'Use approved credits and type from your transcript. Append <subtitle> to special topics.')}</p>
	<div class="identity">
		<Input block required placeholder={t('과목번호', 'Course code')} bind:value={code} />
		<Select block remap {mobile} placeholder={t('수강 학기', 'Semester taken')} options={semesters} bind:value={semester} />
	</div>
	<Input block required placeholder={t('과목명', 'Title')} bind:value={title} />
	<Select block remap {mobile} placeholder={t('이수구분', 'Type')} options={typeOptions} bind:value={type} />
	<div class="credits">
		<Input block required type="number" min="0" max="66" step="0.5" placeholder={t('학점', 'Credits')} bind:value={credit} />
		<Input block required type="number" min="0" max="9" placeholder="AU" bind:value={au} />
	</div>
	{#if duplicate}
		<p role="alert">{t('이미 담은 과목이에요. 바꾸려면 먼저 빼 주세요.', 'Already in the plan. Remove it first to replace it.')}</p>
	{:else if resolved && code.trim() !== resolved}
		<p>{code.trim()} → {resolved}</p>
	{/if}
	<Button {...submitButton} disabled={duplicate || !course.code || !course.title}>{t('과목 담기', 'Add course')}</Button>
</form>

<style>
	form, .identity, .credits {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 10px;
	}

	form { padding: 6px 4px 16px; }
	.identity { grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); }
	.credits { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	form :global(main.block > div) { min-width: 0; }
	p { margin: 0 4px 2px; font-size: 14px; line-height: 1.45; color: var(--text-muted); word-break: keep-all; }
	p[role="alert"] { color: var(--hot); }
</style>
