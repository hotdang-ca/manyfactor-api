export interface EphemeralPayloadStore {
    put(id: string, payload: string, ttlMs: number, receivedAt?: number): void;
    has(id: string): boolean;
    get(id: string): string | undefined;
    consume(id: string): string | undefined;
    delete(id: string): void;
}

export class InMemoryStoreService implements EphemeralPayloadStore {
    private readonly entries = new Map<string, { bytes: Buffer; expires: number; timer: NodeJS.Timeout }>();

    constructor(private readonly now: () => number) {}

    put(id: string, payload: string, ttlMs: number, receivedAt = this.now()) {
        this.delete(id);
        const expires = receivedAt + ttlMs;
        const remaining = expires - this.now();
        if (remaining <= 0) return;
        const timer = setTimeout(() => this.delete(id), remaining).unref();
        this.entries.set(id, { bytes: Buffer.from(payload), expires, timer });
    }

    has(id: string) {
        const entry = this.entries.get(id);
        if (!entry) return false;
        if (entry.expires > this.now()) return true;
        this.delete(id);
        return false;
    }

    get(id: string) {
        return this.has(id) ? this.entries.get(id).bytes.toString() : undefined;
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
