<script lang="ts">
	import { tick } from 'svelte';
	import { addSnackbar, Button, CircularProgress, Icon, IconButton, Input, List, OneLine, Paper, Ripple } from 'nunui';
	import { toPng } from 'html-to-image';
	import qrcode from 'qrcode';
	import { goto } from '$app/navigation';
	import Card from './Card.svelte';
	import TableItem from './TableItem.svelte';
	import AddCustom from './AddCustom.svelte';
	import { messages, settings, termName } from './settings.svelte.ts';
	import { sameLecture } from './core/lectures.ts';
	import { shareUrl as buildShareUrl } from './core/links.ts';
	import { DAY_KEYS, DAY_START, WEEKDAYS, hasOverlap, overlapLevels, slotKey, tableEndHour } from './core/time.ts';
	import type { Lecture, Segment } from './core/types.ts';

	interface Props {
		selected: Lecture[];
		hover?: Lecture | null;
		mobile?: boolean;
		timeSegments: Segment[];
		selTime?: string | null;
		detail?: Lecture | null;
		shared?: boolean;
		year: number;
		term: number;
		compete: boolean;
		onapply?: () => void;
	}

	let {
		selected = $bindable(),
		hover = null,
		mobile = false,
		timeSegments,
		selTime = $bindable(null),
		detail = $bindable(null),
		shared = false,
		year,
		term,
		compete,
		onapply
	}: Props = $props();

	let name = $state('');
	let capturing = $state(false);
	let shareUrl = $state('');
	let shareQr = $state('');
	let container = $state<HTMLElement>();

	let l = $derived(messages());
	let preview = $derived(hover && !selected.some((item) => sameLecture(item, hover)) ? hover : null);
	let levels = $derived(overlapLevels(preview ? [...selected, preview] : selected));
	let overlapExist = $derived(hasOverlap(selected));
	let maxHour = $derived(tableEndHour(selected));
	let hours = $derived(Array.from({ length: maxHour - 9 + 1 }, (_, i) => i + 9));
	let credit = $derived(selected.reduce((sum, lecture) => sum + (lecture.credit || 0), 0));
	let au = $derived(selected.reduce((sum, lecture) => sum + (lecture.au || 0), 0));
	let courses = $derived(selected.filter((lecture) => !lecture.custom).length);

	function perc(minutes: number) {
		return ((minutes - DAY_START) / (maxHour * 60 - DAY_START)) * 100;
	}

	async function prepareShare() {
		shareUrl = buildShareUrl(selected);
		shareQr = await qrcode.toDataURL(shareUrl, {
			color: { dark: settings.dark ? '#fff' : '#000', light: '#00000000' },
			width: 280
		});
	}

	async function capture() {
		capturing = true;
		await tick();
		await new Promise((r) => setTimeout(r, 100));
		await prepareShare();
		await new Promise((r) => setTimeout(r, 300));

		try {
			const link = document.createElement('a');
			link.download = 'TTL.png';
			link.href = await toPng(container!, { quality: 0.95 });
			link.click();
		} finally {
			name = '';
			capturing = false;
		}
	}

	async function copyShareUrl() {
		await navigator.clipboard.writeText(shareUrl);
		addSnackbar({ text: l.COPIED });
	}

	function remove(lecture: Lecture) {
		if (!shared) selected = selected.filter((item) => !sameLecture(item, lecture));
	}
</script>

