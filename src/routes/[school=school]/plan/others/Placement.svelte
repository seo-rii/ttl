<script lang="ts">
	import Dropdown from '#lib/components/Dropdown.svelte';
	import type { Course } from '#lib/graduation/model.ts';
	import type { SchoolProfile, SchoolReport } from '#lib/graduation/school/evaluate.ts';
	import type { Planner } from '../planner.svelte.ts';

	/** What the course counts towards. It can be put somewhere else, as a catalog only knows the category of the department that offers it. */
	let { planner, course }: { planner: Planner<SchoolProfile, SchoolReport>; course: Course } = $props();

	let { t } = $derived(planner);
	let places = $derived(planner.counter.places ?? []);
	/** Another profile may not have that requirement. */
	let place = $derived(places.some(({ id }) => id === course.place) ? course.place : '');
	let current = $derived(places.find(({ id }) => id === planner.category(course))?.label ?? t('총학점만', 'Total only'));
	let options = $derived([{ value: '', label: t('자동', 'Automatic') }, ...places.map(({ id, label }) => ({ value: id, label }))]);
</script>

<div class="placement">
	<Dropdown look="quiet" name={t('반영할 요건', 'Counts towards')} {options} value={place} label={current + (place ? t(' · 직접 지정', ' · by hand') : '')} minWidth="240px"
		onselect={(value) => planner.change(course, { place: String(value) || undefined })} />
</div>

<style>
	.placement {
		margin-top: -4px;
		padding: 0 16px 8px;
		font-size: 13.5px;
		font-weight: 500;
		color: var(--text-muted);
	}

	@media (min-width: 1100px) {
		.placement {
			margin-top: -6px;
			padding: 0 8px 5px;
			font-size: 13px;
		}
	}
</style>
