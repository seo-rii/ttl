import { inflateSync } from 'node:zlib';

/** These Hancom exports use Flate streams, Identity-H glyphs and ToUnicode
 * maps. Preserve coordinates in document units for the multi-column PDFs.
 * The optional zero-based page lets the Sejong crawler skip other streams. */
export function hwpPdfRuns(pdf: Buffer, page?: number) {
	const data = pdf.toString('latin1');
	const pages = [...data.matchAll(/^(\d+) 0 obj\s*<<\s*\/Type \/Page\b[^>]*?\/Contents (\d+) 0 R/gm)];
	const stream = (id: string) => {
		const start = data.indexOf('\n' + id + ' 0 obj\n');
		const begin = data.indexOf('\nstream\n', start);
		const end = data.indexOf('\nendstream', begin);
		if (start < 0 || begin < 0 || end <= begin || !data.slice(start, begin).includes('/FlateDecode')) {
			throw new Error('Missing PDF stream ' + id);
		}
		return inflateSync(Uint8Array.from(pdf.subarray(begin + 8, end)), { maxOutputLength: 3_000_000 }).toString('latin1');
	};
	if (!data.startsWith('%PDF-') || !pages.length || (page !== undefined && !pages[page])) return [];
	const fonts = new Map<string, Map<number, number>>();
	for (const [, font, id] of data.matchAll(/\/Name \/(F\d+)\s+[^>]*?\/ToUnicode (\d+) 0 R/g)) {
		const map = new Map<number, number>();
		for (const entry of stream(id).matchAll(/^<([\da-f]{4})> <([\da-f]{4})>(?: <([\da-f]{4})>)?$/gim)) {
			const first = parseInt(entry[1], 16), last = entry[3] ? parseInt(entry[2], 16) : first;
			const start = parseInt(entry[3] ?? entry[2], 16);
			for (let i = first; i <= last; i++) map.set(i, start + i - first);
		}
		fonts.set(font, map);
	}
	return (page === undefined ? pages : [pages[page]]).map(([, , id]) => {
		const content = stream(id);
		const runs = [];
		for (const [, font, position, block] of content.matchAll(/BT\s+\/(F\d+)([^[]*)\[([^\]]*)\]TJ\s+ET/g)) {
			let text = '';
			const glyphs = fonts.get(font);
			if (!glyphs) throw new Error('Missing PDF font ' + font);
			for (const [, hex] of block.matchAll(/<([a-f\d]+)>/gi)) {
				for (let i = 0; i < hex.length; i += 4) {
					const code = glyphs.get(parseInt(hex.slice(i, i + 4), 16));
					if (code === undefined) throw new Error('Unmapped PDF glyph');
					text += String.fromCharCode(code);
				}
			}
			const coords = /([\d.]+)\s+([\d.]+)\s+Tm/.exec(position);
			runs.push({ font, text, x: Number(coords?.[1]), y: Number(coords?.[2]) });
		}
		return runs;
	});
}
