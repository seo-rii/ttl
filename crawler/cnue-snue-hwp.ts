import { inflateRawSync } from 'node:zlib';
import XLSX from 'xlsx';

/** Single-section HWP5 attachments in the SNUE and CNUE public notices. */
export function hwpParagraphs(file: Buffer) {
	const streams: { name: string; content: Buffer }[] = XLSX.CFB.read(file, { type: 'buffer' }).FileIndex;
	const body = streams.find((stream) => stream.name === 'Section0');
	if (!body) throw new Error('Missing HWP body');
	const section = inflateRawSync(Uint8Array.from(body.content));
	const paragraphs = [];
	for (let offset = 0; offset < section.length;) {
		const header = section.readUInt32LE(offset);
		offset += 4;
		let size = header >>> 20;
		if (size === 4095) {
			size = section.readUInt32LE(offset);
			offset += 4;
		}
		if (offset + size > section.length) throw new Error('Truncated HWP record');
		// HWP5 PARA_TEXT. Inline and extended controls occupy eight UTF-16 units.
		if ((header & 1023) === 67) {
			const text = section.toString('utf16le', offset, offset + size)
				.replace(/[\x01-\x09\x0b\x0c\x0e-\x17].{7}/gs, '').replace(/[\x00-\x1f]/g, ' ').trim();
			if (text) paragraphs.push(text);
		}
		offset += size;
	}
	return paragraphs;
}
