<script lang="ts">
	import { tick } from 'svelte';
	import { Icon } from 'nunui';
	import CoursePopover from './CoursePopover.svelte';
	import DayPicker from './DayPicker.svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { examDay, examDays, examSummary } from '../../string/exams.ts';
	import { fill } from '../../string/fill.ts';
	import { EXAM_BANDS, type Exam } from '../../core/exams.ts';
	import { formatClock, tableDays, toMinutes } from '../../core/time.ts';
	import type { Lecture, Segment, TimeSlot } from '../../core/types.ts';

	interface Props {
		lecture: Lecture;
		exam: Exam;
		/** The button that opened this. */
		anchor: HTMLElement;
		mobile?: boolean;
		onclose: () => void;
	}

	let { lecture, exam, anchor, mobile = false, onclose }: Props = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);

	let other = $derived<Exam>(exam === 'midterm' ? 'final' : 'midterm');
	let times = $derived(planner.examOf(lecture, exam));
	let time = $derived(times?.[0]);
	let own = $derived(planner.ownExam(lecture, exam));
	let band = $derived(time && EXAM_BANDS.findIndex(([from, to]) => from === toMinutes(time.sh, time.sm) && to === toMinutes(time.eh, time.em)));
	let bandNames = $derived([l.MORNING, l.AFTERNOON, l.LATE_AFTERNOON, l.EVENING]);
	let days = $derived(tableDays([{ time: times ?? [] }]));
	let status = $derived(time ? examDay(settings.locale, planner.semester, exam, time.date) : times ? l.EXAM_PENDING : l.NO_EXAM);

	// Two different times are kept apart until the user asks for one.
	// svelte-ignore state_referenced_locally
	let both = $state(JSON.stringify(own) === JSON.stringify(planner.ownExam(lecture, other)));
	// svelte-ignore state_referenced_locally
	let day = $state(time?.date ?? lecture.time[0]?.date ?? 0);
	// svelte-ignore state_referenced_locally
	let custom = $state(band === -1);
	// svelte-ignore state_referenced_locally
	let from = $state(inputValue(time ? toMinutes(time.sh, time.sm) : 780));
	// svelte-ignore state_referenced_locally
	let to = $state(inputValue(time ? toMinutes(time.eh, time.em) : 870));
	let valid = $derived(!!from && from < to);
	let form = $state<HTMLFormElement>();

	function inputValue(minutes: number) {
		return formatClock(minutes).padStart(5, '0');
	}

	function enter(value: TimeSlot | null | undefined) {
		planner.enterExam(lecture, both ? [exam, other] : [exam], value);
	}

	function enterHours([start, end]: Segment) {
		enter({ date: day, sh: Math.floor(start / 60), sm: start % 60, eh: Math.floor(end / 60), em: end % 60 });
	}

	function pickDay(date: number) {
		day = date;
		if (time) enter({ ...time, date });
	}

	function toggleBoth() {
		both = !both;
		if (both) planner.enterExam(lecture, [other], own);
	}

	async function showInputs() {
		custom = true;
		await tick();
		form?.querySelector('input')?.focus();
	}

	const parse = (value: string) => toMinutes(+value.slice(0, 2), +value.slice(3, 5));
</script>

<CoursePopover
	label={fill(l.EXAM_TIME, { title: lecture.title })}
	{anchor}
	next={() => document.getElementById('exams-missing') ?? document.getElementById('timetable')}
	{mobile}
	{onclose}
