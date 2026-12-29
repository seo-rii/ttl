<script lang="ts">
	import { Checkbox } from 'nunui';
	import type { SchoolProfile, SchoolReport } from '#lib/graduation/school/evaluate.ts';
	import type { Planner } from '../planner.svelte.ts';
	import Source from './Source.svelte';

	/** What no course shows, such as a thesis or language scores. The student ticks it off. */
	let { planner }: { planner: Planner<SchoolProfile, SchoolReport> } = $props();

	let { t, report } = $derived(planner);
	let asked = $derived(report.conditions.filter(({ none }) => !none));
	let done = $derived(asked.filter(({ done }) => done).length);
	/** Each document once, with all its pages. */
	let sources = $derived([...new Set(report.conditions.map(({ source }) => source))].map((source) => ({
		source, page: [...new Set(report.conditions.flatMap((cited) => (cited.source === source && cited.page?.split(/, */)) || []))].join(', ') || undefined
	})));
</script>

{#if report.conditions.length}
	<section class="conditions" aria-label={t('졸업조건', 'Other conditions')}>
		<h3>{t('졸업조건', 'Other conditions')}<span>{done} / {asked.length}</span></h3>
		<ul>
			{#each report.conditions as condition (condition.id)}
				<li>
					{#if condition.none}
						<span class="none">{condition.label}</span>
					{:else}
						<Checkbox checked={condition.done} label={condition.label} onchange={(event) => planner.tick(condition.id, event.currentTarget.checked)} />
					{/if}
					{#if condition.detail}<p>{condition.detail}</p>{/if}
				</li>
			{/each}
		</ul>
		<div class="sources">
			{#each sources as cited (cited.source)}<Source {planner} {cited} />{/each}
		</div>
	</section>
{/if}

<style>
	section {
		box-sizing: border-box;
		margin-top: 10px;
		padding: 13px 16px 14px;
		border-radius: 22px;
		background: var(--card-solid);
	}

	h3 {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin: 0 0 6px;
		font-size: 16px;
		font-weight: 650;
		letter-spacing: -0.03em;

		span {
			font-size: 14px;
			font-weight: 500;
			color: var(--text-muted);
			font-variant-numeric: tabular-nums;
		}
	}

	ul {
		display: grid;
		gap: 8px 24px;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 14.5px;
		font-weight: 500;
		letter-spacing: -0.02em;
	}

	li {
		/* The box has room around it. */
		margin-left: -6px;

		/* A label of several lines stays beside its box. */
		> :global(main) {
			display: flex;
			align-items: flex-start;

			> :global(label) {
				padding-top: 2.5px;
			}
		}
	}

	p {
		/* Below the label of the box. */
		margin: 1px 0 0;
		padding-left: 28px;
		font-size: 12.5px;
		font-weight: 450;
		line-height: 1.4;
		color: var(--text-muted);
		word-break: keep-all;
		overflow-wrap: anywhere;
	}

	.sources {
		display: grid;
		gap: 2px;
		margin-top: 10px;
		font-size: 12.5px;
		line-height: 1.4;
		color: var(--text-muted);
	}

	.none {
		padding-left: 28px;
		color: var(--text-muted);
	}

	@media (min-width: 1100px) {
		/* The cards leave room for these. */
		:global(.cards:has(+ .conditions)) {
			grid-auto-rows: auto;
			height: auto;
		}

		section {
			padding: 14px 18px 15px;
			background: var(--card);
			box-shadow: inset 0 0 0 1px var(--card-rim);
		}

		h3 {
			font-size: 15.5px;
		}

		ul {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
