<script lang="ts">
	import type { SelectOption } from 'nunui';
	import Dropdown from '../Dropdown.svelte';
	import TimeFilter from './TimeFilter.svelte';
	import type { Filters } from './filters.ts';
	import { getSchool } from '../../school.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { SORT_MODES, sortedDepartments } from '../../core/catalog.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		filters: Filters;
		/** What the other filters leave to choose from by time. */
		courses: Lecture[];
		mobile?: boolean;
	}

	let { filters = $bindable(), courses, mobile = false }: Props = $props();

	const school = getSchool();
	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
	let deptMap = $derived(planner.catalog?.deptMap ?? {});
	let deptOptions = $derived<SelectOption[]>([
		{ value: null, label: l.ALL_DEPTS },
		...sortedDepartments(deptMap).map((id) => ({ value: id, label: deptMap[id] }))
	]);
	let typeOptions = $derived<SelectOption[]>([
		{ value: null, label: l.ALL_TYPES },
		...school.types[settings.locale].map((type) => ({ value: type, label: type }))
	]);
	let sortOptions = $derived<SelectOption[]>(
		SORT_MODES.map((mode, index) => ({
			value: index,
			label: `${mode.by === 'code' ? l.CODE : l.COMPETITIVE} · ${mode.descending ? l.DESCENDING : l.ASCENDING}`
		})).slice(0, school.competition ? undefined : 2)
	);

	// The type filter stores a translated label, so reset it when switching languages.
	$effect.pre(() => {
		if (filters.type && !typeOptions.some((option) => option.value === filters.type)) filters.type = null;
	});
</script>

<!-- Phones have no room for "all types", and the name alone says as much. -->
<Dropdown name={l.TYPE} options={typeOptions} bind:value={filters.type} active={!!filters.type} label={mobile && !filters.type ? l.TYPE : undefined} end />
<Dropdown
	name={l.DEPT}
	options={deptOptions}
	bind:value={filters.dept}
	active={!!filters.dept}
	label={mobile && !filters.dept ? l.DEPT : undefined}
	end
	search
	noResultText={l.NO_DEPARTMENTS}
	minWidth="240px"
	sheet={mobile}
/>
<TimeFilter bind:fits={filters.fits} bind:timed={filters.timed} {courses} {mobile} />
<Dropdown
	name={l.SORT_BY}
	icon="swap_vert"
	options={sortOptions}
	bind:value={() => filters.sortMode, (value) => (filters.sortMode = Number(value))}
	active={filters.sortMode !== 0}
	end
/>
