<script lang="ts">
	import { Icon } from 'nunui';
	import Dropdown from '../Dropdown.svelte';
	import MoreMenu from './MoreMenu.svelte';
	import SaveImage from './SaveImage.svelte';
	import ShareLink from './ShareLink.svelte';
	import type { ImageOptions } from './capture.svelte.ts';
	import type { OtherTable } from './TimeTable.svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		lectures: Lecture[];
		/** For the timetable beside the user's own. */
		other?: OtherTable | null;
		mobile?: boolean;
		/** Save or copy the timetable as an image. */
		oncapture: (options: ImageOptions, copy: boolean) => void;
	}

	let { lectures, other = null, mobile = false, oncapture }: Props = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
	let url = $derived(planner.link(lectures));
</script>

{#snippet image()}
	<Dropdown name={l.SAVE_IMG} look="quiet" icon="image" end sheet={mobile}>
		{#snippet children(close)}
			<SaveImage {url} onsave={(options, copy) => { close(); oncapture(options, copy); }} />
		{/snippet}
	</Dropdown>
{/snippet}

<div class="menu">
	{#if other}
		{#if other.shared}
			<button type="button" class="press use" onclick={other.onuse}>{l.EDIT_THIS_TABLE}</button>
		{:else}
			<button type="button" class="press use" aria-label={l.SWITCH_TO_TABLE} onclick={other.onuse}>
				<span class="full">{l.SWITCH_TO_TABLE}</span><span class="brief">{l.SWITCH}</span>
			</button>
		{/if}
		{@render image()}
		<button type="button" class="quiet-button close" aria-label={l.CLOSE} title={l.CLOSE} onclick={other.onclose}>
			<Icon icon="close" size={23} />
		</button>
	{:else}
		{#if !mobile}
			<!-- On phones this one is in the last menu. -->
			<div class="wide">{@render image()}</div>
		{/if}
		<Dropdown name={l.SHARE} look="quiet" icon="ios_share" end sheet={mobile}>
			{#snippet children()}<ShareLink {url} />{/snippet}
		</Dropdown>
		<Dropdown name={l.MORE} look="quiet" icon="more_vert" end sheet={mobile}>
			{#snippet children(close)}<MoreMenu {mobile} {url} {close} {oncapture} />{/snippet}
		</Dropdown>
	{/if}
</div>

<style>
	.menu {
		display: flex;
		align-items: center;
		color: var(--ink);
	}

	.close {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border-radius: 50%;
	}

	.use {
		height: 34px;
		margin-right: 4px;
		padding: 0 13px;
		border-radius: 17px;
		background: color-mix(in srgb, var(--ink) 9%, transparent);
		font-size: 14px;
		font-weight: 600;
		white-space: nowrap;

		&:hover {
			background: color-mix(in srgb, var(--ink) 15%, transparent);
		}
	}

	/* On a narrow phone the timetable's name needs the room. */
	.brief {
		display: none;
	}

	@media (max-width: 379.98px) {
		.full {
			display: none;
		}

		.brief {
			display: inline;
		}
	}

	@media (max-width: 1099.98px) {
		.wide {
			display: none;
		}
	}
</style>
