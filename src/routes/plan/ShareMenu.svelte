<script lang="ts">
	import Dropdown from '#lib/components/Dropdown.svelte';
	import ShareLink from '#lib/components/timetable/ShareLink.svelte';
	import { getSettings } from '#lib/settings.svelte.ts';
	import type { Planner } from './planner.svelte.ts';

	let { planner, sheet, shared }: {
		planner: Planner;
		sheet: boolean;
		/** The plan came from a link, so it can be saved but has nothing new to share. */
		shared: boolean;
	} = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
</script>

<div class="menu">
	{#if !shared}
		<Dropdown name={l.SHARE} look="quiet" icon="ios_share" end {sheet}>
			{#snippet children()}
				<ShareLink url={planner.link()}
					note={planner.t('내 정보와 담은 과목이 링크에 들어 있어요.', 'The link holds your courses and settings.')} />
			{/snippet}
		</Dropdown>
	{/if}
</div>

<style>
	.menu {
		display: flex;
		color: var(--ink);
	}
</style>
