<script lang="ts">
	import type { ComponentProps, Snippet } from 'svelte';
	import { SegmentButton } from 'nunui';

	type SegmentButtonOption = NonNullable<ComponentProps<typeof SegmentButton>['options']>[number];

	interface Props {
		maxPage: number;
		page?: number;
		maxPageShow: number;
		label?: string;
		children?: Snippet;
	}

	let { maxPage, page = $bindable(1), maxPageShow, label, children }: Props = $props();

	let beginPage = $derived(Math.floor((page - 1) / maxPageShow) * maxPageShow + 1);
	let showPrev = $derived(page > maxPageShow);
	let showNext = $derived(beginPage + maxPageShow <= maxPage);
	let options = $derived<SegmentButtonOption[]>([
		...(showPrev ? [{ value: 'first', label: '<<' }, { value: 'prev', label: '<' }] : []),
		...Array.from({ length: maxPageShow }, (_, i) => beginPage + i)
			.filter((p) => p <= maxPage)
			.map((p) => ({ value: p, label: String(p) })),
		...(showNext ? [{ value: 'next', label: '>' }, { value: 'last', label: '>>' }] : [])
	]);

	function select(option: SegmentButtonOption) {
		const target = { first: 1, prev: beginPage - 1, next: beginPage + maxPageShow, last: maxPage }[String(option.value)];
		page = Math.max(1, target ?? +option.value);
	}
</script>

<div class="paginator">
	<div>
		{@render children?.()}
		<SegmentButton small {options} value={page} onselect={select} aria-label={label} />
	</div>
</div>

<style>
	.paginator {
		width: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 10px 0;

		div {
			display: flex;
			flex-direction: column;
		}
	}
</style>
