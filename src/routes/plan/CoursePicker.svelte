<script lang="ts">
	import { tick } from 'svelte';
	import { Icon } from 'nunui';
	import { getSettings, termName } from '#lib/settings.svelte.ts';
	import { courseKey, courseTypes, englishType, matchCourses, normalize, type CourseIndex } from '#lib/graduation/catalog.ts';
	import { canPreferProgram, programKey } from '#lib/graduation/simulator.ts';
	import { importTimetable } from '#lib/graduation/storage.ts';
	import { organization, type Course, type Need, type Profile, type Translate } from '#lib/graduation/model.ts';
	import ManualCourse from './ManualCourse.svelte';

	let { t, index, failed, retry, profile, courses = $bindable() }: {
		t: Translate;
		index?: CourseIndex;
		failed: boolean;
		retry: () => void;
		profile: Profile;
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
	let search = $state<HTMLInputElement>();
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
		<button aria-pressed={view === 'search'} onclick={() => {view = 'search'; reset();}}>{t('과목 찾기', 'Search')}</button>
		<button aria-pressed={view === 'selected'} onclick={() => {view = 'selected'; reset();}}>
			{t('선택 과목', 'Selected')} <b>{courses.length}</b>
		</button>
		<button aria-pressed={view === 'manual'} onclick={() => {view = 'manual'; reset();}}>
			<Icon icon="add" size={18} />{t('직접 입력', 'Manual')}
		</button>
	</div>
	{#if view === 'manual'}
		<ManualCourse {t} {profile} {index} {term} {query} {selected} onadd={(course) => {add(course); view = 'selected'; reset();}} />
	{:else}
		{#if view === 'search'}
			<div class="tools">
				<div class="search">
					<Icon icon="search" size={21} />
					<input type="search" aria-label={t('과목 검색', 'Search courses')} bind:this={search} bind:value={query}
						placeholder={t('과목명, 과목번호 또는 구 번호', 'Title, code or old code')} oninput={reset} />
				</div>
				<div class="filters">
					<select aria-label={t('수강 학기', 'Semester taken')} bind:value={term} onchange={reset}>
						<option value="">{t('전체 학기', 'All semesters')}</option>
						{#each index?.semesters ?? [] as semester}
							<option value={semester}>{semesterLabel(semester)}</option>
						{/each}
					</select>
					<select aria-label={t('이수구분', 'Course type')} bind:value={type} onchange={reset}>
						<option value="">{t('전체 이수구분', 'All types')}</option>
						{#each courseTypes as value}<option {value}>{t(value, englishType(value))}</option>{/each}
					</select>
				</div>
				{#if filter}
					<button class="filter" onclick={() => {suggestion = undefined; reset();}} aria-label={t('추천 필터 해제', 'Clear requirement filter')}>
						{filter.label}<Icon icon="close" size={18} />
					</button>
				{/if}
				{#if term}
					<button class="action" disabled={busy} onclick={loadTimetable}>
						<Icon icon="calendar_month" size={17} />{t('이 학기 시간표에서 가져오기', 'Import saved timetable for this term')}
					</button>
				{:else}
					<p>{t('과목별 최근 개설 기준입니다. 수강 학기를 고르면 당시 기록과 저장한 시간표를 이용할 수 있습니다.',
						'Latest offerings shown. Choose a semester for its records and saved timetable.')}</p>
				{/if}
			</div>
		{:else}
			<div class="tools selected">
				<p>{t('이 기기에 자동 저장됩니다.', 'Saved on this device.')}</p>
				{#if courses.length}
					<button class="action" onclick={() => {
						if (confirm(t('선택한 이수 과목을 모두 삭제할까요?', 'Remove all selected courses?'))) courses = [];
					}}>{t('전체 삭제', 'Clear all')}</button>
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
					<button class="action" onclick={retry}>{t('다시 시도', 'Retry')}</button>
				</div>
			{:else if view === 'search' && !index}
				<div class="status" role="status">{t('과목 목록을 불러오는 중…', 'Loading courses…')}</div>
			{:else if !results.length}
				<div class="status">
					{#if view === 'search'}
						{t('일치하는 과목이 없습니다.', 'No matches.')}
						<button class="action" onclick={() => view = 'manual'}>{t('직접 입력', 'Enter manually')}</button>
					{:else}
						{t('아직 선택한 과목이 없습니다.', 'No courses selected yet.')}
						<button class="action" onclick={() => view = 'search'}>{t('과목 찾기', 'Search')}</button>
					{/if}
				</div>
			{:else}
				{#each results.slice(0, limit) as course}
					{@const saved = selected.get(courseKey(course))}
					{@const same = saved && (view === 'selected' || !term || saved.semester === course.semester)}
					{@const display = same ? saved : course}
					{@const title = t(display.title, display.english || display.title)}
					{@const action = same ? t('삭제', 'Remove') : saved ? t('학기 변경', 'Change term') : t('추가', 'Add')}
					<button class="result" class:chosen={!!same} aria-pressed={!!same}
						aria-label={action + ' ' + display.code + ' ' + title}
						onclick={() => {
							if (same) remove(saved);
							else if (course.semester) add(course);
							else {query = course.code; view = 'manual';}
						}}>
						<span class="description">
							<span class="meta">{display.code}{display.old ? ' · ' + display.old : ''}</span>
							<strong>{title}</strong>
							<span class="meta">{t(display.type, englishType(display.type))} · {semesterLabel(display.semester)}</span>
						</span>
						<span class="amount">
							{#if display.credit || !display.au}{display.credit}{t('학점', ' cr')}{/if}
							{#if display.au}{display.au} AU{/if}
						</span>
						<span class="icon">
							<Icon icon={view === 'selected' ? 'close' : same ? 'check' : saved ? 'swap_horiz' : 'add'} size={19} />
						</span>
					</button>
					{#if hasPreference && canPreferProgram(profile, course, t)}
						<label class="prefer">
							<input type="checkbox" checked={course.preferredProgram === programKey(profile)}
								onchange={(event) => {
									const preferredProgram = event.currentTarget.checked ? programKey(profile) : undefined;
									courses = courses.map(c => c === course ? { ...c, preferredProgram } : c);
								}} />
							{t('이 과목을 추가전공에 우선 배정', 'Use this course for the additional program')}
						</label>
					{/if}
				{/each}
				{#if results.length > limit}
					<button class="more" onclick={() => limit += 45}>{t('더 보기', 'More')} · {results.length - limit}</button>
				{/if}
			{/if}
		</div>
	{/if}
</section>

<style>
	section { scroll-margin: 62px; }
	.tabs { display: flex; align-items: stretch; gap: 10px; margin: 0 20px; border-bottom: 1px solid var(--line); }
	.tabs button { min-height: 54px; font-weight: 540; color: var(--muted); font-size: .96rem; }
	.tabs button[aria-pressed=true] { box-shadow: inset 0 -3px var(--primary); color: var(--primary); font-weight: 700; }
	.tabs button:last-child { margin-left: auto; color: var(--secondary); font-size: .88rem; }
	b { padding: 1px 7px; border-radius: 10px; background: var(--tint); font-size: .8rem; }
	.tools { padding: 15px 20px 12px; display: grid; gap: 10px; }
	.tools.selected { display: flex; align-items: center; justify-content: space-between; }
	.search { display: flex; align-items: center; position: relative; color: var(--muted); }
	.search :global(:first-child) { position: absolute; left: 12px; pointer-events: none; }
	.search input[type=search] { padding-left: 39px; min-height: 44px; }
	.filters { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
	p { color: var(--muted); font-size: .83rem; margin: 0; }
	.message { color: var(--secondary); padding: 0 20px 8px; }
	button.action, button.filter { color: var(--secondary); font-size: .88rem; font-weight: 550; justify-self: start; min-height: 28px; }
	button.filter { background: var(--tint); padding: 6px 10px; border-radius: 8px; }
	.results { overflow-y: auto; max-height: clamp(320px, 100dvh - 366px, 720px); border-top: 1px solid var(--line); }
	.status { padding: 40px 15px; display: grid; justify-items: center; gap: 8px; }
	.status .action { justify-self: center; }
	button.result {
		display: flex;
		width: 100%;
		text-align: left;
		padding: 13px 20px;
		gap: 12px;
		border-bottom: 1px solid var(--line);
	}
	.result.chosen { background: color-mix(in srgb, var(--tint) 52%, transparent); }
	.description { flex: 1; display: grid; gap: 1px; }
	.meta { color: var(--muted); font-size: .8rem; }
	.meta:first-child { font-size: .78rem; color: var(--secondary); font-weight: 560; }
	strong { font-weight: 600; font-size: 1rem; }
	.amount { font-size: .88rem; color: var(--primary); font-weight: 550; }
	.icon { display: grid; place-items: center; color: var(--secondary); background: var(--tint); border-radius: 50%; width: 31px; height: 31px; }
	.chosen .icon { color: var(--on-primary); background: var(--primary); }
	.prefer { display: flex; align-items: center; gap: 4px; padding: 8px 16px; font-size: .87rem; background: var(--tint); cursor: pointer; }
	.prefer input { accent-color: var(--primary); }
	.more { width: 100%; min-height: 48px; }
	@media (max-width: 840px) {
		.tabs { margin: 0 12px; gap: 12px; }
		.tabs button { font-size: .89rem; }
		.tools, button.result { padding: 12px; }
		button.result { gap: 7px; }
		.results { max-height: 60dvh; }
	}
</style>
