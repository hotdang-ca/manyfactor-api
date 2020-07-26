

enum CountryCodes {
    CANADA = 'CA',
    USA = 'US',
};

interface TwilioNumberCapabilities {
    sms: boolean,
}

interface TwilioSearchOptions {
    limit: number;
    areaCode?: number;
    capabilities: TwilioNumberCapabilities,
}

export class NumbersService {
    private readonly twilioClient: any;

    constructor() {
        this.twilioClient = require('twilio')('AC9af1a1d1e6cf90412707a5847ff031f1', 'bdc9dd0c55314f2a53fb83e568ac06a5', { 
            lazyLoading: true 
        });
    
        console.log('Numbers Service created.');
    }

    public async findAvailableNumbers(areaCode: string, limit: number): Promise<any> {
        const listOptions: TwilioSearchOptions = { 
            limit, 
            capabilities: {
                sms: true,
            }
        }
        
        if (areaCode && areaCode !== 'any') {
            listOptions.areaCode = parseInt(areaCode);
        }

        return this.twilioClient.availablePhoneNumbers(CountryCodes.CANADA)
            .local
            .list(listOptions)
            .then((availableNumber: any) => {
                if (availableNumber.length) {
                    return availableNumber[0];
                }
                return {};
            }).catch((err: any) => {
                console.log('TWILIO ERROR', err);
            });
    }

    public async purchase(phoneNumber: string) {
        // provision number
        return this.twilioClient.incomingPhoneNumbers
            .create({phoneNumber })
            .then((incoming_phone_number: any) => {
                const { sid } = incoming_phone_number;
                // set up webhook on the number
                
                // TODO: we should store userId and sid

                return this.twilioClient.incomingPhoneNumbers(sid)
                    .update({
                        smsUrl: 'https://beta.manyfactor.io/api/webhooks/incoming-sms',
                    }).then((updatedPhoneNumber: any) => {
                        console.log('updated resource', updatedPhoneNumber);
                        return updatedPhoneNumber;
                    }).catch((err: any) => {
                        console.log('TWILIO ERROR', err);
                    });
            })
            .catch((err: any) => {
                console.log('TWILIO ERROR', err);
            });        
    }

    public async release(phoneNumber: string) {
        // need SID
        const sid = 'PN869d7aec6449bffb5ae8a8e01fb204a7';
        try {
            return await this.twilioClient.incomingPhoneNumbers(sid).remove();
        } catch (e) {
            return false;
        }
    }
}