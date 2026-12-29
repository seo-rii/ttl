<script lang="ts">
	import { Icon } from 'nunui';
	import type { Need, Requirement } from '#lib/graduation/model.ts';
	import { standing, type Planner } from './planner.svelte.ts';

	/** The chosen requirement above its courses: what is missing, piece by piece, and what to check. */
	let { planner, row }: { planner: Planner; row: Requirement } = $props();

	let { t, need } = $derived(planner);
	let { About } = $derived(planner.rules.parts);
	const id = (need: Need) => need.options?.join() || need.label;
	/** Whether it is known which courses would do. */
	const isListed = (need: Need) => !!(need.options?.length || need.match);
	const isChosen = (other: Need) => !!need && id(need) === id(other);
	// A condition that was just met stays until something else is chosen, along with its courses.
	let choices = $derived.by(() => {
		const open = row.needs.filter(isListed);
		return need && !open.some(isChosen) ? [need, ...open] : open;
	});
	let rules = $derived(row.needs.filter((other) => !isListed(other)));
</script>

<div class="detail">
	<h3>{row.label}</h3>
	<p class="left">{standing(row, planner).text}</p>
	{#each rules as rule}<p>{rule.label}</p>{/each}
	{#each row.review ?? [] as note}
		<p class="note" class:quiet={About}><Icon icon="info" size={17} /><span>{note}</span></p>
	{/each}
	{#if choices.length}
		<ul aria-label={t('남은 과목', 'Still to take')}>
			{#each choices as choice (id(choice) + choice.label)}
				<li>
					<button type="button" class="press" aria-pressed={isChosen(choice)}
						onclick={() => planner.show(row.id, isChosen(choice) ? undefined : choice)}>{planner.needTitle(choice)}</button>
				</li>
			{/each}
		</ul>
	{/if}
	{#if About}<About {planner} {row} />{/if}
</div>

<style>
	.detail {
		padding: 13px 8px 0;
		font-size: 14px;
		font-weight: 500;
		line-height: 1.45;
		word-break: keep-all;
	}

	h3 {
		margin: 0;
		/* Clear of the filter button beside it. */
		padding-right: 190px;
		font-size: 17px;
		font-weight: 700;
		line-height: 22px;
		letter-spacing: -0.03em;
	}

	p {
		margin: 3px 0 0;
		color: var(--text-soft);
	}

	.left {
		color: var(--text-muted);
	}

	.note {
		display: flex;
		gap: 5px;
		color: var(--hot);

		/* Of rules that every student has to look at, not of mistakes. */
		&.quiet {
			color: inherit;
		}

		> :global(.notranslate) {
			flex: none;
			margin-top: 1px;
		}
	}

	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin: 10px -4px 0;
		padding: 0;
		list-style: none;
	}

	button {
		min-height: 36px;
		padding: 5px 13px;
		border-radius: 18px;
		background: var(--card-raised);
		color: var(--text-soft);
		font-size: 14px;
		font-weight: 500;
		line-height: 1.25;
		letter-spacing: -0.02em;
		text-align: left;

		&[aria-pressed='true'] {
			background: var(--primary-soft);
			color: var(--primary);
		}
	}

	@media (min-width: 1100px) {
		.detail {
			padding-top: 16px;
		}

		button {
			min-height: 32px;
			padding: 4px 12px;
			border-radius: 16px;
			background: var(--fill);

			&:hover {
				background: var(--fill-strong);
			}
		}
	}
</style>
