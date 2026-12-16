const XZ_MAGIC = [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00];

export class NotAReportError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "NotAReportError";
    }
}

function startsWith(head: Uint8Array, magic: number[]): boolean {
    return head.length >= magic.length && magic.every((b, i) => head[i] === b);
}

async function loadXz() {
    try {
        return await import("xz-decompress");
    } catch {
        throw new Error("Couldnt load the xz decompressor, refresh the page and try again");
    }
}

export async function decompressReport(file: Blob): Promise<Uint8Array> {
    const head = new Uint8Array(await file.slice(0, XZ_MAGIC.length).arrayBuffer());
    if (!startsWith(head, XZ_MAGIC)) {
        throw new NotAReportError("This isnt an Amethyst report");
    }
    const { XzReadableStream } = await loadXz();
    const stream = new XzReadableStream(file.stream());
    return new Uint8Array(await new Response(stream).arrayBuffer());
}
