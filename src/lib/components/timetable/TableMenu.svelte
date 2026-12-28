<script lang="ts">
	import { Icon } from 'nunui';
	import { goto } from '$app/navigation';
	import Dropdown from '../Dropdown.svelte';
	import MoreMenu from './MoreMenu.svelte';
	import SaveImage from './SaveImage.svelte';
	import ShareLink from './ShareLink.svelte';
	import type { ImageOptions } from './capture.svelte.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { shareUrl } from '../../core/links.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		lectures: Lecture[];
		shared?: boolean;
		mobile?: boolean;
		/** Save or copy the timetable as an image. */
		oncapture: (options: ImageOptions, copy: boolean) => void;
		/** Copy a shared timetable over the user's own. */
		onapply?: () => void;
	}

	let { lectures, shared = false, mobile = false, oncapture, onapply }: Props = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
	let url = $derived(shareUrl(lectures, planner.semester));

	function closeShare() {
		const url = new URL(location.href);
		url.hash = '';
		goto(url, { shallow: true, reset: false });
	}
</script>

<div class="menu">
	{#if !shared}
		{#if !mobile}
			<!-- On phones this one is in the last menu. -->
			<div class="wide">
				<Dropdown name={l.SAVE_IMG} look="quiet" icon="image" end>
					{#snippet children(close)}
						<SaveImage {url} onsave={(options, copy) => { close(); oncapture(options, copy); }} />
					{/snippet}
				</Dropdown>
			</div>
		{/if}
		<Dropdown name={l.SHARE} look="quiet" icon="ios_share" end sheet={mobile}>
			{#snippet children()}<ShareLink {url} />{/snippet}
		</Dropdown>
	{/if}
	<Dropdown name={l.MORE} look="quiet" icon="more_vert" end sheet={mobile}>
		{#snippet children(close)}
			<MoreMenu {shared} {mobile} {url} {close} {oncapture} onedit={() => { onapply?.(); closeShare(); }} />
		{/snippet}
	</Dropdown>
	{#if shared}
		<button type="button" class="quiet-button" aria-label={l.CLOSE} title={l.CLOSE} onclick={closeShare}>
			<Icon icon="close" size={23} />
		</button>
	{/if}
</div>

<style>
	.menu {
		display: flex;
		color: var(--ink);
	}

	button {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border-radius: 50%;
	}

	@media (max-width: 1099.98px) {
		.wide {
			display: none;
		}
	}
</style>
