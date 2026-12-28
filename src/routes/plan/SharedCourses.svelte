<script lang="ts">
	import { tick } from 'svelte';
	import { Icon } from 'nunui';
	import TakenCourses from './TakenCourses.svelte';
	import { standing, type Planner } from './planner.svelte.ts';

	/** The courses of a shared plan: all of them by term, or those of the chosen requirement. */
	let { planner }: { planner: Planner } = $props();

	let { t } = $derived(planner);
	let row = $derived(planner.rows.find((row) => row.id === planner.filter));
	let section: HTMLElement;

	/** Starts the list over, e.g. for a requirement that was just chosen. */
	export async function open(focus: boolean) {
		await tick();
		section.scrollTo({ top: 0, behavior: 'instant' });
		if (focus) section.focus({ preventScroll: true });
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<section tabindex="-1" aria-label={t('들은 과목', 'Taken courses')} bind:this={section}>
	{#if row}
		<div class="head">
			<button type="button" class="icon-button" aria-label={t('들은 과목 모두 보기', 'Show all courses')} onclick={() => planner.show('')}>
				<Icon icon="arrow_back" size={22} />
			</button>
			<h3>{row.label}</h3>
			<span>{standing(row, planner).text}</span>
		</div>
		{#if row.needs.length}<p>{t('남은 과목', 'Still to take')}: {row.needs.map((need) => planner.needTitle(need)).join(', ')}</p>{/if}
		{#each row.review ?? [] as note}<p>{note}</p>{/each}
		<div class="courses"><TakenCourses {planner} courses={row.used} readonly /></div>
	{:else}
		<div class="head all">
			<h3>{t('들은 과목', 'Taken courses')}</h3>
			<span>{planner.courses.length}</span>
		</div>
		<TakenCourses {planner} readonly />
	{/if}
</section>

<style>
	section {
		position: absolute;
		inset: 0;
		padding: 10px 12px calc(96px + env(safe-area-inset-bottom));
		overflow-y: auto;
		scrollbar-width: none;
		outline: 0;
	}

	.head {
		display: flex;
		align-items: center;
		gap: 4px;
		min-height: 44px;

		span {
			margin-left: 3px;
			font-size: 14px;
			font-weight: 500;
			color: var(--text-muted);
			font-variant-numeric: tabular-nums;
			white-space: nowrap;
		}
	}

	.all {
		padding-left: 8px;
	}

	h3 {
		margin: 0;
		font-size: 17px;
		font-weight: 700;
		line-height: 22px;
		letter-spacing: -0.03em;
	}

	.icon-button {
		flex: none;
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		padding: 0;
		border-radius: 50%;
	}

	p {
		margin: 0;
		padding: 0 8px 4px;
		font-size: 14px;
		line-height: 1.45;
		color: var(--text-soft);
		word-break: keep-all;
	}

	.courses {
		padding-top: 8px;
	}

	@media (min-width: 1100px) {
		section {
			padding: 14px 12px 10px;
			scrollbar-width: thin;
			scrollbar-color: var(--fill-strong) transparent;
		}
	}
</style>
