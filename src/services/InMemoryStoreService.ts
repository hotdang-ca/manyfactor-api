export interface EphemeralPayloadStore {
    put(id: string, payload: string, ttlMs: number): void;
    get(id: string): string | undefined;
    consume(id: string): string | undefined;
    delete(id: string): void;
}

export class InMemoryStoreService implements EphemeralPayloadStore {
    private readonly entries = new Map<string, { bytes: Buffer; expires: number; timer: NodeJS.Timeout }>();

    constructor(private readonly now: () => number) {}

    put(id: string, payload: string, ttlMs: number) {
        this.delete(id);
        const timer = setTimeout(() => this.delete(id), ttlMs).unref();
        this.entries.set(id, { bytes: Buffer.from(payload), expires: this.now() + ttlMs, timer });
    }

    get(id: string) {
        const entry = this.entries.get(id);
        if (!entry) return;
        if (entry.expires > this.now()) return entry.bytes.toString();
        this.delete(id);
    }

    consume(id: string) {
        const body = this.get(id);
        this.delete(id);
        return body;
    }

    delete(id: string) {
        const entry = this.entries.get(id);
        if (!entry) return;
        clearTimeout(entry.timer);
        entry.bytes.fill(0);
        this.entries.delete(id);
    }
}
