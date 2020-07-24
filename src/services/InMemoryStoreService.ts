import { v4 as uuidv4 } from 'uuid';

export class InMemoryStoreService {
    private _memoryStore: Map<string,any[]>;

    constructor() {
        this._memoryStore = new Map<string,any[]>();
        console.log('InMemory Service created.');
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
                id: uuidv4(),
            });

        this._memoryStore.set(key, memoryContents);
        let size = 0;
        this._memoryStore.forEach((content) => {
            size += content.length;
        })

        console.log(`${size} 2FAs in memory.`, this._memoryStore);
    }

    public deleteMemory(redirectId: string): void {
        this._memoryStore.forEach((content) => {
            const idx = content.findIndex((c) => c.id === redirectId);
            if (idx > -1) {
                console.log(`found at ${idx}:`, content[idx]);
                let newArray = content;
                newArray.splice(idx, 1);
                content = newArray;
                return;
            }
        });
    }

    public getAllMemories(): any {
        console.log('memoryStore', this._memoryStore);
        return this._memoryStore;
    }
}