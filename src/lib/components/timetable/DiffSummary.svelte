<script lang="ts">
	import CourseChip from '../CourseChip.svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { fill } from '../../string/fill.ts';
	import { differs, type CourseDiff } from '../../core/lectures.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		/** How the timetable beside the user's current one differs from that. */
		diff: CourseDiff;
		/** The colours in the timetable that this is in. */
		hueOf: (lecture: Lecture) => number;
		/** Which of the two it is in. The other one says itself what only it has, unless this one is `alone` on the screen. */
		own?: boolean;
		alone?: boolean;
		/** The one beside the current one is not the user's. */
		shared?: boolean;
	}

	let { diff, hueOf, own = false, alone = false, shared = false }: Props = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);

	/** "A → B", unless the sections are not told apart by letters. */
	const letters = (from: Lecture, to: Lecture) => (from.group && to.group && from.group !== to.group ? `${from.group} → ${to.group}` : undefined);

	let rows = $derived([
		{ label: l.ONLY_HERE, courses: (own ? diff.removed : diff.added).map((lecture) => ({ lecture, hue: hueOf(lecture), note: undefined })) },
		{ label: shared ? l.ONLY_MINE : l.ONLY_CURRENT, courses: (alone ? diff.removed : []).map((lecture) => ({ lecture, hue: planner.hueOf(lecture), note: undefined })) },
		{ label: l.OTHER_SECTION, courses: (own ? [] : diff.moved).map(([from, to]) => ({ lecture: to, hue: hueOf(to), note: letters(from, to) })) }
	].filter(({ courses }) => courses.length));
</script>

{#if rows.length}
	<dl class:alone>
		{#each rows as { label, courses } (label)}
			<div>
				<dt>{label}</dt>
				{#each courses as { lecture, hue, note } (lecture)}
					<dd>
						<CourseChip
							small
							title={lecture.title}
							{hue}
							{note}
							aria-label={fill(l.COURSE_INFO, { title: [lecture.title, note].filter(Boolean).join(' ') })}
							aria-haspopup="dialog"
							onclick={({ currentTarget }) => planner.showDetails(lecture, currentTarget)}
						/>
					</dd>
				{/each}
			</div>
		{/each}
	</dl>
{:else if !own && !differs(diff)}
	<p>{l.NO_DIFFERENCE}</p>
{/if}

<style>
	dl,
	p {
		margin: 0;
		padding: 6px 10px 6px 18px;
		font-size: 13px;
		line-height: 26px;
		color: var(--text-muted);
	}

	dl {
		--label: 62px;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 5px;

		&.alone {
			--label: 92px;
		}

		&:lang(en) {
			--label: 90px;
		}
	}

	/* Courses that do not fit beside the label go on below the first ones. */
	div {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		padding-left: var(--label);
	}

	dt {
		width: var(--label);
		margin-left: calc(-1 * var(--label));
		margin-right: -4px;
	}

	dd {
		display: flex;
		min-width: 0;
		max-width: 100%;
		margin: 0;
	}

	@media (min-width: 1100px) {
		dl,
		p {
			padding-block: 2px 5px;
		}
	}
</style>