>
	{#snippet children(close)}
		<div class="editor" class:sheet={mobile}>
			<div class="heading">
				<h2>{lecture.title}</h2>
				<p>{exam === 'midterm' ? l.MIDTERM : l.FINAL} · {status}</p>
			</div>
			<div class="days"><DayPicker {days} notes={examDays(settings.locale, planner.semester, exam)} bind:value={() => day, pickDay} /></div>
			<div class="bands" role="group" aria-label={l.TIME}>
				{#each EXAM_BANDS as [start, end], i}
					<button type="button" aria-pressed={band === i} onclick={() => { enterHours([start, end]); close(); }}>
						{formatClock(start)}–{formatClock(end)} <span>{bandNames[i]}</span>
						{#if band === i}<Icon icon="check" size={19} />{/if}
					</button>
				{/each}
				{#if custom}
					<form novalidate bind:this={form} onsubmit={(event) => { event.preventDefault(); if (valid) { enterHours([parse(from), parse(to)]); close(); } }}>
						<input type="time" step="300" aria-label={l.START_TIME} bind:value={from} />
						<span aria-hidden="true">–</span>
						<input type="time" step="300" aria-label={l.END_TIME} bind:value={to} />
						<button type="submit" class="press" disabled={!valid}>{l.ENTER}</button>
					</form>
					{#if !valid}<p role="alert">{l.INVALID_TIME_RANGE}</p>{/if}
				{:else}
					<button type="button" onclick={showInputs}>{l.OTHER_TIME}</button>
				{/if}
			</div>
			<div class="more">
				<button type="button" role="switch" aria-checked={both} onclick={toggleBoth}>
					{exam === 'midterm' ? l.SAME_FINAL : l.SAME_MIDTERM}
					<span class="switch" aria-hidden="true"></span>
				</button>
				{#if own !== null}
					<button type="button" onclick={() => { enter(null); close(); }}>{l.MARK_NO_EXAM}</button>
				{/if}
				{#if own !== undefined}
					<button type="button" onclick={() => { enter(undefined); close(); }}>
						{#if lecture.exam?.length}{l.RESTORE_EXAM} <span>{examSummary(l, lecture.exam)}</span>
						{:else}{own ? l.CLEAR_EXAM : l.MARK_EXAM}{/if}
					</button>
				{/if}
			</div>
		</div>
	{/snippet}
</CoursePopover>

<style>
	.editor {
		--hot: var(--hot-on-glass);
		--row: 36px;
		--row-size: 15px;
		width: 300px;
		max-width: 100%;
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums;
	}

	.heading {
		padding: 16px 16px 12px;
		font-size: 14px;
		line-height: 1.35;
		color: var(--text-muted);
	}

	h2,
	p {
		margin: 0;
	}

	h2 {
		padding-bottom: 3px;
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.03em;
		overflow-wrap: anywhere;
		color: var(--text);
	}

	.days {
		padding: 0 12px;
	}

	.bands,
	.more {
		display: grid;
		gap: 2px;
		padding: 8px 4px 6px;
	}

	.more {
		position: relative;
		padding: 6px 4px 4px;

		&::before {
			content: '';
			position: absolute;
			inset: 0 16px auto;
			height: 1px;
			background: var(--separator);
		}
	}

	button {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: var(--row);
		padding: 0 12px 0 14px;
		border: 0;
		border-radius: 16px;
		background: transparent;
		color: inherit;
		font-size: var(--row-size);
		font-weight: 550;
		text-align: start;
		cursor: pointer;
		transition: background-color var(--fade);

		&:hover {
			background: var(--fill-strong);
		}

		> span:not(.switch) {
			flex: 1;
			font-size: 13px;
			font-weight: 450;
			color: var(--text-muted);
		}

		&[aria-pressed='true'] {
			background: var(--primary-soft);
			color: var(--primary);
		}
	}

	.more button {
		min-height: 40px;
		font-weight: 500;
	}

	form {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 2px 8px;
		color: var(--text-muted);
	}

	input {
		flex: 1;
		box-sizing: border-box;
		width: 0;
		min-width: 0;
		height: calc(var(--row) + 2px);
		padding: 0 8px;
		border: 0;
		border-radius: 14px;
		background: var(--fill);
		color: var(--text);
		font-size: 14.5px;
		font-weight: 550;
		letter-spacing: 0;
	}

	/* Without its clock, a time fits next to the other one. */
	.editor:not(.sheet) input::-webkit-calendar-picker-indicator {
		display: none;
	}

	form button {
		flex: none;
		min-height: calc(var(--row) + 2px);
		padding: 0 14px;
		border-radius: 19px;
		background: var(--primary);
		color: var(--on-primary);
		font-size: 14.5px;
		font-weight: 600;

		&:hover {
			background: var(--primary);
		}

		&:disabled {
			opacity: 0.45;
			cursor: default;
		}
	}

	[role='alert'] {
		padding: 4px 14px;
		font-size: 13.5px;
		color: var(--hot);
	}

	.switch {
		flex: none;
		box-sizing: border-box;
		width: 40px;
		height: 24px;
		margin-left: auto;
		padding: 3px;
		border-radius: 12px;
		background: var(--track);
		transition: background-color var(--fade);

		&::before {
			content: '';
			display: block;
			width: 18px;
			height: 18px;
			border-radius: 50%;
			background: #fff;
			transition: transform var(--move-fast);
		}

		[aria-checked='true'] > & {
			background: var(--primary);

			&::before {
				background: var(--on-primary);
				transform: translateX(16px);
			}
		}
	}

	.sheet {
		--hot: light-dark(#c93a4c, #ff8b97);
		--row: 46px;
		--row-size: 16px;
		box-sizing: border-box;
		width: 100%;
		max-width: 560px;
		margin-inline: auto;
		padding: 4px 20px 20px;

		.heading {
			padding: 0 0 16px;
			font-size: 14.5px;
		}

		h2 {
			font-size: 22px;
			line-height: 1.2;
			letter-spacing: -0.035em;
		}

		.days {
			padding: 0;
		}

		.bands {
			padding: 10px 0 12px;
		}

		.more {
			padding: 8px 0 0;

			&::before {
				inset-inline: 0;
			}

			button {
				min-height: 48px;
				font-size: 15.5px;
			}
		}

		form {
			padding-inline: 0;
		}

		input {
			font-size: 16px;
		}
	}
</style>
