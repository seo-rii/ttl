<script lang="ts">
	import { Button, Input, Select } from 'nunui';
	import { termName, getSettings } from '#lib/settings.svelte.ts';
	import { courseKey, courseTypes, englishType, normalize, type CourseIndex } from '#lib/graduation/catalog.ts';
	import { canonical, type Course, type Profile, type Translate } from '#lib/graduation/model.ts';
	import { years } from '#lib/graduation/storage.ts';

	let { t, index, query, term, mobile, selected, profile, onadd }: {
		t: Translate; index?: CourseIndex; query: string; term: string; mobile: boolean; selected: Map<string, Course>;
		profile: Profile; onadd: (course: Course) => void;
	} = $props();

	const settings = getSettings();
	function findCourse(input: string) {
		const key = normalize(input);
		return index?.offerings.find(c => normalize(c.code) === key || (c.old && normalize(c.old) === key));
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
	let semester = $state(term || profile.year + '_' + profile.term);

	let semesters = $derived(years.flatMap(year => [4, 3, 2, 1].map(part => ({
		value: year + '_' + part,
		label: year + ' ' + termName(part, settings.messages)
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
	let duplicate = $derived(selected.has(courseKey(course)));
	// Button forwards type to the native element, but its props only declare generic HTML attributes.
	const submitButton = { type: 'submit', full: true };
</script>

<form onsubmit={(e) => {
	e.preventDefault();
	if (course.code && course.title && !duplicate) onadd(course);
}}>
	<p>{t('성적표의 인정 학점과 이수구분을 사용하세요. 특강은 과목명 뒤에 <부제>를 적으세요.',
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
		<p role="alert">{t('이미 선택한 과목입니다. 변경하려면 기존 기록을 삭제하세요.', 'Already selected. Remove the earlier record to replace it.')}</p>
	{:else if resolved && code.trim() !== resolved}
		<p>{code.trim()} → {resolved}</p>
	{/if}
	<Button {...submitButton} disabled={duplicate || !course.code || !course.title}>{t('이수 과목 추가', 'Add completed course')}</Button>
</form>

<style>
	form, .identity, .credits {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
	}

	form { padding: 16px; }
	.identity { grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); }
	.credits { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	form :global(main.block > div) { min-width: 0; }
	p { font-size: .88rem; color: var(--muted); margin: 0; }
	p[role="alert"] { color: var(--warn); }
</style>
