export class FirebaseMessage {
    private readonly body: string;
    private readonly title: string;
    private token: string | null;

    constructor(body: string, title: string, token?: string) {
        this.body = body;
        this.title = title;
        this.token = token;
    }

    setFirebaseToken(newToken: string) {
        this.token = newToken;
    }

    getJsonObject(): any {
        if (this.token == null) {
            throw new Error('Message has no token.');
        }

        return {
            notification: {
                body: this.body,
                title: this.title,
            },
            android: {
                notification: {
                    click_action: 'FLUTTER_NOTIFICATION_CLICK',
                    notification_priority: 'PRIORITY_MAX',
                }
            },
            data: {
                content: this.body,
            },
            token: this.token,
        };
    }
}