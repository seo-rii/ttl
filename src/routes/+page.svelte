<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { cubicOut } from 'svelte/easing';
	import { Tween, prefersReducedMotion } from 'svelte/motion';
	import { Button, CircularProgress, Icon, Ripple } from 'nunui';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import Card from '#lib/components/Card.svelte';
	import SemesterPicker from '#lib/components/SemesterPicker.svelte';
	import LectureList from '#lib/components/catalog/LectureList.svelte';
	import TimeTable from '#lib/components/timetable/TimeTable.svelte';
	import { getSettings, type MessageKey } from '#lib/settings.svelte.ts';
	import { Planner, setPlanner } from '#lib/state/planner.svelte.ts';
	import semesters from '#lib/core/semesters.json';
	import { decodeShare } from '#lib/core/links.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type View = 'shared' | 'table' | 'list';
	const VIEW_TABS: Record<View, { icon: string; label: MessageKey }> = {
		shared: { icon: 'share', label: 'SHARED_TABLE' },
		table: { icon: 'calendar_view_week', label: 'TABLE' },
		list: { icon: 'format_list_bulleted', label: 'LECTURE_LIST' }
	};

	const settings = getSettings();
	// Seeded with the catalog the load function fetched on the server (or at prerender time).
	// svelte-ignore state_referenced_locally
	const planner = setPlanner(new Planner(settings, data));

	let innerWidth = $state<number>();
	let chosenView = $state<View | null>(null);
	/** The share link's hash never reaches the server, so it is read after hydration. */
	let hash = $state('');

	let l = $derived(settings.messages);
	let shared = $derived.by(() => {
		const identities = decodeShare(hash);
		const lectures = identities && planner.status === 'ready' && planner.resolve(identities);
		return lectures && lectures.length ? lectures : null;
	});
	let mobile = $derived(innerWidth !== undefined && innerWidth < (shared ? 1300 : 1100));
	let width = $derived(mobile ? '100%' : shared ? '520px' : '620px');
	/** On narrow screens only one pane is shown at a time. */
	let views = $derived<View[]>(shared ? ['shared', 'table', 'list'] : ['table', 'list']);
	let view = $derived(chosenView && views.includes(chosenView) ? chosenView : views[0]);
	const indicator = new Tween(0, { easing: cubicOut });
	let position = $derived(Math.min(indicator.current, views.length - 1));

	$effect(() => {
		indicator.set(views.indexOf(view), { duration: mobile && !prefersReducedMotion.current ? 260 : 0 });
	});

	// Read the semester and its share together, including shallow and history navigation.
	$effect(() => {
		const url = page.shallow?.url ?? page.url;
		const requested = url.searchParams.get('semester') ?? semesters.default;
		const valid = semesters.selectable.includes(requested);
		planner.selectSemester(valid ? requested : semesters.default);
		hash = valid ? url.hash : '';
	});

	function selectSemester(semester: string) {
		if (semester === planner.semester) return;
		const url = new URL(location.href);
		url.hash = '';
		if (semester === semesters.default) url.searchParams.delete('semester');
		else url.searchParams.set('semester', semester);
		goto(url, { state: page.state, shallow: true, replace: true, reset: false });
	}

	// Picking a time slot or opening a course history jumps to the list.
	$effect(() => {
		if (planner.slot || planner.history) chosenView = 'list';
	});

	function applyShared() {
		if (shared) planner.replace(shared);
	}
</script>

