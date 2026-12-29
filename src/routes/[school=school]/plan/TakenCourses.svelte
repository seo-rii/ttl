<script lang="ts">
	import { Icon } from 'nunui';
	import type { Course } from '#lib/graduation/model.ts';
	import { getSettings } from '#lib/settings.svelte.ts';
	import { fill } from '#lib/string/fill.ts';
	import type { Planner } from './planner.svelte.ts';

	/** Courses that were added, whatever the term. Without `courses`, the whole plan by term. */
	let { planner, courses, readonly = false }: {
		planner: Planner;
		courses?: Course[];
		/** Someone else's plan: only the list. */
		readonly?: boolean;
	} = $props();

	const settings = getSettings();
	let { t } = $derived(planner);
	let { Placement, placedBeside } = $derived(planner.rules.parts);
	/** A requirement holds copies with canonical codes; show what is saved. */
	let saved = $derived(courses?.flatMap((course) => planner.taken.get(planner.key(course)) ?? []) ?? planner.courses);
	let terms = $derived(courses
		? [{ term: '', courses: saved }]
		: [...new Set(saved.map((course) => course.semester))].sort().reverse()
			.map((term) => ({ term, courses: saved.filter((course) => course.semester === term) })));
</script>

{#each terms as { term, courses } (term)}
	{#if term}
		<h4>
			{#if readonly}{planner.termLabel(term)}{:else}
				<button type="button" class="press" onclick={() => planner.goTo(term)}>{planner.termLabel(term)}</button>
			{/if}
			<span>{planner.credits(courses)}</span>
		</h4>
	{/if}
	<ul class="striped">
		{#each courses as course (planner.key(course))}
			{@const title = planner.title(course)}
			<li>
				<div class="entry">
					<div class="text">
						<span class="title">{title}</span>
						<span>{[course.code, course.old, planner.credits([course]), !term && planner.termLabel(course.semester)].filter(Boolean).join(' · ')}</span>
					</div>
					{#if !readonly}
						{#if placedBeside}<Placement {planner} {course} />{/if}
						<button type="button" class="icon-button" aria-label={fill(settings.messages.DROP_COURSE, { title })} onclick={() => planner.remove(course)}>
							<Icon icon="close" size={18} />
						</button>
					{/if}
				</div>
				{#if !readonly && !placedBeside}<Placement {planner} {course} />{/if}
			</li>
		{/each}
	</ul>
{:else}
	<p class="empty">{settings.messages.EMPTY_TABLE}</p>
{/each}
{#if !readonly && !courses && saved.length}
	<div class="clear">
		<button type="button" class="press" onclick={() => planner.clear()}>{t('모두 삭제', 'Remove all')}</button>
	</div>
{/if}

<style>
	.empty {
		margin: 0;
		padding: 66px 16px 40px;
		font-size: 15px;
		line-height: 1.45;
		text-align: center;
		color: var(--text-muted);
	}

	h4 {
		display: flex;
		align-items: baseline;
		gap: 7px;
		margin: 0;
		padding: 13px 8px 8px;
		font-size: 15.5px;
		font-weight: 650;
		letter-spacing: -0.03em;

		button {
			padding: 0;
			font-weight: inherit;
			letter-spacing: inherit;
		}

		span {
			font-size: 14px;
			font-weight: 500;
			color: var(--text-muted);
			font-variant-numeric: tabular-nums;
		}
	}

	ul {
		margin: 0;
		padding: 0;
		border-radius: 22px;
		overflow: hidden;
		list-style: none;
		background: var(--card-solid);

		> li {
			border-radius: 0;
		}
	}

	.entry {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 60px;
		padding: 0 8px 0 16px;
	}

	.text {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 2px;
		padding: 8px 0;
		line-height: 1.22;
		letter-spacing: -0.02em;

		span {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-size: 13.5px;
			color: var(--text-muted);
			font-variant-numeric: tabular-nums;
		}

		.title {
			font-size: 16px;
			font-weight: var(--title-weight);
			color: var(--text);
		}
	}

	.icon-button {
		flex: none;
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		padding: 0;
		border-radius: 50%;
		color: var(--text-muted);
	}

	.clear {
		display: flex;
		justify-content: center;
		padding-top: 10px;

		button {
			height: 40px;
			padding: 0 14px;
			border-radius: 20px;
			font-size: 14px;
			font-weight: 550;
			color: var(--hot);

			&:hover {
				background: var(--fill);
			}
		}
	}

	@media (min-width: 1100px) {
		ul {
			border-radius: 0;
			overflow: visible;
			background: none;

			> li {
				border-radius: 12px;
			}
		}

		.entry {
			min-height: 48px;
			padding: 0 6px 0 8px;
		}

		.text {
			gap: 0;
			padding: 5px 0;

			span {
				font-size: 12.5px;
			}

			.title {
				font-size: 15px;
			}
		}

		.icon-button {
			width: 34px;
			height: 34px;
		}
	}
</style>
