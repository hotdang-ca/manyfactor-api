import { Providers } from '../providers';
import { FirebaseMessage } from "../models/FirebaseMessage";
import { DeviceService } from "./DeviceService";

export class NotificationService {
    constructor(private readonly deviceService: DeviceService, private readonly providers: Pick<Providers, 'push'>) {}

    async sendMessage(deviceId: string, userId: string, message: FirebaseMessage) {
        const device = await this.deviceService.getById(deviceId, userId);
        if (!device || !device.firebaseToken) {
            throw new Error('No such device.');
        }

        message.setFirebaseToken(device.firebaseToken);
        await this.providers.push(message.getJsonObject());
    }
}
