<script lang="ts">
	import { tick } from 'svelte';
	import {
		addDialog, closeDialog, Button, Checkbox, CircularProgress, Input, List, SegmentButton, Select, TwoLine
	} from 'nunui';
	import { getSettings, termName } from '#lib/settings.svelte.ts';
	import { courseKey, courseTypes, englishType, matchCourses, normalize, type CourseIndex } from '#lib/graduation/catalog.ts';
	import { canPreferProgram, programKey } from '#lib/graduation/simulator.ts';
	import { importTimetable } from '#lib/graduation/storage.ts';
	import { organization, type Course, type Need, type Profile, type Translate } from '#lib/graduation/model.ts';
	import ManualCourse from './ManualCourse.svelte';

	let { t, index, failed, retry, profile, mobile, courses = $bindable() }: {
		t: Translate;
		index?: CourseIndex;
		failed: boolean;
		retry: () => void;
		profile: Profile;
		mobile: boolean;
		courses: Course[];
	} = $props();
	const settings = getSettings();
	let view = $state<'search' | 'selected' | 'manual'>('search');
	let query = $state('');
	let term = $state('');
	let type = $state('');
	let suggestion = $state<{ need: Need; curriculum: string }>();
	let curriculum = $derived(JSON.stringify([profile, settings.locale]));
	let filter = $derived(suggestion?.curriculum === curriculum ? suggestion.need : undefined);
	let importedCount = $state<number>();
	let busy = $state(false);
	let limit = $state(45);
	let pane: HTMLElement;
	let list = $state<HTMLDivElement>();
	let search = $state<HTMLInputElement | HTMLTextAreaElement>();
	let tabs = $derived([
		{ value: 'search', label: t('과목 찾기', 'Search') },
		{ value: 'selected', label: t('선택 과목', 'Selected') + ' ' + courses.length },
		{ value: 'manual', label: t('직접 입력', 'Manual') }
	]);
	let terms = $derived([
		{ value: '', label: t('전체 학기', 'All semesters') },
		...(index?.semesters ?? []).map(value => ({ value, label: semesterLabel(value) }))
	]);
	let types = $derived([
		{ value: '', label: t('전체 이수구분', 'All types') },
		...courseTypes.map(value => ({ value, label: t(value, englishType(value)) }))
	]);
	let selected = $derived(new Map(courses.map(c => [courseKey(c), c])));
	let hasPreference = $derived(view === 'selected' && courses.some(c => canPreferProgram(profile, c, t)));
	let results = $derived.by(() => {
		if (view === 'selected') return [...courses].reverse();
		const matches = matchCourses(index?.offerings ?? [], query, term, type, filter?.options);
		const q = normalize(query);
		function rank(c: Course) {
			if (q && [c.code, c.old, c.title, c.english].some(s => s && normalize(s) === q)) return -1;
			if (organization(c) === profile.major) return c.type === '전공필수' ? 0 : c.type === '전공선택' ? 2 : 3;
			if (c.type === '기초필수') return 1;
			return c.type === '선택(석/박사)' ? 5 : 4;
		}
		return matches.map(course => ({ course, rank: rank(course) }))
			.sort((a, b) => a.rank - b.rank).map(match => match.course);
	});

	function semesterLabel(semester: string) {
		if (!semester) return t('요람', 'Bulletin');
		const [year, part] = semester.split('_');
		return year + ' ' + termName(Number(part), settings.messages);
	}

	function reset() {
		importedCount = undefined;
		limit = 45;
		if (list) list.scrollTop = 0;
	}

	export async function suggest(need: Need) {
		view = 'search';
		suggestion = { need, curriculum };
		query = '';
		type = '';
		term = '';
		reset();
		await tick();
		pane.scrollIntoView({ block: 'nearest' });
		search?.focus({ preventScroll: true });
	}

	function remove(course: Course) {
		courses = courses.filter(c => courseKey(c) !== courseKey(course));
		importedCount = undefined;
	}

	function add(course: Course) {
		courses = [...courses.filter(c => courseKey(c) !== courseKey(course)), course];
		importedCount = undefined;
	}

	function clearCourses() {
		addDialog({
			icon: 'delete_sweep',
			title: t('이수 과목 전체 삭제', 'Clear completed courses'),
			text: t('선택한 이수 과목을 모두 삭제할까요?', 'Remove all selected courses?'),
			actions: [
				{ text: t('취소', 'Cancel'), onclick: closeDialog },
				{ text: t('삭제', 'Remove'), onclick: () => {
					courses = [];
					closeDialog();
				} }
			]
		});
	}

	async function loadTimetable() {
		const semester = term;
		busy = true;
		try {
			const imported = await importTimetable(semester);
			const merged = new Map(selected);
			for (const course of imported) {
				if (!merged.has(courseKey(course))) merged.set(courseKey(course), course);
			}
			importedCount = merged.size - courses.length;
			courses = [...merged.values()];
		} catch {
			importedCount = -1;
		} finally {
			busy = false;
		}
	}
