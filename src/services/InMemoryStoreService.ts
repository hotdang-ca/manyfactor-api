import { randomUUID } from 'node:crypto';

interface InboxMessage {
    id: string;
    from: string;
    body: string;
}

export class InMemoryStoreService {
    private readonly messages = new Map<string, InboxMessage[]>();

    public list(redirectId: string) {
        return (this.messages.get(redirectId) ?? []).map(({ id, from }) => ({ id, from }));
    }

    public consume(redirectId: string) {
        const messages = this.messages.get(redirectId) ?? [];
        this.messages.delete(redirectId);
        return messages;
    }

    public storeMemory(redirectId: string, contents: Omit<InboxMessage, 'id'>) {
        const messages = this.messages.get(redirectId) ?? [];
        messages.push({ ...contents, id: randomUUID() });
        this.messages.set(redirectId, messages);
    }

    public deleteMemory(redirectId: string, messageId: string) {
        const messages = this.messages.get(redirectId);
        if (!messages) return false;
        const index = messages.findIndex(message => message.id === messageId);
        if (index < 0) return false;
        messages.splice(index, 1);
        if (!messages.length) this.messages.delete(redirectId);
        return true;
    }
}