<div class="table" class:capturing bind:this={container}>
	<!-- Kept mounted so the warning is announced when it appears. -->
	<div role="status">
		{#if overlapExist && !capturing}
			<Card tone="secondary" class="warning">
				<Icon icon="error" />
				<span>{l.DUPLICATE_WARN}</span>
			</Card>
		{/if}
	</div>
	<div class="heading">
		<h2 class="title">
			<Icon icon={shared ? 'share' : 'table'} />
			{name ? name + l.OF : ''}
			{shared && !name ? l.SHARED_TABLE : l.TABLE}
		</h2>
		<span class="term">{year} {termName(term, l)}</span>
		<span class="summary">
			<span class="count">{credit}</span>{l.CREDIT} /
			{#if au}
				<span class="count">{au}</span>AU /
			{/if}
			<span class="count">{courses}</span>{l.COURSE}

			{#if !capturing}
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
								<Input bind:value={name} placeholder={l.NAME} block onsubmit={capture} />
								<div class="panel-actions">
									<Button small transparent onclick={capture}>{l.SAVE}</Button>
								</div>
							</div>
						</Paper>

						{#if !shared}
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
						{:else}
							<OneLine icon="edit" title={l.EDIT_THIS_TABLE} onclick={() => onapply?.()} />
							<OneLine icon="close" title={l.CLOSE} onclick={() => goto('#')} />
						{/if}
						<Paper br remap block {mobile} target={customTarget}>
							<div class="panel">
								<AddCustom bind:selected />
							</div>
						</Paper>
					</List>
				</Paper>
			{/if}
		</span>
	</div>
	<div class="days" aria-hidden="true">
		{#each WEEKDAYS as date}
			<div>{l[DAY_KEYS[date]]}</div>
		{/each}
	</div>
	<div class="grid">
		<div class="hours" aria-hidden="true">
			{#each hours as h}
				<span>{h}</span>
			{/each}
		</div>
		<div class="week">
			{#if !capturing}
				{#each WEEKDAYS as date}
					{#each timeSegments as [s, e]}
						{@const key = slotKey(date, s)}
						{#if e <= maxHour * 60}
							<!-- A mouse shortcut for the time filter in the lecture list, which is keyboard accessible. -->
							<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
							<div
								class="slot"
								aria-hidden="true"
								onclick={() => (selTime = selTime === key ? null : key)}
								style:top="{perc(s)}%"
								style:height="{perc(e) - perc(s)}%"
								style:left="{date * 20 + 0.4}%"
							>
								<Ripple active={selTime === key} />
							</div>
						{/if}
					{/each}
				{/each}
			{/if}

			{#each selected as data, i (data)}
				<TableItem
					{mobile}
					{data}
					onremove={shared ? undefined : () => remove(data)}
					{capturing}
					{maxHour}
					bind:detail
					{year}
					{term}
					{compete}
					{levels}
					offset={selected.slice(0, i).flatMap((lecture) => lecture.time).length}
				/>
			{/each}
			{#if preview && !capturing}
				<TableItem
					{maxHour}
					data={preview}
					hover
					aria-hidden
					{levels}
					{year}
					{term}
					{compete}
					offset={selected.flatMap((lecture) => lecture.time).length}
				/>
			{/if}
		</div>
	</div>
	{#if capturing}
		<div class="watermark">
			{#if shareQr}<img src={shareQr} alt={l.QR_ALT} />{/if}
			<div>kaist/TTL</div>
		</div>
	{/if}
</div>
{#if capturing}
	<div class="full" role="status" aria-busy="true">
		<p>{l.CAPTURING}</p>
		<CircularProgress indeterminate aria-hidden="true" />
	</div>
{/if}

<style>
	.table {
		width: 100%;
		height: 100%;
		background: var(--surface);
		border-radius: 12px;
		position: relative;
		display: flex;
		flex-direction: column;
		font-size: 1.2em;
		font-weight: 500;
		min-height: 900px;

		:global(.warning) {
			margin: 12px;
			display: flex;
			align-items: center;
			gap: 6px;
		}
	}

	.heading {
		padding: 12px;
		display: flex;
		align-items: baseline;
	}

	.title {
		margin: 0;
		font-size: 1.6em;
		font-weight: 300;
	}

	.term {
		margin-left: 6px;
		opacity: 0.7;
		font-size: 0.7em;
		font-weight: 300;
	}

	.summary {
		margin-left: auto;
		display: flex;
		align-items: center;
		gap: 2px;
		font-size: 0.8em;
		font-weight: 300;
	}

	.count {
		font-size: 1.4em;
		font-weight: 500;
	}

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

	.days {
		padding: 12px 12px 12px 72px;
		width: calc(100% - 84px);
		display: flex;
		align-items: center;
		justify-content: space-around;
		position: sticky;
		top: 0;
		background: var(--surface);
		z-index: 1;
		border-radius: 12px;
	}

	.grid {
		flex: 1;
		display: flex;
		align-items: center;
		padding: 12px 6px 24px 0;
	}

	.hours {
		width: 60px;
		height: calc(100% + 9px);
		margin: -3px 0 -6px 0;
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-direction: column;
		font-weight: 300;
		font-size: 0.6em;
	}

	.week {
		display: flex;
		position: relative;
		flex: 1;
		height: 100%;
	}

	.slot {
		position: absolute;
		width: 19.2%;
		background: transparent;
		border-radius: 12px;
		transition: background 0.1s;
		overflow: hidden;
		cursor: pointer;
	}

	.watermark {
		display: flex;
		flex-direction: column;
		align-items: end;
		margin: 4px 12px 12px 12px;
		font-weight: 300;
		position: relative;

		img {
			width: 80px;
			height: 80px;
			margin-right: -6px;
			position: absolute;
			top: -80px;
		}

		div {
			opacity: 0.6;
		}
	}

	.capturing {
		position: fixed;
		width: 540px !important;
		height: 960px !important;
		left: 0 !important;
		top: 0 !important;
		border-radius: 0 !important;
	}

	.full {
		position: fixed;
		z-index: 999;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		background: var(--surface);
	}
</style>
