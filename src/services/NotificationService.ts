import { Providers } from '../providers';
import { FirebaseMessage } from "../models/FirebaseMessage";
import { DeviceService } from "./DeviceService";

export class NotificationService {
    constructor(private readonly deviceService: DeviceService, private readonly providers: Pick<Providers, 'push'>) {}

    async sendMessage(deviceId: string, message: FirebaseMessage, callback: (response: any) => void) {
        const device = await this.deviceService.getById(deviceId);
        if (!device || !device.firebaseToken) {
            throw new Error('No such device.');
        }

        message.setFirebaseToken(device.firebaseToken);
        console.log(`sent a message for ${device.name}`);
        
        return this.providers.push(message.getJsonObject())
            .then((response: any) => callback(response))
            .catch(() => callback('Error sending notification'));
    }
}