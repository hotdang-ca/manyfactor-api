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
            "private_key_id": "***REMOVED***",
            "private_key": "***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n***REMOVED***\n",
            "client_email": "***REMOVED***",
            "client_id": "107623069735486167815",
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
            "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
            "client_x509_cert_url": "***REMOVED***"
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
        console.log(`sent a message for ${device.name}`);
        
        this.firebaseAdmin.messaging().send(message.getJsonObject())
            .then((response: any) => callback(response))
            .catch(() => callback('Error sending notification'));
    }
}