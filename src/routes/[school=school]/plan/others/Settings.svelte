<script lang="ts">
	import { Checkbox, type SelectOption } from 'nunui';
	import Dropdown from '#lib/components/Dropdown.svelte';
	import { UNLISTED, type SchoolProfile, type SchoolReport } from '#lib/graduation/school/evaluate.ts';
	import type { Graduation } from '#lib/graduation/school/format.ts';
	import { pathsOf, secondsOf, tidyProfile } from '#lib/graduation/school/storage.ts';
	import type { Planner } from '../planner.svelte.ts';

	let { planner, sheet, hideMet = $bindable() }: { planner: Planner<SchoolProfile, SchoolReport>; sheet: boolean; hideMet: boolean } = $props();

	let { t, profile, rules } = $derived(planner);
	let { graduation } = $derived(rules as typeof rules & { graduation: Graduation });
	let years = $derived(rules.years.map((year) => ({ value: year, label: String(year) })));
	let second = $derived(graduation.paths[profile.path].second);
	let paths = $derived(pathsOf(graduation, profile).map((id) => {
		const { ko, en } = graduation.paths[id].name;
		return { value: id, label: t(ko, en ?? ko) };
	}));

	/** Departments with their college below, which the search finds too. Those without data for the year say so. */
	function options(ids: string[], hasData: (id: string) => boolean): SelectOption[] {
		return ids.map((id) => {
			const { name, college = '' } = graduation.departments[id];
			const place = graduation.colleges?.[college]?.name;
			// The rows of some colleges differ by department, and have its name behind theirs.
			const where = (place ? t(place.ko, place.en ?? place.ko) : college).replace(/\s*\(.*\)$/, '');
			return {
				value: id, label: t(name.ko, name.en ?? name.ko),
				subtitle: [where, !hasData(id) && t('자료 없음', 'No data')].filter(Boolean).join(' · ') || undefined,
				searchText: [name.ko, name.en, where].filter(Boolean).join(' ')
			};
		});
	}

	const cohort = (id: string) => graduation.departments[id].cohorts.find(({ from, to }) => profile.year >= from && profile.year <= (to ?? Infinity));
	let departments = $derived(options(
		Object.keys(graduation.departments).filter((id) => !graduation.departments[id].secondOnly),
		(id) => Object.values(cohort(id)?.paths ?? {}).some(({ major }) => major != null)
	));
	let seconds = $derived([
		...options(secondsOf(graduation, profile), (id) => (graduation.paths[profile.path].minor ? cohort(id)?.asMinor : cohort(id)?.asDouble)?.major != null),
		{ value: UNLISTED, label: t('목록에 없는 전공', 'Not in the list') }
	]);

	function enter(change: Partial<SchoolProfile>) {
		planner.enter(tidyProfile(graduation, { ...profile, ...change }));
	}
</script>

{#snippet choice(name: string, options: SelectOption[], value: SelectOption['value'], onselect: (value: SelectOption['value']) => void, search = false, label?: string)}
	<div class="row">
		<span aria-hidden="true">{name}</span>
		<Dropdown look="quiet" end {name} {options} {value} {label} {onselect} {sheet} {search} minWidth="260px"
			searchPlaceholder={t('학과, 단과대학', 'Department or college')} noResultText={t('검색 결과 없음', 'No results')} />
	</div>
{/snippet}

<div class="settings" class:sheet>
	<h3>{t('내 정보', 'About me')}</h3>
	{@render choice(t('입학 연도', 'Entry year'), years, profile.year, (value) => enter({ year: Number(value) }))}
	{@render choice(t('주전공', 'Major'), departments, profile.department, (value) => enter({ department: String(value) }), true)}
	{@render choice(t('이수 과정', 'Path'), paths, profile.path, (value) => enter({ path: String(value) }))}
	{#if second}
		{@render choice(t('제2전공', 'Second major'), seconds, profile.second || null, (value) => enter({ second: String(value) }), true,
			profile.second ? undefined : t('선택', 'Choose'))}
	{/if}
	<div class="flags">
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
