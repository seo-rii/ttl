<script lang="ts">
	import { termName, getSettings } from '#lib/settings.svelte.ts';
	import { courseKey, courseTypes, englishType, normalize, type CourseIndex } from '#lib/graduation/catalog.ts';
	import { canonical, type Course, type Profile, type Translate } from '#lib/graduation/model.ts';
	import { years } from '#lib/graduation/storage.ts';

	let { t, index, query, term, selected, profile, onadd }: {
		t: Translate; index?: CourseIndex; query: string; term: string; selected: Map<string, Course>;
		profile: Profile; onadd: (course: Course) => void;
	} = $props();

	const settings = getSettings();
	function prefill() {
		return index?.offerings.find(c => normalize(c.code) === normalize(query) || (c.old && normalize(c.old) === normalize(query)));
	}
	const record = prefill();
	// svelte-ignore state_referenced_locally
	let code = $state(record?.code ?? (/^[a-z]+[.]?\d+$/i.test(query) ? query : ''));
	let title = $state(record?.title ?? '');
	let type = $state(record?.type ?? '자유선택');
	let credit = $state<number | undefined>(record?.credit);
	let au = $state<number | undefined>(record?.au ?? 0);
	// svelte-ignore state_referenced_locally
	let semester = $state(term || profile.year + '_' + profile.term);
	let resolved = $derived.by(() => {
		const input = code.trim();
		const key = normalize(input);
		const match = index?.offerings.find(c => normalize(c.code) === key || (c.old && normalize(c.old) === key));
		return match?.code ?? canonical(input.toUpperCase()).replace(/^BIS\./, 'BiS.').replace(/^COE\./, 'CoE.');
	});
	let course = $derived<Course>({
		code: resolved, title: title.trim(), semester, type, credit: credit ?? 0, au: au ?? 0, subtitle: title.match(/<(.+)>/)?.[1]
	});
	let duplicate = $derived(selected.has(courseKey(course)));
</script>

<form onsubmit={(e) => {
	e.preventDefault();
	if (course.code && course.title && !duplicate) onadd(course);
}}>
	<p>{t('성적표의 인정 학점과 이수구분을 사용하세요. 특강은 과목명 뒤에 <부제>를 적으세요.',
		'Use approved credits and type from your transcript. Append <subtitle> to special topics.')}</p>
	<label>{t('과목번호', 'Course code')}<input required bind:value={code} placeholder="CS.20004" /></label>
	<label>{t('수강 학기', 'Semester taken')}
		<select bind:value={semester}>
			{#each years as year}
				{#each [4, 3, 2, 1] as part}
					<option value={year + '_' + part}>{year} {termName(part, settings.messages)}</option>
				{/each}
			{/each}
		</select>
	</label>
	<label class="wide">{t('과목명', 'Title')}<input required bind:value={title} /></label>
	<label class="wide">{t('이수구분', 'Type')}
		<select bind:value={type}>
			{#each [...new Set([type, ...courseTypes, '교양필수(체육)', '인문사회선택(인문-일반)', '인문사회선택(사회-일반)', '인문사회선택(문학예술-일반)', '인문사회선택(인문-핵심)', '인문사회선택(사회-핵심)', '인문사회선택(문학예술-핵심)'])] as value}
				<option {value}>{t(value, value.includes('(') ? value : englishType(value))}</option>
			{/each}
		</select>
	</label>
	<label>{t('학점', 'Credits')}<input type="number" min="0" max="66" step="0.5" required bind:value={credit} /></label>
	<label>AU<input type="number" min="0" max="9" required bind:value={au} /></label>
	{#if duplicate}
		<p role="alert">{t('이미 선택한 과목입니다. 변경하려면 기존 기록을 삭제하세요.', 'Already selected. Remove the earlier record to replace it.')}</p>
	{:else if resolved && code.trim() !== resolved}
		<p>{code.trim()} → {resolved}</p>
	{/if}
	<button class="wide" disabled={duplicate || !course.code || !course.title}>{t('이수 과목 추가', 'Add completed course')}</button>
</form>

<style>
	form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; padding: 20px; }
	label { display: grid; gap: 4px; font-size: .85rem; font-weight: 550; }
	.wide, p { grid-column: 1/-1; }
	p { font-size: .88rem; color: var(--muted); margin: 0; }
	form button.wide { background: var(--primary); color: var(--on-primary); border-radius: 12px; min-height: 44px; }
	form button.wide:hover { filter: brightness(1.1); }
</style>
