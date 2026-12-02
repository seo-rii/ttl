<script lang="ts">
	import { Button, Input, SegmentButton } from 'nunui';
	import { messages } from './settings.svelte.ts';
	import { DAY_KEYS, WEEKDAYS } from './core/time.ts';
	import type { Lecture } from './core/types.ts';

	let { selected = $bindable() }: { selected: Lecture[] } = $props();

	const initial = { title: '', where: '', sh: 9, sm: 0, eh: 12, em: 0, date: 0 };
	let entry = $state({ ...initial });

	let l = $derived(messages());
	let days = $derived(WEEKDAYS.map((date) => ({ value: date, label: l[DAY_KEYS[date]] })));

	function add() {
		const { title, where, sh, sm, eh, em, date } = entry;
		selected = [...selected, { custom: true, title, credit: 0, where, time: [{ sh: +sh, sm: +sm, eh: +eh, em: +em, date }] }];
		entry = { ...initial };
	}
</script>

<p>{l.CUSTOM_HEADING}</p>
<Input placeholder={l.CUSTOM_TITLE} bind:value={entry.title} block />
<Input placeholder={l.CUSTOM_PLACE} bind:value={entry.where} block />
<Input placeholder={l.START_HOUR} type="number" min="6" max="24" bind:value={entry.sh} block />
<Input placeholder={l.START_MINUTE} type="number" min="0" max="59" bind:value={entry.sm} block />
<Input placeholder={l.END_HOUR} type="number" min="6" max="24" bind:value={entry.eh} block />
<Input placeholder={l.END_MINUTE} type="number" min="0" max="59" bind:value={entry.em} block />
<SegmentButton small options={days} bind:value={entry.date} full />
<Button onclick={add}>{l.ADD}</Button>

<style>
	p {
		margin-top: 0;
	}
</style>