<svelte:window bind:innerWidth />
{#if planner.catalog && planner.status !== 'error'}
	{@const catalog = planner.catalog}
	{@const refreshing = planner.status === 'loading'}
	<main class:mobile>
		<AppHeader version={catalog.version} compact={mobile} />
		{#if refreshing}<span class="sr-only" role="status">{l.LOADING}</span>{/if}
		<article class:mobile aria-busy={refreshing}>
			{#if shared && (!mobile || view === 'shared')}
				<div class="pane" style:width>
					<TimeTable shared lectures={shared} {mobile} onapply={applyShared} />
				</div>
			{/if}
			{#if !mobile || view === 'table'}
				<div class="pane" style:width inert={refreshing}>
					<TimeTable lectures={planner.selected} {mobile} />
				</div>
			{/if}
			<!-- Keep the user's search, expanded lectures and page when switching tabs. -->
			<div class="pane list" hidden={mobile && view !== 'list'}>
				<section>
					<SemesterPicker semesters={semesters.selectable} onselect={selectSemester} />
					<div inert={refreshing}>
						{#key catalog.semester}
							<LectureList {mobile} />
						{/key}
					</div>
				</section>
			</div>
			{#if mobile}
				<nav aria-label={l.VIEWS} style:--position={position}>
					{#each views as tab, index (tab)}
						{@const label = l[VIEW_TABS[tab].label]}
						<button
							type="button"
							class:highlighted={Math.abs(index - position) < 0.45}
							aria-label={label}
							title={label}
							aria-pressed={view === tab}
							onclick={() => (chosenView = tab)}
						>
							<span class="tab-icon">
								<Icon icon={VIEW_TABS[tab].icon} size={22} outlined={view !== tab} />
							</span>
							<Ripple />
						</button>
					{/each}
				</nav>
			{/if}
		</article>
	</main>
{:else}
	<main class:mobile aria-busy={planner.status === 'loading'}>
		{#if planner.catalog}
			<AppHeader version={planner.catalog.version} compact={mobile} />
		{/if}
		<SemesterPicker semesters={semesters.selectable} onselect={selectSemester} />
		{#if planner.status === 'error'}
			{@render loadError()}
		{:else}
			<CircularProgress indeterminate aria-hidden="true" />
			<span class="sr-only" role="status">{l.LOADING}</span>
		{/if}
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
			--bar-height: 44px;
			--bar-offset: 14px;
			--clearance: calc(var(--bar-height) + var(--bar-offset) + 6px);
			flex-direction: column;
			box-sizing: border-box;
			padding: 0 var(--gutter) 6px;

			.pane {
				box-sizing: border-box;
				flex: 1;
				min-height: 0;
				width: 100%;
				margin: 0;
				background: var(--surface);
				/* Keep the last row and keyboard focus above the floating buttons. */
				padding-bottom: var(--clearance);
				scroll-padding-bottom: var(--clearance);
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

	article [inert] {
		opacity: 0.6;
	}

	nav {
		--tab-width: 52px;
		position: absolute;
		bottom: var(--bar-offset);
		z-index: 1;
		display: flex;
		align-items: center;
		height: var(--bar-height);
		padding-inline: 2px;
		border-radius: 100px;
		background: color-mix(in srgb, var(--surface) 92%, transparent);
		backdrop-filter: blur(20px);
		box-shadow: 0 0 0 1px var(--primary-light2), 0 2px 6px #0001, 0 6px 20px #0002;
	}

	nav::before {
		content: '';
		position: absolute;
		inset: 4px auto 4px 4px;
		width: calc(var(--tab-width) - 4px);
		transform: translateX(calc(var(--tab-width) * var(--position)));
		border-radius: inherit;
		background: var(--primary);
		pointer-events: none;
	}

	nav button {
		position: relative;
		display: grid;
		place-items: center;
		width: var(--tab-width);
		height: 100%;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--on-surface);
		--ripple-color: currentColor;
		--opacity: 0.12;
		cursor: pointer;
		border-radius: inherit;
	}

	nav button.highlighted {
		color: var(--on-primary);
	}

	.tab-icon {
		display: grid;
		transition: transform 280ms cubic-bezier(0.2, 1.5, 0.4, 1);
	}

	nav button[aria-pressed='true'] .tab-icon {
		transform: scale(1.14);
	}

	nav button:active .tab-icon {
		transform: scale(0.92);
		transition-duration: 80ms;
	}
</style>
