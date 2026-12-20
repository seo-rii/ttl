<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { Icon } from 'nunui';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import { getSettings } from '#lib/settings.svelte.ts';
	import { departments, minorPrograms, type Course, type Department, type MinorProgram, type Need, type Path, type Profile, type Translate } from '#lib/graduation/model.ts';
	import { defaultProfile, outstanding, simulate } from '#lib/graduation/simulator.ts';
	import { parsePlan, storageKey, years } from '#lib/graduation/storage.ts';
	import type { CourseIndex } from '#lib/graduation/catalog.ts';
	import CoursePicker from './CoursePicker.svelte';
	import Report from './Report.svelte';

	const settings = getSettings();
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
	const codes = Object.keys(departments) as Department[];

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
	<AppHeader />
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
				<div class="track"><span style:width={Math.min(100, 100 * report.total / report.totalTarget) + '%'}></span></div>
			</div>
		</div>
		<div class="inputs">
			<label>{t('입학연도', 'Entry year')}
				<select bind:value={profile.year} onchange={resetCurriculum}>
					{#each years as year}<option value={year}>{year}</option>{/each}
				</select>
			</label>
			<label>{t('입학학기', 'Term')}
				<select bind:value={profile.term} onchange={resetCurriculum}>
					<option value={1}>{t('봄', 'Spring')}</option>
					<option value={3}>{t('가을', 'Fall')}</option>
				</select>
			</label>
			<label>{t('주전공', 'Major')}
				<select value={profile.major} onchange={(e) => chooseMajor(e.currentTarget.value as Department)}>
					{#each codes as code}<option value={code}>{t(departments[code].name, code)}</option>{/each}
				</select>
			</label>
			<label>{t('추가전공', 'Program')}
				<select bind:value={profile.path} onchange={() => profile.minorProgram = undefined}>
					{#each Object.entries(paths) as [value, label]}<option {value}>{label}</option>{/each}
				</select>
			</label>
			{#if second}
				<label>{t('추가 학과·프로그램', 'Department or program')}
					<select value={profile.minorProgram ?? profile.secondary} onchange={(e) => chooseSecondary(e.currentTarget.value)}>
						{#if profile.path === 'minor'}
							<optgroup label={t('부전공 프로그램', 'Minor programs')}>
								{#each Object.entries(minorPrograms) as [code, program]}
									<option value={code}>{t(program.ko, program.en)}</option>
								{/each}
							</optgroup>
						{/if}
						{#each codes.filter(c => c !== profile.major && c !== 'SSE') as code}
							<option value={code}>{t(departments[code].name, code)}</option>
						{/each}
					</select>
				</label>
				<label>{t('추가전공 적용 요람', 'Program curriculum')}
					<select value={profile.secondaryYear ? profile.secondaryYear + '_' + profile.secondaryTerm : ''}
						onchange={(e) => {
							const [year, term] = e.currentTarget.value.split('_');
							profile.secondaryYear = year ? Number(year) : undefined;
							profile.secondaryTerm = term ? Number(term) as 1 | 3 : undefined;
						}}>
						<option value="">{t('입학 시점', 'At admission')}</option>
						{#each years.filter(year => year >= profile.year) as year}
							{#if year > profile.year || profile.term === 1}<option value={year + '_1'}>{year} {t('봄', 'Spring')}</option>{/if}
							<option value={year + '_3'}>{year} {t('가을', 'Fall')}</option>
						{/each}
					</select>
				</label>
			{/if}
			<div class="flags">
				<label><input type="checkbox" bind:checked={profile.international} />{t('외국인 학생', 'International')}</label>
				<label><input type="checkbox" bind:checked={profile.talent} />{t('특기입학', 'Special talent')}</label>
			</div>
		</div>
	</section>
	{#if storage === 'error'}
		<p role="alert">{t('저장 공간을 사용할 수 없거나 저장된 데이터가 손상되어 변경 사항이 저장되지 않습니다.', 'Storage is unavailable or invalid. Changes will not be saved.')}</p>
	{/if}

	<nav aria-label={t('화면 선택', 'Views')}>
		<button aria-pressed={!showReport} onclick={() => showReport = false}><Icon icon="library_books" size={18} />{t('이수 과목', 'Courses')} {courses.length}</button>
		<button aria-pressed={showReport} onclick={() => showReport = true}><Icon icon="fact_check" size={18} />{t('남은 요건', 'Requirements')} {pending}</button>
	</nav>

	<div class="panes">
		<div class="pane picker" class:hidden={showReport}>
			<CoursePicker bind:this={picker} {t} {index} {failed} retry={loadIndex} {profile} bind:courses />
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
		--field: color-mix(in srgb, var(--surface) 60%, white);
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
	.plan :global(*) { box-sizing: border-box; }
	.plan :global(:where(.pane button)), nav button {
		border: none;
		background: none;
		cursor: pointer;
		color: inherit;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		padding: 0;
	}
	.plan :global(.pane button:disabled) { cursor: default; opacity: .6; }
	.plan :global(:where(.pane button:hover:not(:disabled))) { background-color: var(--tint); }
	.plan :global(.pane button:focus-visible) { outline-offset: -2px; }
	.plan :global(:where(select)), .plan :global(:where(.pane input:not([type=checkbox]))) {
		min-width: 0;
		border: 1px solid var(--line);
		border-radius: 9px;
		min-height: 40px;
		padding: 6px 10px;
		background: light-dark(var(--field), color-mix(in srgb, var(--surface) 96%, white));
		color: var(--on-surface);
		font-weight: 450;
		width: 100%;
		font-size: .93rem;
		text-overflow: ellipsis;
	}
	.overview, .pane { background: var(--surface); border-radius: 16px; overflow: hidden; }
	.overview { margin: 6px 0 16px; }
	.summary {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 44px;
		align-items: center;
		padding: 24px 26px;
		background: linear-gradient(115deg, #393b68, #385d82);
		color: white;
	}
	h2 { font-weight: 700; font-size: 1.65rem; letter-spacing: -.04em; margin: 0; }
	.summary p { margin: 4px 0 0; color: #dbe3f9; font-size: .91rem; }
	.totals { display: flex; align-items: baseline; gap: 6px; justify-content: space-between; color: #e8efff; }
	strong { font-size: 1.75rem; font-weight: 700; margin-left: 5px; color: white; }
	.totals b { font-size: 1.05rem; color: #adf4ec; }
	.track { margin-top: 7px; height: 9px; background: #ffffff40; border-radius: 10px; overflow: hidden; }
	.track span { display: block; background: #93e8d6; height: 100%; transition: width .25s; }
	.inputs { display: flex; flex-wrap: wrap; gap: 14px; padding: 16px 22px; align-items: end; }
	.inputs > label {
		display: grid;
		flex: 1.5 1 155px;
		min-width: 0;
		gap: 3px;
		font-size: .82rem;
		color: var(--muted);
		font-weight: 550;
	}
	.inputs > label:nth-child(-n+2) { flex: 1 1 86px; }
	.flags { display: flex; gap: 4px 12px; flex-wrap: wrap; align-items: center; min-height: 40px; }
	.flags label { display: flex; align-items: center; gap: 5px; font-size: .88rem; cursor: pointer; }
	input[type=checkbox] { accent-color: var(--primary); width: 16px; height: 16px; margin: 0; }
	.panes { display: grid; grid-template-columns: minmax(0, .97fr) minmax(0, 1.03fr); gap: 16px; align-items: start; }
	.picker { position: sticky; top: 10px; }
	nav { display: none; }
	@media (max-width: 840px) {
		.plan { padding-top: 0; }
		.summary { grid-template-columns: 1fr; padding: 16px; gap: 8px; }
		h2 { font-size: 1.35rem; }
		.summary p { font-size: .83rem; margin-top: 1px; }
		strong { font-size: 1.35rem; }
		.track { margin-top: 4px; height: 6px; }
		.inputs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 12px; gap: 8px; }
		.flags { grid-column: 1/-1; min-height: 28px; }
		.overview { margin: 0; }
		nav {
			display: flex;
			position: sticky;
			top: 0;
			z-index: 1;
			background: var(--surface);
			margin: 12px 0;
			border-radius: 12px;
			padding: 4px;
		}
		nav button { flex: 1; font-size: .91rem; border-radius: 9px; min-height: 40px; font-weight: 600; }
		nav button[aria-pressed=true] { background: var(--primary); color: var(--on-primary); }
		.panes { display: block; }
		.picker { position: static; }
		.hidden { display: none; }
		.plan :global(:where(select)), .plan :global(:where(.pane input:not([type=checkbox]))) { font-size: 1rem; }
	}
</style>
