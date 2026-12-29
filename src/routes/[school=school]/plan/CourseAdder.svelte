<script lang="ts">
	import { tick } from 'svelte';
	import { CircularProgress, Icon } from 'nunui';
	import CourseChip from '#lib/components/CourseChip.svelte';
	import Dropdown from '#lib/components/Dropdown.svelte';
	import SearchField from '#lib/components/SearchField.svelte';
	import type { Listed } from '#lib/graduation/index.ts';
	import type { Course } from '#lib/graduation/model.ts';
	import { getSettings } from '#lib/settings.svelte.ts';
	import { fill } from '#lib/string/fill.ts';
	import CourseRow from './CourseRow.svelte';
	import ManualCourse from './ManualCourse.svelte';
	import RequirementDetail from './RequirementDetail.svelte';
	import TakenCourses from './TakenCourses.svelte';
	import TermPicker from './TermPicker.svelte';
	import type { Planner } from './planner.svelte.ts';

	let { planner, compact }: { planner: Planner; compact: boolean } = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let { t, groups, term, query, filter, need, index } = $derived(planner);

	/** The list of open courses, everything in the plan, or the form for unlisted ones. */
	let view = $state<'add' | 'all' | 'manual'>('add');
	let seed = $state('');
	let section: HTMLElement;
	let list = $state<HTMLDivElement>();
	let search = $state<HTMLInputElement>();
	let focused = $state(false);
	let announcement = $state('');

	// Both start over whenever the list does.
	let limit = $derived.by(() => {
		void groups;
		return 40;
	});
	let cursor = $derived.by(() => {
		void groups;
		return query ? 0 : -1;
	});

	let row = $derived(planner.rows.find((row) => row.id === filter));
	let shown = $derived(groups.map((group) => ({ ...group, visible: group.kind === 'elsewhere' ? group.items : group.items.slice(0, limit) })));
	let hidden = $derived(shown.reduce((sum, group) => sum + group.items.length - group.visible.length, 0));
	let flat = $derived(shown.flatMap((group) => group.visible));
	let found = $derived(groups.find((group) => group.kind === 'found')?.items.length ?? 0);
	let categories = $derived([
		{ value: '', label: l.ALL_TYPES },
		...planner.rows.map((row) => ({ value: row.id, label: row.label })),
		{ value: 'other', label: t('그 밖의 과목', 'Other courses') }
	]);

	/** The terms the arrows stop at: spring and fall, and any other one with courses. */
	let semesters = $derived.by(() => {
		const main = index?.semesters.filter((other) => /_[13]$/.test(other)) ?? [];
		if (planner.rules.anyTerm) {
			const last = Number(main.toSorted().at(-1)?.slice(0, 4) ?? 0);
			for (let year = Number(planner.rules.entry(planner.profile).slice(0, 4)); year < last; year++) main.push(year + '_1', year + '_3');
		}
		return [...new Set([...main, ...planner.courses.map((course) => course.semester), term])].sort();
	});
	let place = $derived(semesters.indexOf(term));

	$effect(() => {
		void groups;
		list?.scrollTo({ top: 0, behavior: 'instant' });
	});

	// What had the focus may be gone after a removal or in another view. Stay in this section then.
	$effect.pre(() => {
		void planner.courses;
		void view;
		if (section?.contains(document.activeElement)) {
			tick().then(() => {
				if (document.activeElement === document.body) section.focus({ preventScroll: true });
			});
		}
	});

	async function go(next: typeof view) {
		view = next;
		await tick();
		section.focus({ preventScroll: true });
	}

	/** Brings back the course list, e.g. for a requirement that was just chosen. */
	export function open(focus: boolean) {
		if (focus) go('add');
		else view = 'add';
	}

	export function showTaken() {
		go('all');
	}

	function stateOf({ course }: Listed) {
		const taken = planner.taken.get(planner.key(course));
		return { taken, here: taken?.semester === term };
	}

	function heading(kind: string) {
		if (kind === 'missing') return t('남은 필수 과목', 'Still required');
		if (kind === 'found') return need && !query ? planner.needTitle(need) : t('검색 결과', 'Results');
		if (kind === 'elsewhere') return t('다른 학기 개설 과목', 'In other terms');
		if (kind === 'any') return t('다른 학기 강의 목록', 'Courses of other terms');
		return t('이 학기 개설 과목', 'Open this term');
	}

	function enterByHand(code = '') {
		seed = code;
		view = 'manual';
	}

	function choose(item: Listed, elsewhere: boolean) {
		const { taken, here } = stateOf(item);
		if (elsewhere) {
			const target = taken?.semester ?? item.course.semester;
			if (target) planner.goTo(target);
			else enterByHand(item.course.code);
		} else if (here) planner.remove(taken!);
		else {
			// Nobody knows which courses count there, so what is added while it is chosen does.
			const place = planner.rows.find((row) => row.id === planner.filter && row.byHand)?.id;
			planner.add(place ? { ...item.course, place } : item.course);
		}
	}

	function describe(item: Listed) {
		return [planner.title(item.course), item.course.code, planner.credits([item.course])].join(', ');
	}

	function keydown(event: KeyboardEvent) {
		// While a syllable is being composed, these keys belong to the input method.
		if (event.isComposing || event.keyCode === 229) return;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			if (!flat.length) return;
			event.preventDefault();
			cursor = Math.min(flat.length - 1, Math.max(0, cursor + (event.key === 'ArrowDown' ? 1 : -1)));
			announcement = describe(flat[cursor]);
			tick().then(() => list?.querySelector('.highlighted')?.scrollIntoView({ block: 'nearest', behavior: 'instant' }));
		} else if (event.key === 'Enter') {
			event.preventDefault();
			const item = flat[cursor];
			if (!item) return;
			const elsewhere = shown.at(-1)?.kind === 'elsewhere' && shown.at(-1)!.visible.includes(item);
			// Enter only ever adds, so pressing it twice is harmless.
			if (!stateOf(item).here) {
				choose(item, elsewhere);
				if (!elsewhere) announcement = planner.title(item.course) + t(' 추가됨', ' added');
			}
			search?.select();
		} else if (event.key === 'Escape' && (query || filter)) {
			event.preventDefault();
			if (query) planner.query = '';
			else planner.show('');
		}
	}

	function addByHand(course: Course) {
		planner.add(course);
		planner.query = '';
		view = 'add';
	}
