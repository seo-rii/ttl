<script lang="ts">
	import { getSchool } from '../../school.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import type { Lecture } from '../../core/types.ts';

	let { lecture }: { lecture: Lecture } = $props();

	const school = getSchool();
	const planner = getPlanner();
	let dept = $derived(lecture.dept === undefined ? undefined : planner.catalog?.deptMap[lecture.dept]);
</script>

<!-- "전산 CS.20004". In English the letters of the code are the abbreviation. -->
<span title={dept}>
	{#if dept}<span class="sr-only">{dept}</span>{#if planner.catalog?.locale === 'ko'}<span aria-hidden="true">{school.shortDept(dept)}</span>{/if}{/if}
	{lecture.code}</span>
