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

    public deleteMemory(redirectId: string): void {
        this._memoryStore.forEach((content) => {
            const idx = content.findIndex((c) => c.id === redirectId);
            if (idx > -1) {
                let newArray = content;
                newArray.splice(idx, 1);
                content = newArray;
                return;
            }
        });
    }

    public getAllMemories(): any {
        return this._memoryStore;
    }
}
