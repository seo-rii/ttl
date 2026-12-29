/** As long as nunui's ripples, so that all buttons feel the same. */
const SHOWN = 400;
const FADE = 200;
/** A finger that moves on within this time is scrolling. */
const TOUCH_DELAY = 90;

/** What a press at this element lights up. Nothing where nunui has a ripple of its own. */
function surfaceOf(target: EventTarget | null) {
	const button = target instanceof Element ? target.closest<HTMLElement>('button, a, [role="option"]') : null;
	if (!button || button.matches(':disabled, [aria-disabled="true"]')) return null;
	if (button.closest('[data-nnr]') || button.querySelector('[data-nnr]')) return null;
	// Links within a text have no shape.
	if (getComputedStyle(button).display === 'inline') return null;
	// A table row is one surface, whichever part of it is the button.
	return button.classList.contains('icon-button') ? button : (button.closest<HTMLElement>('.striped > *') ?? button);
}

/** Spreads a ripple from where a button is pressed. Listens on the document, so buttons need nothing for it. */
export function ripple({ target, clientX, clientY, pointerId, pointerType, button }: PointerEvent) {
	const surface = button ? null : surfaceOf(target);
	if (!surface) return;

	const { left, top, width, height } = surface.getBoundingClientRect();
	const [x, y] = [clientX - left, clientY - top];
	const layer = document.createElement('span');
	layer.className = 'ripple';
	layer.ariaHidden = 'true';
	layer.style.cssText = `--x:${x}px;--y:${y}px;--radius:${Math.hypot(Math.max(x, width - x), Math.max(y, height - y))}px`;

	let since = 0;
	const show = () => {
		if (since) return;
		since = performance.now();
		surface.dataset.ripple = '';
		surface.append(layer);
	};
	const delay = pointerType === 'mouse' ? 0 : window.setTimeout(show, TOUCH_DELAY);
	if (!delay) show();

	const release = new AbortController();
	const end = (event: PointerEvent) => {
		if (event.pointerId !== pointerId) return;
		release.abort();
		clearTimeout(delay);
		if (event.type === 'pointerup') show();
		if (!since) return;
		const rest = Math.max(0, SHOWN - (performance.now() - since));
		setTimeout(() => layer.classList.add('gone'), rest);
		setTimeout(() => {
			layer.remove();
			if (!surface.querySelector(':scope > .ripple')) delete surface.dataset.ripple;
		}, rest + FADE);
	};
	document.addEventListener('pointerup', end, { capture: true, signal: release.signal });
	document.addEventListener('pointercancel', end, { capture: true, signal: release.signal });
}
