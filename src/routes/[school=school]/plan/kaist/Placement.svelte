<script lang="ts">
	import { Checkbox } from 'nunui';
	import type { Course, Profile } from '#lib/graduation/model.ts';
	import { canPreferProgram, programKey } from '#lib/graduation/simulator.ts';
	import type { Planner } from '../planner.svelte.ts';

	/** Courses that count for the major and the program can be given to the program first. */
	let { planner, course }: { planner: Planner<Profile>; course: Course } = $props();

	let { t, profile } = $derived(planner);
</script>

{#if canPreferProgram(profile, course, t)}
	<div class="prefer">
		<Checkbox checked={course.preferredProgram === programKey(profile)}
			label={t('추가전공에 먼저 반영', 'Count towards the additional program first')}
			onchange={(event) => planner.change(course, { preferredProgram: event.currentTarget.checked ? programKey(profile) : undefined })} />
	</div>
{/if}

<style>
	.prefer {
		padding: 0 16px 10px;
		font-size: 14px;
	}

	@media (min-width: 1100px) {
		.prefer {
			padding: 0 8px 8px;
		}
	}
</style>
