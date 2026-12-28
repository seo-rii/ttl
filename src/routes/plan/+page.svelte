<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { Checkbox, LinearProgress, SegmentButton, Select, type SelectOption } from 'nunui';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import { getSettings } from '#lib/settings.svelte.ts';
	import { departments, minorPrograms, type Course, type Department, type MinorProgram, type Need, type Path, type Profile, type Translate } from '#lib/graduation/model.ts';
	import { defaultProfile, outstanding, simulate } from '#lib/graduation/simulator.ts';
	import { parsePlan, storageKey, years } from '#lib/graduation/storage.ts';
	import type { CourseIndex } from '#lib/graduation/catalog.ts';
	import CoursePicker from './CoursePicker.svelte';
	import Report from './Report.svelte';

	const settings = getSettings();
	const compact = new MediaQuery('(max-width: 840px)');
	let t = $derived<Translate>(settings.locale === 'ko' ? (ko) => ko : (_, en) => en);
	let profile = $state<Profile>({ ...defaultProfile });
	let courses = $state.raw<Course[]>([]);
	let index = $state.raw<CourseIndex>();
	let failed = $state(false);
	let storage = $state<'loading' | 'ready' | 'error'>('loading');
	let showReport = $state(false);
	let picker: CoursePicker;
	let report = $derived(simulate(profile, courses, t));
	let pending = $derived(report.rows.filter(outstanding).length);
	let second = $derived(profile.path === 'minor' || profile.path === 'double');
	let paths = $derived<Record<Path, string>>({
		undecided: profile.year < 2016 ? t('선택 안 함', 'None') : t('미정', 'Undecided'),
		advanced: t('심화전공', 'Advanced major'), minor: t('부전공', 'Minor'), double: t('복수전공', 'Double major'),
		flexible: t('자유융합전공', 'Individually designed major'),
		ai: t('AI 특별지정전공', 'Special major in AI'),
		semiconductor: t('반도체 특별지정전공', 'Special major in semiconductors')
	});
	const entryYears = years.map(year => ({ value: year, label: String(year) }));
	let terms = $derived([
		{ value: 1, label: t('봄', 'Spring') },
		{ value: 3, label: t('가을', 'Fall') }
	]);
	let majors = $derived((Object.keys(departments) as Department[]).map(code => ({
		value: code, label: t(departments[code].name, code), searchText: code + ' ' + departments[code].name
	})));
	let additional = $derived<SelectOption[]>([
		...(profile.path === 'minor' ? Object.entries(minorPrograms).map(([code, program]) => ({
			value: code, label: t(program.ko, program.en), subtitle: t('부전공 프로그램', 'Minor program'),
			searchText: [code, program.ko, program.en].join(' ')
		})) : []),
		...majors.filter(({ value }) => value !== profile.major && value !== 'SSE')
	]);
	let curricula = $derived([
		{ value: '', label: t('입학 시점', 'At admission') },
		...years.flatMap(year => terms
			.filter(term => year > profile.year || (year === profile.year && term.value >= profile.term))
			.map(term => ({ value: year + '_' + term.value, label: year + ' ' + term.label })))
	]);
	let searchLabels = $derived({
		searchPlaceholder: settings.messages.SEARCH,
		noResultText: t('일치하는 항목이 없습니다.', 'No matches.')
	});

	async function loadIndex() {
		failed = false;
		try {
			const response = await fetch('/plan/catalog.json');
			if (!response.ok) throw new Error();
			const data: CourseIndex = await response.json();
			if (!Array.isArray(data.offerings) || !data.semesters?.length) throw new Error();
			index = data;
		} catch {
			failed = true;
		}
	}

	onMount(() => {
		loadIndex();
		try {
			const raw = localStorage.getItem(storageKey);
			if (raw !== null) {
				const plan = parsePlan(raw);
				if (!plan) {
					storage = 'error';
					return;
				}
				profile = plan.profile;
				courses = plan.courses;
			}
			storage = 'ready';
		} catch {
			storage = 'error';
		}
	});

	$effect(() => {
		if (storage !== 'ready') return;
		try {
			localStorage.setItem(storageKey, JSON.stringify({ profile, courses }));
		} catch {
			storage = 'error';
		}
	});

	function resetCurriculum() {
		profile.secondaryYear = undefined;
		profile.secondaryTerm = undefined;
	}

	function chooseCurriculum(value: string) {
		const [year, term] = value.split('_');
		profile.secondaryYear = year ? Number(year) : undefined;
		profile.secondaryTerm = term ? Number(term) as 1 | 3 : undefined;
	}

	function chooseMajor(major: Department) {
		profile.major = major;
		if (profile.secondary === major) profile.secondary = major === 'CS' ? 'EE' : 'CS';
	}

	function chooseSecondary(code: string) {
		if (Object.hasOwn(minorPrograms, code)) profile.minorProgram = code as MinorProgram;
		else {
			profile.minorProgram = undefined;
			profile.secondary = code as Department;
		}
	}

	async function suggest(need: Need) {
		showReport = false;
		await tick();
		picker.suggest(need);
	}
