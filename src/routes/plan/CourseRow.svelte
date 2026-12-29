<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import { englishType } from '#lib/graduation/catalog.ts';
	import type { Course } from '#lib/graduation/model.ts';
	import type { Planner } from './planner.svelte.ts';

	interface Props extends HTMLButtonAttributes {
		planner: Planner;
		course: Course;
		/** Less prominent: the course is somewhere else already. */
		quiet?: boolean;
		highlighted?: boolean;
		/** What pressing the row does, when it is more than adding and removing. */
		hint?: string;
		/** The end of the row: a check, a term or a key. */
		end: Snippet;
	}

	let { planner, course, quiet = false, highlighted = false, hint, end, ...rest }: Props = $props();
	let { t } = $derived(planner);
	/** The part before the parenthesis: "인문사회선택(문학예술-핵심)" does not fit. */
	let type = $derived(t(course.type.split('(')[0], englishType(course.type)));
	let codes = $derived(course.code + (course.old ? ' · ' + course.old : ''));
</script>

<button type="button" class="row" class:quiet class:highlighted {...rest}>
	<span class="title">
		<span class="name">{planner.title(course)}</span>
		<span class="second">{course.code} · {t(course.type, englishType(course.type))} <b>{planner.credits([course])}</b></span>
	</span>
	<span class="code" title={codes}>{course.code}</span>
	<span class="type" title={t(course.type, englishType(course.type))}>{type}</span>
	<span class="credits">{planner.credits([course])}</span>
	<span class="end">{@render end()}{#if hint}<span class="sr-only">{hint}</span>{/if}</span>
</button>

<style>
	.row {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		width: 100%;
		min-height: 60px;
		padding: 6px 16px;
		border: 0;
		border-radius: inherit;
		background: transparent;
		color: var(--text);
		text-align: left;
		font-size: 14px;
		line-height: 1.22;
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums;
		cursor: pointer;

		&:focus-visible {
			outline-offset: -2px;
		}
	}

	.quiet {
		color: var(--text-muted);
	}

	.highlighted {
		background: var(--fill-strong);
	}

	.title {
		flex: 1;
		min-width: 0;
		padding-right: 12px;

		> span {
			display: block;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}

	.name {
		font-size: 16px;
		font-weight: var(--title-weight);
		letter-spacing: -0.025em;
	}

	.second {
		margin-top: 2px;
		font-size: 13.5px;
		color: var(--text-muted);

		b {
			font-weight: inherit;
		}
	}

	.code,
	.type,
	.credits {
		display: none;
	}

	.end {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		font-size: 13.5px;
		color: var(--text-muted);
	}

	@media (min-width: 1100px) {
		.row {
			min-height: 44px;
			padding: 0 8px;
		}

		.name {
			font-size: 15px;
		}

		.second {
			margin-top: 0;
			font-size: 12.5px;

			b {
				display: none;
			}
		}

		.credits {
			display: block;
			min-width: 52px;
			text-align: right;
			white-space: nowrap;
			color: var(--text-soft);
		}

		.end {
			width: 80px;
			font-size: 13px;
		}

		/* The panel names the container; its width depends on the window and the language. */
		@container courses (min-width: 660px) {
			.title > .second {
				display: none;
			}

			.code,
			.type {
				display: block;
				overflow: hidden;
				text-overflow: ellipsis;
				white-space: nowrap;
				box-sizing: border-box;
				padding-right: 8px;
				color: var(--text-muted);
			}

			.code {
				width: 92px;
			}

			.type {
				width: 112px;
			}
		}

		@container courses (min-width: 800px) {
			.code {
				width: 116px;
			}

			.type {
				width: 150px;
			}
		}
	}
</style>
