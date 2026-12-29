<script lang="ts">
	import { Checkbox, type SelectOption } from 'nunui';
	import Dropdown from '#lib/components/Dropdown.svelte';
	import { departments, minorPrograms, type Department, type MinorProgram, type Path, type Profile } from '#lib/graduation/model.ts';
	import { years } from '#lib/graduation/storage.ts';
	import type { Planner } from '../planner.svelte.ts';
	import { pathNames } from './paths.ts';

	let { planner, sheet, hideMet = $bindable() }: { planner: Planner<Profile>; sheet: boolean; hideMet: boolean } = $props();

	let { t, profile } = $derived(planner);
	let second = $derived(profile.path === 'minor' || profile.path === 'double');
	const entryYears = years.map((year) => ({ value: year, label: String(year) }));
	let terms = $derived([
		{ value: 1, label: t('봄', 'Spring') },
		{ value: 3, label: t('가을', 'Fall') }
	]);
	let majors = $derived((Object.keys(departments) as Department[]).map((code) => ({
		value: code, label: t(departments[code].name, code), searchText: code + ' ' + departments[code].name
	})));
	let paths = $derived(Object.entries(pathNames(profile, t)).map(([value, label]) => ({ value, label })));
	let additional = $derived<SelectOption[]>([
		...(profile.path === 'minor' ? Object.entries(minorPrograms).map(([code, program]) => ({
			value: code, label: t(program.ko, program.en), subtitle: t('부전공 프로그램', 'Minor program'),
			searchText: [code, program.ko, program.en].join(' ')
		})) : []),
		...majors.filter(({ value }) => value !== profile.major && value !== 'SSE')
	]);
	let curricula = $derived([
		{ value: '', label: t('입학 시점', 'At admission') },
		...years.flatMap((year) => terms
			.filter((term) => year > profile.year || (year === profile.year && term.value >= profile.term))
			.map((term) => ({ value: year + '_' + term.value, label: t(year + ' ' + term.label, term.label + ' ' + year) })))
	]);
	let noResultText = $derived(t('검색 결과 없음', 'No results'));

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
</script>

{#snippet choice(name: string, options: SelectOption[], value: SelectOption['value'], onselect: (value: SelectOption['value']) => void, search = false)}
	<div class="row">
		<span aria-hidden="true">{name}</span>
		<Dropdown look="quiet" end {name} {options} {value} {onselect} {sheet} {search} {noResultText} minWidth="220px" />
	</div>
{/snippet}

<div class="settings" class:sheet>
	<h3>{t('내 정보', 'About me')}</h3>
	{@render choice(t('입학 연도', 'Entry year'), entryYears, profile.year, (value) => {
		profile.year = Number(value);
		resetCurriculum();
	})}
	{@render choice(t('입학 학기', 'Entry term'), terms, profile.term, (value) => {
		profile.term = Number(value) as 1 | 3;
		resetCurriculum();
	})}
	{@render choice(t('주전공', 'Major'), majors, profile.major, (value) => chooseMajor(value as Department), true)}
	{@render choice(t('추가전공', 'Program'), paths, profile.path, (value) => {
		profile.path = value as Path;
		profile.minorProgram = undefined;
	})}
	{#if second}
		{@render choice(profile.path === 'double' ? t('복수전공 학과', 'Second major') : t('부전공 학과', 'Minor'), additional,
			profile.minorProgram ?? profile.secondary, (value) => chooseSecondary(String(value)), true)}
		{@render choice(t('추가전공 적용 요람', 'Program curriculum'), curricula,
			profile.secondaryYear ? profile.secondaryYear + '_' + profile.secondaryTerm : '', (value) => chooseCurriculum(String(value)), true)}
	{/if}
	<div class="flags">
		<Checkbox id="international" label={t('외국인 학생', 'International student')} bind:checked={profile.international} />
		<Checkbox id="talent" label={t('특기입학', 'Special talent admission')} bind:checked={profile.talent} />
		<Checkbox id="hide-met" label={t('충족한 요건 숨기기', 'Hide met requirements')} bind:checked={hideMet} />
	</div>
</div>

<style>
	.settings {
		width: 340px;
		padding: 10px 6px 10px 12px;
		font-size: 15px;
	}

	.sheet {
		width: auto;
		padding: 0 4px;
		font-size: 16px;
	}

	h3 {
		margin: 0 0 6px;
		padding: 4px 4px 0;
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.03em;
	}

	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		min-height: 44px;
		padding-left: 4px;

		> span {
			flex: none;
			color: var(--text-muted);
			font-weight: 500;
		}

		> :global(*:last-child) {
			min-width: 0;
			font-weight: 600;
		}
	}

	.flags {
		display: grid;
		justify-items: start;
		margin-top: 6px;
		padding: 8px 0 0 4px;
		border-top: 1px solid var(--separator);
		font-weight: 500;
	}
</style>