</script>

{#snippet back(title: string)}
	<div class="back">
		<button type="button" class="icon-button" aria-label={l.BACK_TO_LIST} onclick={() => (view = 'add')}>
			<Icon icon="arrow_back" size={22} />
		</button>
		<h3>{title}</h3>
	</div>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<section class="adder" class:filtered={filter} tabindex="-1" aria-label={t('과목 추가', 'Add courses')} bind:this={section}>
	{#if view === 'manual'}
		{@render back(t('직접 입력', 'Enter a course'))}
		<div class="list plain">
			<ManualCourse {planner} mobile={compact} query={seed} onadd={addByHand} />
		</div>
	{:else if view === 'all'}
		{@render back(t('담은 과목', 'Courses in the plan'))}
		<div class="list plain"><TakenCourses {planner} /></div>
	{:else}
		<div class="term">
			<TermPicker {planner} sheet={compact} onlist={showTaken} />
			<span class="sum">
				{#if planner.here.length}{t(planner.here.length + '과목 ', planner.here.length + (planner.here.length === 1 ? ' course, ' : ' courses, '))}{planner.credits(planner.here)}{/if}
			</span>
			<button type="button" class="icon-button" aria-label={t('이전 학기', 'Previous term')} disabled={place <= 0}
				onclick={() => planner.goTo(semesters[place - 1])}><Icon icon="chevron_left" size={22} /></button>
			<button type="button" class="icon-button" aria-label={t('다음 학기', 'Next term')} disabled={place >= semesters.length - 1}
				onclick={() => planner.goTo(semesters[place + 1])}><Icon icon="chevron_right" size={22} /></button>
		</div>

		<div class="search">
			<SearchField label={l.SEARCH_COURSES} placeholder={t('과목명, 코드', 'Title or code')} aria-keyshortcuts="ArrowDown ArrowUp Enter Escape"
				bind:value={planner.query} bind:input={search} onkeydown={keydown}
				onfocus={() => (focused = true)} onblur={() => (focused = false)} />
		</div>

		<ul class="chips" aria-label={t('이 학기에 담은 과목', 'Courses taken this term')}>
			{#if planner.importable}
				<li class="import">
					<button type="button" class="press tinted" disabled={planner.importing} onclick={() => planner.importSaved()}>
						<Icon icon="calendar_month" size={18} />
						{t('저장한 시간표에서 ' + planner.importable + '과목 가져오기', 'Import ' + planner.importable + ' from my timetable')}
					</button>
				</li>
			{/if}
			{#each planner.here as course (planner.key(course))}
				<li>
					<CourseChip removable title={planner.title(course)} hue={planner.hue(planner.category(course))}
						aria-label={fill(l.DROP_COURSE, { title: planner.title(course) })} onclick={() => planner.remove(course)} />
				</li>
			{:else}
				{#if !planner.importable}<li class="none">{l.EMPTY_TABLE}</li>{/if}
			{/each}
		</ul>

		<div class="list" bind:this={list}>
			{#if !index}
				<div class="message" role={planner.failed ? 'alert' : 'status'}>
					{#if planner.failed}
						<p>{l.LOAD_FAILED}</p>
						<button type="button" class="press tinted" onclick={() => planner.loadIndex()}>{l.RETRY}</button>
					{:else}
						<CircularProgress indeterminate aria-hidden="true" />
						<p>{l.LOADING}</p>
					{/if}
				</div>
			{:else}
				<div class="filter">
					{#if filter}
						<button type="button" class="icon-button" aria-label={t('구분 선택 풀기', 'Show all types')} onclick={() => planner.show('')}>
							<Icon icon="close" size={18} />
						</button>
					{/if}
					<Dropdown end name={t('구분', 'Type')} options={categories} value={filter} active={!!filter} sheet={compact}
						onselect={(value) => planner.show(String(value))} />
				</div>
				{#if row}<RequirementDetail {planner} {row} />{/if}
				{#each shown as { kind, items, visible } (kind)}
					{#if visible.length}
						{#if kind === 'elsewhere' && !found}
							<p class="lone">{t(planner.termLabel(term) + ' 미개설', 'Not offered in ' + planner.termLabel(term))}</p>
						{/if}
						<h3>{heading(kind)}{#if kind === 'found'}<span>{found}</span>{/if}</h3>
						<ul class="striped rows">
							{#each visible as item (item.course.code + '/' + (item.course.subtitle ?? '') + '/' + item.course.title)}
								{@const { taken, here } = stateOf(item)}
								{@const elsewhere = kind === 'elsewhere'}
								{@const highlighted = focused && flat[cursor] === item}
								{@const when = elsewhere || !here ? taken?.semester || (elsewhere ? item.course.semester : '') : ''}
								<li>
									<CourseRow {planner} course={item.course} quiet={!!taken && !here} {highlighted}
										aria-pressed={elsewhere ? undefined : here} onclick={() => choose(item, elsewhere)}
										hint={elsewhere
											? item.course.semester ? t('학기로 가기', 'Go to this term') : undefined
											: taken && !here ? t('이수, 누르면 이 학기로 이동', 'taken, press to move to this term') : undefined}>
										{#snippet end()}
											{#if when}
												{planner.shortTerm(when)}{#if elsewhere}<Icon icon="chevron_right" size={18} />{/if}
											{:else if elsewhere}
												{t('직접 입력', 'By hand')}
											{:else if here}
												<span class="check"><Icon icon="check" size={17} /></span>
											{:else if highlighted}
												<kbd>Enter</kbd>
											{:else}
												<span class="ring"></span>
											{/if}
										{/snippet}
									</CourseRow>
								</li>
							{/each}
						</ul>
						{#if kind !== 'elsewhere' && items.length > visible.length}
							<div class="more">
								<button type="button" class="press" onclick={() => (limit += 60)}>
									{t(hidden + '과목 더 보기', 'Show more') + (settings.locale === 'ko' ? '' : ' (' + hidden + ')')}
								</button>
							</div>
						{/if}
					{/if}
				{:else}
					{#if !row}
						<div class="message">
							<p>{index.semesters.includes(term) ? l.NO_LECTURES : t('이 학기 강의 목록 없음', 'No course list for this term')}</p>
						</div>
					{:else}
						<p class="lone">{t('이 학기에 새로 들을 과목 없음', 'Nothing to take this term')}</p>
					{/if}
				{/each}
				{#if row?.used.length && !query && !need}
					<h3>{t('들은 과목', 'Taken')}<span>{row.used.length}</span></h3>
					<TakenCourses {planner} courses={row.used} />
				{/if}
				<div class="more">
					<button type="button" class="press quiet" onclick={() => enterByHand(query)}>{t('목록에 없는 과목 직접 입력', 'Enter a course that is not listed')}</button>
				</div>
			{/if}
		</div>
		<span class="sr-only" role="status">{announcement}</span>
	{/if}
</section>

<style>
	.adder {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		padding: 14px 12px 0;
		outline: 0;
	}

	h3 {
		display: flex;
		align-items: baseline;
		gap: 7px;
		margin: 0;
		padding: 13px 8px 11px;
		font-size: 17px;
		font-weight: 700;
		line-height: 22px;
		letter-spacing: -0.03em;

		span {
			font-size: 14px;
			font-weight: 500;
			color: var(--text-muted);
			font-variant-numeric: tabular-nums;
		}
	}

	.back {
		display: flex;
		align-items: center;
		gap: 4px;
		padding-bottom: 6px;

		h3 {
			padding: 0;
		}
	}

	.icon-button {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		padding: 0;
		border-radius: 50%;

		&:disabled {
			opacity: 0.35;
			background: none;
			cursor: default;
		}
	}

	/* On phones the term is in the page's header instead. */
	.term {
		display: none;
	}

	.search {
		display: flex;

		> :global(label) {
			background: var(--card-raised);
		}
	}

	.chips {
		flex: none;
		display: flex;
		align-items: center;
		gap: 6px;
		min-height: 38px;
		margin: 0 -12px;
		padding: 12px 12px 0;
		overflow-x: auto;
		scrollbar-width: none;
		list-style: none;

		li {
			flex: none;
			max-width: 100%;
		}

		.none {
			padding: 0 8px;
			font-size: 14px;
			font-weight: 500;
			color: var(--text-muted);
		}
	}

	.tinted {
		display: flex;
		align-items: center;
		gap: 6px;
		height: 38px;
		padding: 0 14px 0 12px;
		border-radius: 19px;
		background: color-mix(in oklab, var(--primary-soft), var(--primary) 6%);
		color: var(--primary);
		font-size: 14px;
		font-weight: 600;
		letter-spacing: -0.03em;
		white-space: nowrap;
	}

	.list {
		position: relative;
		flex: 1;
		min-height: 0;
		margin-top: 4px;
		padding-bottom: calc(96px + env(safe-area-inset-bottom));
		overflow-y: auto;
		scrollbar-width: none;
	}

	.filter {
		position: absolute;
		right: 0;
		top: 4px;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: 2px;
		--fill: var(--card-raised);

		.icon-button {
			color: var(--text-muted);
		}
	}

	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		border-radius: 22px;
		overflow: hidden;
		background: var(--card-solid);

		> li {
			border-radius: 0;
		}
	}

	.check {
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		background: var(--primary);
		color: var(--on-primary);
		animation: arrive var(--move);
	}

	.ring {
		width: 24px;
		height: 24px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1.6px var(--icon-muted);
	}

	kbd {
		display: none;
	}

	.message {
		display: grid;
		justify-items: center;
		gap: 14px;
		padding: 66px 16px 40px;
		font-size: 15px;
		font-weight: 500;
		color: var(--text-muted);
		text-align: center;
		word-break: keep-all;

		p {
			margin: 0;
		}
	}

	.lone {
		margin: 0;
		padding: 13px 132px 0 8px;
		font-size: 14.5px;
		font-weight: 500;
		line-height: 22px;
		color: var(--text-muted);
	}

	.more {
		display: flex;
		justify-content: center;
		padding-top: 8px;

		button {
			height: 40px;
			padding: 0 14px;
			border-radius: 20px;
			color: var(--primary);
			font-size: 14px;
			font-weight: 550;

			&:hover {
				background: var(--fill);
			}
		}

		.quiet {
			color: var(--text-muted);
		}
	}

	@keyframes arrive {
		from {
			opacity: 0;
			transform: scale(0.7);
		}
	}

	@media (min-width: 1100px) {
		.adder {
			container: courses / inline-size;
			padding: 12px 12px 0;
		}

		h3 {
			padding: 16px 8px 12px;
		}

		.back {
			gap: 2px;
			padding-bottom: 0;
		}

		.icon-button {
			width: 36px;
			height: 36px;
		}

		.term {
			display: flex;
			align-items: center;
			gap: 6px;
			padding-bottom: 8px;
			--ink: var(--text);
			font-size: 21px;
			font-weight: 700;
			letter-spacing: -0.035em;
			font-variant-numeric: tabular-nums;
		}

		.sum {
			flex: 1;
			font-size: 14.5px;
			font-weight: 550;
			letter-spacing: -0.015em;
			color: var(--text-muted);
			white-space: nowrap;
		}

		.search > :global(label) {
			height: 46px;
			background: var(--fill);
		}

		.chips {
			flex-wrap: wrap;
			min-height: 32px;
			max-height: 122px;
			margin: 0;
			padding: 10px 2px 0;
			overflow: hidden auto;
		}

		.import {
			order: 1;
		}

		.tinted {
			height: 32px;
			border-radius: 16px;
			padding: 0 13px 0 11px;
		}

		.list {
			margin-right: -6px;
			padding: 0 6px 10px 0;
			scrollbar-width: thin;
			scrollbar-color: var(--fill-strong) transparent;
		}

		.filter {
			right: 6px;
			top: 10px;
			--fill: inherit;

			> :global(* button.pill) {
				height: 34px;
				border-radius: 17px;
			}
		}

		.rows {
			border-radius: 0;
			overflow: visible;
			background: none;

			> li {
				border-radius: 12px;
			}
		}

		.ring {
			display: none;
		}

		kbd {
			display: block;
			padding: 3px 8px;
			border-radius: 8px;
			background: var(--primary-soft);
			color: var(--primary);
			font: inherit;
			font-size: 12px;
			font-weight: 600;
		}
	}
</style>
