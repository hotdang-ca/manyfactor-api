import { FirebaseMessage } from "../models/FirebaseMessage";
import { DeviceService } from "./DeviceService";

export class NotificationService {
    private readonly firebaseAdmin = require('firebase-admin');
    private readonly _deviceService: DeviceService;

    constructor(deviceService: DeviceService) {
        this._deviceService = deviceService;

        const serviceAccount = {
            "type": "service_account",
            "project_id": "manyfactor-f6fe5",
            "private_key_id": "c07a46d1394d96aa057e8fb06c4e70ad49e1f833",
            "private_key": "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQDMjYzMGdPGYlvo\nyup+C4gmmuP4W03nQWMSXL/zsrJ6AuTQVBEmSpO7Lrz7959ZopM7kihVMPsB792C\nV7zyiQRfdjWqk+5UMvOT2fRTHGXqxvAPPWHKiZNGUKYXes3DokrSxOinYjlzJa70\nA0CjfkmiQ+/Vg8ttIHEwIXVRi4tgjWV6jZL/THCUEvi7pZuQz2G6VbhPMDyGz3EK\nSSgQPT5qksFxE74wVyylxhedX+/S6Cckb/YtAYh1hCHTUl54oHiw65JunLARpTEL\nUcinOsGOfj5eX8M8rGam4SkoY+Oy3srZ7w57MxxgVF2h4xCeVkqXdhcuVsUdDEQj\nDNY4/Vr7AgMBAAECggEAM9op988QPPjP/Zn6iUsZD1gyM9HJVLbhi1URn5AL6Bv1\nrs2wrzk2a7u0Ulb6APnSQsaRDM9mwZ3xU8oz7nNHNX+8qOno/1UPI8qbQbowJ6yY\nS/SuZm4rdCabg9YwdMgeGYGqzEt87rB9wgNVDlzEA6sfD8vh9F7F8oJ4v9wUz7tz\n16N6DkvTPnDv6FVlggcNwvJMyvR3ZXs0ovoEfyx97fjb3Yu9DqwOqxADmdlHJqS/\n6UHvYrgBqUI9Cadt0YKvgTp2pdeT4ly9JQG2EDY8NVrv+G4BpBDnRw/nw3UVpmv7\ne4Yfpn2djKHuyTuwKLc+AFSR9oYLLGbbkydsbP+bUQKBgQD0u51ZGEDH9s02yPvg\nFrIlYn9PdvkY6SKB05dyQ75pGKPki/vkDpeAsiALLkkVEVbZaGNHE+u/Hdj5OL3Q\nWr2purxHuiKNntusnIlvNkpn/2nJ9Q4hlWtcTthblVlJM+TNVuxfGt+GeHHsE4F+\njLdeudAkSpnjoEyTiaMBIRXRCQKBgQDV+GFqH2pvVSsILkc0ptb0qFYg5KWe5MgZ\nioMuZDvwQ6rBPmnWXZUe2BH/hdXy/yVdusnPzXLa0BinoIF8dU/4TpcXyXIz7H+H\nJhUOsLb1O7I6ks1K5WSGAbEEYXyGcLZ/ZEJLFLz8m2oiXRQVwNJstlRZr4ubAyK2\nYLDM170A4wKBgEt2Tl5ajB8cisqJzqCaXvQIGxl1pfl4aZt+kwQ4v03Iu0CNqW34\n0d5tDlRkQUStxAnlljckfVzA51ZxmJXWZQUg/01ep6jjgvkGi5ovM2I973DGj0Tr\nvd8IsM4MjytzROnME7Z/oszj9rzEhvluilw7D2MhXbJCi1oy5oBCo2eBAoGBAIUK\nXB+tCvPQg+IhTDrrpeoXpP3szSH/5H8lBa3Zuv8IQ+rF0O7t3yN/e6liYQYnKOef\nlY30k36EN2A6x2hIVQHyc7XhlnW8jgrNXfh1Xj0a8hXDY4w3F4rPEG7F4rSA7qhF\nAYdHjL6QL6zQLQXdj7jyoX3mTaqDh5jYg/XKCoW7AoGAYN1Aw6lS9UJLZBJgFb6a\nLnCOVFSkOT0of+N8FzDeOC4CZhAX5om7gBIURirkNHNvXjkfr8m4j5mlGQb86Zow\nU5WSFOSdA3sEi+5z1pP0ZxynmwVpFVQxbYKFPumTWkgyhslRW3BkaWM3SRwAHGt9\nzMvnCC0F/znfGSGxEQOTt/o=\n-----END PRIVATE KEY-----\n",
            "client_email": "firebase-adminsdk-s72jv@manyfactor-f6fe5.iam.gserviceaccount.com",
            "client_id": "107623069735486167815",
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
            "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
            "client_x509_cert_url": "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-s72jv%40manyfactor-f6fe5.iam.gserviceaccount.com"
        };
        
        this.firebaseAdmin.initializeApp({
            credential: this.firebaseAdmin.credential.cert(serviceAccount),
            databaseURL: 'https://manyfactor-f6fe5.firebaseio.com',
        });
    }

    async sendMessage(deviceId: string, message: FirebaseMessage, callback: (response: any) => void) {
        const device = await this._deviceService.getById(deviceId);
        if (!device || !device.firebaseToken) {
            throw new Error('No such device.');
        }

        message.setFirebaseToken(device.firebaseToken);
        this.firebaseAdmin.messaging().send(message.getJsonObject()).then((response: any) => callback(response));
    }
}