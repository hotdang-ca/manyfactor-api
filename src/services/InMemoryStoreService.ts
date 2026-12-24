import { randomUUID } from 'node:crypto';

export class InMemoryStoreService {
    private _memoryStore: Map<string,any[]>;

    constructor() {
        this._memoryStore = new Map<string,any[]>();
    }

    public getMemory(key: string): any {
        return this._memoryStore.get(key) || [];
    }

    public storeMemory(key: string, contents: any): void {
        if (!this._memoryStore.get(key)) {
            this._memoryStore.set(key, []);
        }

        const memoryContents: any[] = this._memoryStore.get(key);
        memoryContents.push(
            {
                ...contents,
                id: randomUUID(),
            });

        this._memoryStore.set(key, memoryContents);
    }

    public deleteMemory(redirectId: string, messageId: string): boolean {
        const messages = this.getMemory(redirectId);
        const index = messages.findIndex((message: { id: string }) => message.id === messageId);
        if (index < 0) return false;
        messages.splice(index, 1);
        return true;
    }
}
