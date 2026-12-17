<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { Button, CircularProgress, Icon } from 'nunui';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import Card from '#lib/components/Card.svelte';
	import SemesterPicker from '#lib/components/SemesterPicker.svelte';
	import LectureList from '#lib/components/catalog/LectureList.svelte';
	import TimeTable from '#lib/components/timetable/TimeTable.svelte';
	import { messages, type MessageKey } from '#lib/settings.svelte.ts';
	import { Planner, setPlanner } from '#lib/state/planner.svelte.ts';
	import semesters from '#lib/core/semesters.json';
	import { decodeShare } from '#lib/core/links.ts';

	type View = 'shared' | 'table' | 'list';
	const VIEW_TABS: Record<View, { icon: string; label: MessageKey }> = {
		shared: { icon: 'share', label: 'SHARED_TABLE' },
		table: { icon: 'calendar_view_week', label: 'TABLE' },
		list: { icon: 'format_list_bulleted', label: 'LECTURE_LIST' }
	};

	// The semesters are written by the crawler at build time from the catalogs KAIST has published.
	const planner = setPlanner(new Planner(semesters.default));

	let innerWidth = $state<number>();
	let chosenView = $state<View | null>(null);

	let l = $derived(messages());
	let shared = $derived.by(() => {
		const identities = decodeShare(page.url.hash);
		return identities && planner.resolve(identities);
	});
	let mobile = $derived(innerWidth !== undefined && innerWidth < (shared ? 1300 : 1100));
	let width = $derived(mobile ? '100%' : shared ? '520px' : '620px');
	/** On narrow screens only one pane is shown at a time. */
	let views = $derived<View[]>(shared ? ['shared', 'table', 'list'] : ['table', 'list']);
	let view = $derived(chosenView && views.includes(chosenView) ? chosenView : views[0]);

	// Picking a time slot or opening a course history jumps to the list.
	$effect(() => {
		if (planner.slot || planner.history) chosenView = 'list';
	});

	function applyShared() {
		if (!shared) return;
		planner.replace(shared);
		goto('#');
	}
</script>

<svelte:window bind:innerWidth />
{#if planner.catalog}
	{@const catalog = planner.catalog}
	<main class:mobile>
		<AppHeader version={catalog.version} compact={mobile} />
		{#if planner.status === 'error'}
			{@render loadError()}
		{/if}
		<article class:mobile>
			{#if shared && (!mobile || view === 'shared')}
				<div class="pane" style:width>
					<TimeTable shared lectures={shared} {mobile} onapply={applyShared} />
				</div>
			{/if}
			{#if !mobile || view === 'table'}
				<div class="pane" style:width>
					<TimeTable lectures={planner.selected} {mobile} />
				</div>
			{/if}
			<!-- Keep the user's search, expanded lectures and page when switching tabs. -->
			<div class="pane list" hidden={mobile && view !== 'list'}>
				<section>
					<SemesterPicker semesters={semesters.selectable} />
					{#key planner.semester}
						<LectureList {mobile} />
					{/key}
				</section>
			</div>
			{#if mobile}
				<nav aria-label={l.VIEWS}>
					{#each views as tab}
						<button
							type="button"
							onclick={() => (chosenView = tab)}
							aria-pressed={view === tab}
						>
							<Icon icon={VIEW_TABS[tab].icon} size={21} outlined={view !== tab} />
							{l[VIEW_TABS[tab].label]}
						</button>
					{/each}
				</nav>
			{/if}
		</article>
	</main>
{:else if planner.status === 'error'}
	<main>{@render loadError()}</main>
{:else}
	<main aria-busy="true">
		<CircularProgress indeterminate aria-hidden="true" />
		<span class="sr-only" role="status">{l.LOADING}</span>
	</main>
{/if}

{#snippet loadError()}
	<div role="alert">
		<Card tone="secondary" class="load-error">
			<span>{l.LOAD_FAILED}</span>
			<Button small onclick={() => planner.retry()}>{l.RETRY}</Button>
		</Card>
	</div>
{/snippet}

<style>
	main {
		--content-width: 90%;
		--gutter: 12px;
		box-sizing: border-box;
		width: 100%;
		height: 100%;
		height: 100dvh;
		padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;

		&.mobile {
			--content-width: 100%;
			--gutter: clamp(6px, 2vw, 14px);
		}
	}

	article {
		width: var(--content-width);
		flex: 1;
		min-height: 0;
		padding-bottom: var(--gutter);
		position: relative;
		display: flex;
		flex-direction: row;
		justify-content: center;
		align-items: center;

		&.mobile {
			flex-direction: column;
			box-sizing: border-box;
			padding: 0 var(--gutter);
			gap: 6px;

			.pane {
				flex: 1;
				min-height: 0;
				width: 100%;
				margin: 0;
			}

			section {
				padding-inline: 10px;
			}
		}
	}

	.pane {
		height: 100%;
		position: relative;
		margin-inline: var(--gutter);
		min-width: 0;
		overflow-y: auto;
		max-width: 100%;
		border-radius: 12px;

		&.list {
			flex: 1;
			min-height: 0;
			background: var(--surface);
		}

		section {
			position: relative;
			padding: 0 12px 12px 12px;
		}
	}

	article:not(.mobile) .pane.list {
		min-width: 360px;
	}

	:global(.load-error) {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	nav {
		flex: none;
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		gap: 4px;
		padding: 4px;
		margin-bottom: 6px;
		width: min(100%, 620px);
		box-sizing: border-box;
		border-radius: 15px;
		background: var(--surface);
	}

	nav button {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		gap: 7px;
		padding: 4px;
		cursor: pointer;
		border: none;
		border-radius: 11px;
		background: transparent;
		color: var(--on-surface);
		font-size: 0.9rem;
		font-weight: 500;

		&[aria-pressed='true'] {
			background: var(--primary);
			color: var(--on-primary);
		}
	}

	@media (max-width: 440px) {
		nav:has(> :nth-child(3)) button {
			flex-direction: column;
			gap: 2px;
			font-size: 0.75rem;
		}
	}
</style>
