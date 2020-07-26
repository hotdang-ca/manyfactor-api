import { getRepository } from "typeorm";
import { PhoneNumber } from "../entity/PhoneNumber";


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

interface TwilioCreatedNumber {
    sid: string;
    phoneNumber: string;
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

    public async purchase(number: string, sub: string) {
        if (!sub) {
            throw new Error('No subscriber for number.');
        }

        // provision number
        return this.twilioClient.incomingPhoneNumbers
            .create({ phoneNumber: number })
            .then(async (incoming_phone_number: TwilioCreatedNumber) => {
                const { sid, phoneNumber } = incoming_phone_number;
                // set up webhook on the number
                const createData: any = {
                    sid,
                    user: sub,
                    phoneNumber,
                };

                const created = await getRepository(PhoneNumber).create(createData);
                await getRepository(PhoneNumber).save(created);

                return this.twilioClient.incomingPhoneNumbers(sid)
                    .update({
                        smsUrl: 'https://beta.manyfactor.io/api/webhooks/incoming-sms',
                    }).then((updatedPhoneNumber: any) => {
                        return updatedPhoneNumber;
                    }).catch((err: any) => {
                        console.log('TWILIO ERROR', err);
                    });
            })
            .catch((err: any) => {
                console.log('TWILIO ERROR', err);
            });        
    }

    public async release(phoneNumber: string, sub: string) {
        // need SID

        // TODO: check that this number isn't used in any redirects
        const number = await getRepository(PhoneNumber).findOneOrFail({
            where: [
                { 
                    phoneNumber,
                    user: sub,
                }
            ]
        });

        const { sid } = number;

        try {
            const result = await this.twilioClient.incomingPhoneNumbers(sid).remove();
            if (result) {
                await getRepository(PhoneNumber).delete(number.id);
            }

            return result;
        } catch (e) {
            return false;
        }
    }
}