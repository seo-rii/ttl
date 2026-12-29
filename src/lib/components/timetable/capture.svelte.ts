import { deliverImage } from './share.ts';
import { within } from '../../core/image.ts';
import type { Messages } from '../../settings.svelte.ts';

/** What was chosen for an image. */
export interface ImageOptions {
	/** Whose it is, for the title. May be empty. */
	name: string;
	/** Put a QR code of the share link on it. */
	qr: boolean;
}

/** What a poster is given. */
export interface Drawing extends ImageOptions {
	ondraw: (image: Blob) => void;
	onfail: (error: unknown) => void;
}

/** Turns a page into an image. While there is a `drawing`, the page mounts its poster for it. */
export class Capture {
	drawing = $state.raw<Drawing | null>(null);

	/** Does nothing while an image is being drawn. */
	start(options: ImageOptions, copy: boolean, l: Messages) {
		if (this.drawing) return;
		const image = within(30_000, new Promise<Blob>((ondraw, onfail) => (this.drawing = { ...options, ondraw, onfail })));
		const finish = () => (this.drawing = null);
		image.then(finish, finish);
		deliverImage(image, copy, l, () => this.start(options, copy, l));
	}
}
