<script lang="ts">
	import { addSnackbar, Button, IconButton, Input, List, OneLine, Paper } from 'nunui';
	import { goto } from '$app/navigation';
	import AddCustom from './AddCustom.svelte';
	import { qrCode } from './share.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { shareUrl as buildShareUrl } from '../../core/links.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		lectures: Lecture[];
		shared?: boolean;
		mobile?: boolean;
		/** Save the timetable as an image, titled with the optional name. */
		oncapture: (name: string) => void;
		/** Copy a shared timetable over the user's own. */
		onapply?: () => void;
	}

	let { lectures, shared = false, mobile = false, oncapture, onapply }: Props = $props();

	let name = $state('');
	let shareUrl = $state('');
	let shareQr = $state('');

	const settings = getSettings();
	const planner = getPlanner();
	let l = $derived(settings.messages);

	async function prepareShare() {
		shareUrl = buildShareUrl(lectures, planner.semester);
		shareQr = await qrCode(shareUrl, settings.dark);
	}

	async function copyShareUrl() {
		await navigator.clipboard.writeText(shareUrl);
		addSnackbar({ text: l.COPIED });
	}

	function save() {
		oncapture(name);
		name = '';
	}

	function closeShare() {
		const url = new URL(location.href);
		url.hash = '';
		goto(url, { shallow: true, reset: false });
	}
</script>

{#snippet menuButton()}
	<IconButton icon="more_vert" aria-label={l.MORE} aria-haspopup="menu" />
{/snippet}
{#snippet saveTarget()}
	<OneLine icon="download" title={l.SAVE_IMG} />
{/snippet}
{#snippet shareTarget()}
	<OneLine icon="share" title={l.SHARE} />
{/snippet}
{#snippet customTarget()}
	<OneLine icon="add" title={l.ADD_CUSTOM} />
{/snippet}

<Paper br remap {mobile} target={menuButton}>
	<List>
		<Paper br remap block {mobile} target={saveTarget}>
			<div class="panel">
				<p>{l.ASK_NAME_OPT}</p>
				<Input bind:value={name} placeholder={l.NAME} block onsubmit={save} />
				<div class="panel-actions">
					<Button small transparent onclick={save}>{l.SAVE}</Button>
				</div>
			</div>
		</Paper>

		{#if shared}
			<OneLine icon="edit" title={l.EDIT_THIS_TABLE} onclick={() => { onapply?.(); closeShare(); }} />
			<OneLine icon="close" title={l.CLOSE} onclick={closeShare} />
		{:else}
			<Paper br remap block {mobile} target={shareTarget} onclick={prepareShare}>
				<div class="panel share">
					<h2>{l.SHARE}</h2>
					<p>{l.SHARE_BELOW_QR}</p>
					<div class="qr">
						{#if shareQr}<img src={shareQr} alt={l.QR_ALT} />{/if}
					</div>
					<p>{l.OR_USE_LINK}</p>
					<Input readonly placeholder="URL" value={shareUrl} trailing={{ icon: 'content_copy', onclick: copyShareUrl }} block />
				</div>
			</Paper>
			<Paper br remap block {mobile} target={customTarget}>
				<div class="panel">
					<AddCustom />
				</div>
			</Paper>
		{/if}
	</List>
</Paper>

<style>
	.panel {
		padding: 12px;
		position: relative;
		font-size: 1rem;

		p {
			margin: 0 0 8px 0;
		}

		&.share {
			width: 300px;
		}
	}

	.panel-actions {
		display: flex;
		justify-content: flex-end;
		margin-top: 12px;
	}

	h2 {
		margin: 4px 0 12px 0;
	}

	.qr {
		display: flex;
		justify-content: center;
		min-height: 280px;
	}
</style>
