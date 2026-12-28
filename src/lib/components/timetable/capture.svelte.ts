import { deliverImage } from './share.ts';
import type { Messages } from '../../settings.svelte.ts';

/** What a poster is given. */
export interface Drawing {
	/** Whose it is, for the title. May be empty. */
	name: string;
	ondraw: (image: Blob) => void;
	onfail: (error: unknown) => void;
}

/** Turns a page into an image. While there is a `drawing`, the page mounts its poster for it. */
export class Capture {
	drawing = $state.raw<Drawing | null>(null);

	start(name: string, copy: boolean, l: Messages) {
		const image = new Promise<Blob>((ondraw, onfail) => (this.drawing = { name, ondraw, onfail }));
		const finish = () => (this.drawing = null);
		image.then(finish, finish);
		deliverImage(image, copy, l);
	}
}