</script>

<svelte:head>
	<title>{t('졸업 시뮬레이션', 'Graduation planner')} · kaist/TTL</title>
</svelte:head>

<main class="plan">
	<AppHeader page="planner" />
	<section class="overview">
		<div class="summary">
			<div>
				<h2>{t('졸업 시뮬레이션', 'Graduation planner')}</h2>
				<p>{t('취득한 과목을 선택하면 남은 요건을 계산합니다.', 'Select courses you passed to see what remains.')}</p>
			</div>
			<div class="total" aria-live="polite">
				<div class="totals">
					<span>{t('총학점', 'Credits')} <strong>{report.total}</strong> / {report.totalTarget}</span>
					<b>{t(report.remaining + '학점 남음', report.remaining + ' credits left')}</b>
				</div>
				<LinearProgress
					secondary
					progress={report.total / report.totalTarget}
					aria-label={t('총학점 이수율', 'Total credit progress')}
				/>
			</div>
		</div>
		<div class="inputs" class:second>
			<Select block remap mobile={compact.current} id="entry-year"
				placeholder={t('입학연도', 'Entry year')} options={entryYears}
				bind:value={profile.year} onselect={resetCurriculum} />
			<Select block remap mobile={compact.current} id="entry-term"
				placeholder={t('입학학기', 'Term')} options={terms}
				bind:value={profile.term} onselect={resetCurriculum} />
			<Select block remap mobile={compact.current} id="home-major"
				placeholder={t('주전공', 'Major')} search {...searchLabels} options={majors}
				value={profile.major} onselect={({ value }) => chooseMajor(value as Department)} />
			<Select block remap mobile={compact.current} id="program"
				placeholder={t('추가전공', 'Program')}
				options={Object.entries(paths).map(([value, label]) => ({ value, label }))}
				bind:value={profile.path} onselect={() => profile.minorProgram = undefined} />
			{#if second}
				<Select block remap mobile={compact.current} id="second-major"
					placeholder={t('추가 학과·프로그램', 'Department or program')} search {...searchLabels}
					options={additional} value={profile.minorProgram ?? profile.secondary}
					onselect={({ value }) => chooseSecondary(String(value))} />
				<Select block remap mobile={compact.current} id="program-curriculum"
					placeholder={t('추가전공 적용 요람', 'Program curriculum')} search {...searchLabels}
					options={curricula} value={profile.secondaryYear ? profile.secondaryYear + '_' + profile.secondaryTerm : ''}
					onselect={({ value }) => chooseCurriculum(String(value))} />
			{/if}
			<div class="flags">
				<Checkbox id="international" label={t('외국인 학생', 'International')} bind:checked={profile.international} />
				<Checkbox id="talent" label={t('특기입학', 'Special talent')} bind:checked={profile.talent} />
			</div>
		</div>
	</section>
	{#if storage === 'error'}
		<p role="alert">{t('저장 공간을 사용할 수 없거나 저장된 데이터가 손상되어 변경 사항이 저장되지 않습니다.', 'Storage is unavailable or invalid. Changes will not be saved.')}</p>
	{/if}

	<nav aria-label={t('화면 선택', 'Views')}>
		<SegmentButton full showCheck={false} bind:value={showReport}
			aria-label={t('화면 선택', 'Views')}
			options={[
				{ value: false, icon: 'library_books', label: t('이수 과목', 'Courses') + ' ' + courses.length },
				{ value: true, icon: 'fact_check', label: t('남은 요건', 'Requirements') + ' ' + pending }
			]} />
	</nav>

	<div class="panes">
		<div class="pane picker" class:hidden={showReport}>
			<CoursePicker bind:this={picker} mobile={compact.current} {t} {index} {failed} retry={loadIndex} {profile} bind:courses />
		</div>
		<div class="pane" class:hidden={!showReport}>
			<Report {report} {t} {index} {suggest} {profile} />
		</div>
	</div>
</main>

<style>
	.plan {
		--content-width: 100%;
		--gutter: 4px;
		--line: color-mix(in srgb, var(--on-surface) 12%, transparent);
		--muted: color-mix(in srgb, var(--on-surface) 70%, var(--surface));
		--tint: color-mix(in srgb, var(--secondary) 10%, var(--surface));
		--success: light-dark(#007661, #75e2c7);
		--warn: light-dark(#925000, #ffc886);
		box-sizing: border-box;
		max-width: 1280px;
		padding: 4px clamp(10px, 2vw, 26px) 28px;
		margin: auto;
		font-size: 0.94rem;
		font-weight: 400;
		line-height: 1.45;
		word-break: keep-all;
		overflow-wrap: anywhere;
	}
	.plan :global(.root .trigger:focus-visible) { outline: 2px solid var(--primary); }
	.plan :global(.field .floating) { white-space: nowrap; }
	.plan :global(.field .value-input) { text-overflow: ellipsis; }
	.overview, .pane { background: var(--surface); border-radius: 16px; overflow: hidden; }
	.overview { margin: 6px 0 16px; padding: 18px 22px; }
	.summary {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 24px;
		align-items: center;
		margin-bottom: 18px;
	}
	h2 { font-weight: 650; font-size: 1.5rem; letter-spacing: -.03em; margin: 0; }
	.summary p { margin: 2px 0 0; color: var(--muted); font-size: .91rem; }
	.total { display: grid; gap: 6px; font-variant-numeric: tabular-nums; }
	.totals { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px; justify-content: space-between; color: var(--muted); }
	strong { font-size: 1.6rem; font-weight: 700; margin-left: 5px; color: var(--on-surface); }
	.totals b { font-size: 1rem; color: var(--secondary); }
	.inputs {
		display: grid;
		grid-template-columns: 1fr 1fr 2fr 2fr auto;
		align-items: center;
		gap: 12px;
	}
	.inputs.second { grid-template-columns: 1fr 1fr repeat(4, 1.65fr); }
	.flags { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; font-size: .91rem; }
	.second .flags { grid-column: 1/-1; }
	.panes { display: grid; grid-template-columns: minmax(0, .97fr) minmax(0, 1.03fr); gap: 16px; align-items: start; }
	.picker { position: sticky; top: 10px; }
	nav { display: none; }
	@media (max-width: 1040px) {
		.inputs, .inputs.second { grid-template-columns: repeat(4, minmax(0, 1fr)); }
		.flags { grid-column: 1/-1; }
	}
	@media (max-width: 840px) {
		.plan { padding-top: 0; }
		.overview { margin: 0; padding: 12px; }
		.summary { grid-template-columns: 1fr; margin-bottom: 12px; gap: 8px; }
		h2 { font-size: 1.35rem; }
		.summary p { font-size: .83rem; margin-top: 1px; }
		strong { font-size: 1.35rem; }
		.inputs, .inputs.second { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
		nav {
			display: block;
			position: sticky;
			top: 0;
			z-index: 1;
			background: var(--surface);
			margin: 12px 0;
			border-radius: 12px;
			padding: 4px;
		}
		nav :global([role='radio']) { padding-inline: 6px; }
		.panes { display: block; }
		.picker { position: static; }
		.hidden { display: none; }
	}
	@media (max-width: 360px) {
		.plan :global(.field .value-input) { padding-inline: .7em .3em; width: calc(100% - 1em); }
	}
</style>
