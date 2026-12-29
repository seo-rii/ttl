<script lang="ts">
	/** A graduation cap, as large as the text beside it. */
	let { still = false }: {
		/** Without movement, for an image. */
		still?: boolean;
	} = $props();
</script>

<span class:still aria-hidden="true"></span>

<style>
	/* A mask, as the saved image keeps neither an icon font nor the gradient of an SVG. */
	span {
		flex: none;
		display: inline-block;
		align-self: center;
		vertical-align: -0.16em;
		width: 1.5em;
		height: 1.16em;
		margin-left: 0.3em;
		background: linear-gradient(
			120deg,
			light-dark(oklch(0.62 calc(0.13 * var(--tint)) calc(var(--hue) + 12 * var(--lean))), oklch(0.77 calc(0.11 * var(--tint)) calc(var(--hue) + 12 * var(--lean)))),
			light-dark(oklch(0.72 calc(0.12 * var(--tint)) calc(var(--hue) + 67 * var(--lean))), oklch(0.82 calc(0.09 * var(--tint)) calc(var(--hue) + 67 * var(--lean))))
		);
		mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 96 74'%3E%3Cg stroke='%23000' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath stroke-width='6' d='M48 7 90 25 48 43 6 25z'/%3E%3Cpath stroke-width='4' d='M24 41v13q24 14 48 0V41L48 51z'/%3E%3Cpath stroke-width='4' fill='none' d='M89 30v18'/%3E%3C/g%3E%3Ccircle cx='89' cy='53' r='4.5'/%3E%3C/svg%3E")
			center / contain no-repeat;

		@media (prefers-reduced-motion: no-preference) {
			&:not(.still) {
				animation: land var(--move-slow) 250ms backwards;
			}
		}
	}

	@keyframes land {
		from {
			opacity: 0;
			transform: translateY(-0.7em) rotate(-24deg);
		}
	}
</style>
