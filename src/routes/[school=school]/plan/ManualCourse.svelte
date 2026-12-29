<script lang="ts">
	import { Button, Input, Select } from 'nunui';
	import { normalize } from '#lib/graduation/index.ts';
	import type { Course } from '#lib/graduation/model.ts';
	import type { Planner } from './planner.svelte.ts';

	let { planner, query, mobile, onadd }: {
		planner: Planner;
		/** What was searched for. It fills in the form when it is a course code. */
		query: string;
		mobile: boolean;
		onadd: (course: Course) => void;
	} = $props();
	let { t } = $derived(planner);
	// The university stays the same for as long as this is there.
	// svelte-ignore state_referenced_locally
	const { years, form } = planner.rules;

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
	let type = $state(record?.type ?? form.type);
	let credit = $state<number | ''>(record?.credit ?? '');
	let au = $state(record?.au ?? 0);
	// svelte-ignore state_referenced_locally
	let semester = $state(planner.term);

	let semesters = $derived(years.flatMap(year => [4, 3, 2, 1].map(part => ({
		value: year + '_' + part,
		label: planner.termLabel(year + '_' + part)
	}))));
	let types = $derived.by(() => {
		const types = form.types(t);
		return !record || types.some(({ value }) => value === record.type) ? types : [...types, { value: record.type, label: planner.rules.category({ ...record, semester }, t)[1] }];
	});
	/** Where it counts, if that does not follow from the rest. */
	let place = $state('');
	let places = $derived(planner.counter.places && [
		{ value: '', label: t('자동', 'Automatic') }, ...planner.counter.places.map(({ id, label }) => ({ value: id, label }))
	]);

	let resolved = $derived.by(() => {
		const input = code.trim();
		return findCourse(input)?.code ?? form.tidy(input);
	});
	let course = $derived<Course>({
		code: resolved, title: title.trim(), semester, type, credit: Number(credit), au: Number(au), subtitle: title.match(/<(.+)>/)?.[1],
		...(place && { place })
	});
	let duplicate = $derived(planner.taken.has(planner.key(course)));
	// Button forwards type to the native element, but its props only declare generic HTML attributes.
	const submitButton = { type: 'submit', full: true };
</script>

<form onsubmit={(e) => {
	e.preventDefault();
	if (course.code && course.title && !duplicate) onadd(course);
}}>
	<p>{form.hint(t)}</p>
	<div class="identity">
		<Input block required placeholder={t('과목번호', 'Course code')} bind:value={code} />
		<Select block remap {mobile} placeholder={t('수강 학기', 'Semester taken')} options={semesters} bind:value={semester} />
	</div>
	<Input block required placeholder={t('과목명', 'Title')} bind:value={title} />
	{#if types.length}<Select block remap {mobile} placeholder={t('이수구분', 'Type')} options={types} bind:value={type} />{/if}
	{#if places}<Select block remap {mobile} placeholder={t('반영할 요건', 'Counts towards')} options={places} bind:value={place} />{/if}
	<div class="credits">
		<Input block required type="number" min="0" max="66" step="0.5" placeholder={t('학점', 'Credits')} bind:value={credit} />
		{#if form.units}<Input block required type="number" min="0" max="9" placeholder="AU" bind:value={au} />{/if}
	</div>
	{#if duplicate}
		<p role="alert">{t('이미 담은 과목. 변경은 삭제 후 가능', 'Already in the plan. Remove it first to replace it')}</p>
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
