<script lang="ts">
	import Dropdown from '#lib/components/Dropdown.svelte';
	import SaveImage from '#lib/components/timetable/SaveImage.svelte';
	import type { ImageOptions } from '#lib/components/timetable/capture.svelte.ts';
	import ShareLink from '#lib/components/timetable/ShareLink.svelte';
	import { getSettings } from '#lib/settings.svelte.ts';
	import type { Planner } from './planner.svelte.ts';

	let { planner, sheet, shared, oncapture }: {
		planner: Planner;
		sheet: boolean;
		/** The plan came from a link, so it can be saved but has nothing new to share. */
		shared: boolean;
		/** Save or copy the plan as an image. */
		oncapture: (options: ImageOptions, copy: boolean) => void;
	} = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
</script>

<div class="menu">
	<Dropdown name={l.SAVE_IMG} look="quiet" icon="image" end {sheet}>
		{#snippet children(close)}
			<SaveImage url={planner.link()} onsave={(options, copy) => { close(); oncapture(options, copy); }} />
		{/snippet}
	</Dropdown>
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