</script>

<section bind:this={pane} aria-label={t('이수 과목', 'Courses')}>
	<div class="tabs">
		<SegmentButton full options={tabs} bind:value={view} showCheck={false}
			aria-label={t('과목 선택 방식', 'Course selection')} onselect={reset} />
	</div>
	{#if view === 'manual'}
		<ManualCourse {mobile} {t} {profile} {index} {term} {query} {selected} onadd={(course) => {add(course); view = 'selected'; reset();}} />
	{:else}
		{#if view === 'search'}
			<div class="tools">
				<Input block id="course-search" type="search" leading="search" aria-label={t('과목 검색', 'Search courses')}
					bind:input={search} bind:value={query} oninput={reset}
					placeholder={t('과목명, 과목번호 또는 구 번호', 'Title, code or old code')} />
				<div class="filters">
					<Select id="course-term" block remap {mobile} search options={terms} bind:value={term}
						placeholder={t('수강 학기', 'Semester taken')} onselect={reset}
						searchPlaceholder={settings.messages.SEARCH} noResultText={t('일치하는 학기가 없습니다.', 'No matching semesters.')} />
					<Select id="course-type" block remap {mobile} options={types} bind:value={type}
						placeholder={t('이수구분', 'Course type')} onselect={reset} />
				</div>
				{#if filter}
					<div>
						<Button small round outlined icon="close" onclick={() => { suggestion = undefined; reset(); }}>
							<span class="sr-only">{t('추천 필터 해제', 'Clear requirement filter')}</span>
							{filter.label}
						</Button>
					</div>
				{/if}
				{#if term}
					<Button outlined secondary loading={busy} icon="calendar_month" onclick={loadTimetable}>
						{t('이 학기 시간표에서 가져오기', 'Import saved timetable for this term')}
					</Button>
				{:else}
					<p>{t('과목별 최근 개설 기준입니다. 수강 학기를 고르면 당시 기록과 저장한 시간표를 이용할 수 있습니다.',
						'Latest offerings shown. Choose a semester for its records and saved timetable.')}</p>
				{/if}
			</div>
		{:else}
			<div class="tools selected">
				<p>{t('이 기기에 자동 저장됩니다.', 'Saved on this device.')}</p>
				{#if courses.length}
					<Button small transparent icon="delete_sweep" onclick={clearCourses}>{t('전체 삭제', 'Clear all')}</Button>
				{/if}
			</div>
		{/if}
		{#if hasPreference}
			<p class="message">{t('두 영역에 해당하는 과목은 추가전공에 우선 배정할 수 있습니다.', 'You can move eligible courses to your additional program.')}</p>
		{/if}
		{#if importedCount !== undefined}
			<p class="message" role="status">
				{#if importedCount < 0}{t('시간표를 불러오지 못했습니다.', 'Could not import timetable.')}
				{:else if importedCount === 0}{t('시간표에서 새로 가져올 과목이 없습니다.', 'No new courses in this saved timetable.')}
				{:else}{t(importedCount + '과목을 가져왔습니다. 미취득 과목은 삭제하세요.', 'Added ' + importedCount + ' courses. Remove any you did not pass.')}{/if}
			</p>
		{/if}
		<div class="results" bind:this={list}>
			{#if view === 'search' && failed}
				<div class="status" role="alert">
					{t('과목 목록을 불러오지 못했습니다.', 'Could not load courses.')}
					<Button transparent onclick={retry}>{t('다시 시도', 'Retry')}</Button>
				</div>
			{:else if view === 'search' && !index}
				<div class="status" role="status">
					<CircularProgress indeterminate aria-hidden="true" />
					{t('과목 목록을 불러오는 중…', 'Loading courses…')}
				</div>
			{:else if !results.length}
				<div class="status">
					{#if view === 'search'}
						{t('일치하는 과목이 없습니다.', 'No matches.')}
						<Button transparent onclick={() => view = 'manual'}>{t('직접 입력', 'Enter manually')}</Button>
					{:else}
						{t('아직 선택한 과목이 없습니다.', 'No courses selected yet.')}
						<Button transparent onclick={() => view = 'search'}>{t('과목 찾기', 'Search')}</Button>
					{/if}
				</div>
			{:else}
				<List>
					{#each results.slice(0, limit) as course}
						{@const saved = selected.get(courseKey(course))}
						{@const same = saved && (view === 'selected' || !term || saved.semester === course.semester)}
						{@const display = same ? saved : course}
						{@const title = t(display.title, display.english || display.title)}
						{@const action = same ? t('삭제', 'Remove') : saved ? t('학기 변경', 'Change term') : t('추가', 'Add')}
						{#snippet heading()}
							<span class="heading">
								<span>{title}</span>
								<span class="amount">
									{#if display.credit || !display.au}{display.credit}{t('학점', ' cr')}{/if}
									{#if display.au}{display.au} AU{/if}
								</span>
							</span>
						{/snippet}
						{#snippet info()}
							<span class="code">{display.code}{display.old ? ' · ' + display.old : ''}</span>
							· {t(display.type, englishType(display.type))} · {semesterLabel(display.semester)}
						{/snippet}
						<TwoLine class="result" title={heading} subtitle={info}
							trailingIcon={view === 'selected' ? 'close' : same ? 'check' : saved ? 'swap_horiz' : 'add'}
							active={!!same} aria-pressed={!!same} aria-label={action + ' ' + display.code + ' ' + title}
							onclick={() => {
								if (same) remove(saved);
								else if (course.semester) add(course);
								else { query = course.code; view = 'manual'; }
							}} />
						{#if hasPreference && canPreferProgram(profile, course, t)}
							<div class="prefer">
								<Checkbox checked={course.preferredProgram === programKey(profile)}
									label={t('이 과목을 추가전공에 우선 배정', 'Use this course for the additional program')}
									onchange={(event) => {
										const preferredProgram = event.currentTarget.checked ? programKey(profile) : undefined;
										courses = courses.map(c => c === course ? { ...c, preferredProgram } : c);
									}} />
							</div>
						{/if}
					{/each}
				</List>
				{#if results.length > limit}
					<Button full transparent onclick={() => limit += 45}>{t('더 보기', 'More')} · {results.length - limit}</Button>
				{/if}
			{/if}
		</div>
	{/if}
</section>

<style>
	section { scroll-margin: 62px; --inset: 18px; }
	.tabs { padding: var(--inset) var(--inset) 0; }
	.tabs :global([role=radio]) { padding-inline: 4px; }
	.tools { padding: 14px var(--inset); display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
	.tools :global(main.block > div) { min-width: 0; }
	.tools.selected { display: flex; align-items: center; justify-content: space-between; }
	.filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
	p { color: var(--muted); font-size: .84rem; margin: 0; }
	.message { color: var(--secondary); padding: 0 var(--inset) 8px; }
	.results { overflow-y: auto; max-height: clamp(320px, 100dvh - 366px, 720px); border-top: 1px solid var(--line); }
	.status { padding: 40px 15px; display: grid; justify-items: center; gap: 8px; }
	.results :global(.result) {
		cursor: pointer;
		padding: 13px var(--inset);
		border-bottom: 1px solid var(--line);
		outline-offset: -2px;
	}
	.results :global(.title) { white-space: normal; font-size: 1rem; }
	.results :global(.subtitle) { white-space: normal; font-size: .81rem; color: var(--muted); }
	.results :global(.tail), .code { color: var(--secondary); }
	.heading { display: flex; gap: 12px; align-items: center; justify-content: space-between; }
	.amount { font-size: .88rem; color: var(--primary); font-weight: 550; white-space: nowrap; }
	.prefer { padding: 6px var(--inset); font-size: .88rem; background: var(--tint); }
	@media (max-width: 840px) {
		section { --inset: 12px; }
		.results { max-height: 60dvh; }
	}
</style>
