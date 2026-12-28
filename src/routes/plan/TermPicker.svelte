<script lang="ts">
	import Dropdown from '#lib/components/Dropdown.svelte';
	import type { Course } from '#lib/graduation/model.ts';
	import { getSettings, termName } from '#lib/settings.svelte.ts';
	import type { Planner } from './planner.svelte.ts';

	let { planner, sheet, onlist }: {
		planner: Planner;
		sheet: boolean;
		/** Shows every course in the plan, whatever its term. */
		onlist: () => void;
	} = $props();

	const settings = getSettings();
	let { t } = $derived(planner);

	const coursesIn = (term: string) => planner.courses.filter((course) => course.semester === term);
	/** Cells have room for one number. The label says both. */
	function brief(courses: Course[]) {
		return courses.length ? planner.credits(courses.some((course) => course.credit) ? courses.map((course) => ({ ...course, au: 0 })) : courses) : '–';
	}
	let years = $derived.by(() => {
		const terms = [...(planner.index?.semesters ?? []), ...planner.courses.map((course) => course.semester)].map((term) => Number(term.split('_')[0]));
		const taken = planner.courses.map((course) => Number(course.semester.split('_')[0]));
		const first = Math.min(planner.profile.year, Number(planner.term.split('_')[0]), ...taken);
		const last = Math.max(first, ...terms);
		return Array.from({ length: last - first + 1 }, (_, i) => first + i);
	});

	/** Arrow keys walk the grid by term and by year. */
	function walk(event: KeyboardEvent & { currentTarget: HTMLElement }) {
		const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[event.key];
		const cells = [...event.currentTarget.querySelectorAll('button')];
		let at = cells.indexOf(document.activeElement as HTMLButtonElement);
		if (!by || at < 0) return;
		event.preventDefault();
		do at += by; while (cells[at]?.disabled);
		cells[at]?.focus();
	}

	/** The menu is moved into place after it is created, so wait for that before scrolling. */
	function reveal(grid: HTMLElement) {
		requestAnimationFrame(() => {
			const cell = grid.querySelector<HTMLElement>('[aria-pressed="true"]');
			if (cell) grid.scrollTop = cell.offsetTop - grid.clientHeight / 2;
		});
	}
</script>

<Dropdown look="quiet" name={t('담을 학기', 'Term to add to')} label={planner.termLabel(planner.term)} {sheet}>
	{#snippet children(close)}
		<div class="terms" class:sheet>
			<div class="head" aria-hidden="true">
				<span></span>
				{#each [1, 2, 3, 4] as part}<span>{t('봄 여름 가을 겨울'.split(' ')[part - 1], termName(part, settings.messages))}</span>{/each}
			</div>
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="grid" onkeydown={walk} {@attach reveal}>
				{#each years as year}
					<div class="year">
						<span>{year}</span>
						{#each [1, 2, 3, 4] as part}
							{@const term = year + '_' + part}
							{@const courses = coursesIn(term)}
							<button type="button" class:taken={courses.length} aria-pressed={term === planner.term}
								aria-label={planner.termLabel(term) + (courses.length ? ', ' + planner.credits(courses) : '')}
								disabled={!courses.length && !!planner.index && !planner.index.semesters.includes(term)}
								onclick={() => {
									planner.goTo(term);
									close();
								}}>{brief(courses)}</button>
						{/each}
					</div>
				{/each}
			</div>
			{#if planner.courses.length}
				<button type="button" class="list" onclick={() => {
					close();
					onlist();
				}}>{t('담은 과목 모두 보기', 'See all courses in the plan')}</button>
			{/if}
		</div>
	{/snippet}
</Dropdown>

<style>
	.terms {
		width: 336px;
		padding: 6px;
		font-size: 14px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}

	.sheet {
		width: auto;
		padding: 0;
		font-size: 15px;
	}

	.head,
	.year {
		display: grid;
		grid-template-columns: 50px repeat(4, minmax(0, 1fr));
		gap: 0 2px;
		align-items: center;
		padding-top: 2px;
	}

	.head {
		padding: 2px 0 6px;
		text-align: center;
		font-size: 12.5px;
		font-weight: 600;
		color: var(--text-muted);
	}

	.year > span {
		padding-left: 6px;
		font-weight: 600;
		color: var(--text-muted);
	}

	.grid {
		position: relative;
		max-height: min(56dvh, 420px);
		overflow-y: auto;
		scrollbar-width: none;
	}

	button {
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 13px;
		background: transparent;
		color: var(--text-muted);
		letter-spacing: -0.03em;
		cursor: pointer;
		transition: background-color var(--fade);

		&:hover {
			background: var(--fill-strong);
		}

		&:focus-visible {
			outline-offset: -2px;
		}

		&:disabled {
			opacity: 0.35;
			cursor: default;
			background: none;
		}
	}

	.taken {
		font-weight: 650;
		color: var(--text);
	}

	.year > [aria-pressed='true'] {
		background: var(--primary);
		color: var(--on-primary);
		font-weight: 650;
	}

	.list {
		width: 100%;
		margin-top: 6px;
		color: var(--primary);
		font-weight: 600;
	}
</style>
