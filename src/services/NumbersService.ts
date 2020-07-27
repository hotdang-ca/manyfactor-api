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
    private readonly testTwilioClient: any;

    constructor() {
        const prodAccountId = 'AC9af1a1d1e6cf90412707a5847ff031f1';
        // const testAccountId = 'AC43041129c5f89d41af2b2e34241db268';
        const prodKey = 'bdc9dd0c55314f2a53fb83e568ac06a5';
        // const testKey = '39f3a6c3ef33923e3a34e16c54876315';

        this.twilioClient = require('twilio')(prodAccountId, prodKey, { 
            lazyLoading: true 
        });

        // this.testTwilioClient = require('twilio')(testAccountId, testKey, { 
        //     lazyLoading: true 
        // });
    
        console.log('Numbers Service created.');
    }

    public async findAvailableNumbers(numberOptions: any): Promise<any> {
        const listOptions: any = { 
            ...numberOptions,
            smsEnabled: true,
            excludeAllAddressRequired: true,
        }

        return this.twilioClient.availablePhoneNumbers(CountryCodes.CANADA)
            .local
            .list(listOptions)
            .then((availableNumber: any) => {
                console.log('available numbers', availableNumber);
                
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

        let sid;
        let phoneNumber;

        // provision number
        [sid, phoneNumber] = await this.twilioClient.incomingPhoneNumbers
            .create({ phoneNumber: number, smsUrl:'https://beta.manyfactor.io/api/webhooks/incoming-sms', })
            .then((incoming_phone_number: TwilioCreatedNumber) => {
                const { sid, phoneNumber } = incoming_phone_number;
                return [sid, phoneNumber];
            }).catch((err: any) => {
                console.log('TEST TWILIO ERROR: ', err.message);
                // return ['123', '+12040000000' ];
                throw [null, null];
            });
        
        if (!sid || !phoneNumber) {
            throw new Error('Was not able to purchase a number.');
        }

        const createData: any = {
            sid,
            user: sub,
            phoneNumber,
        };

        const created = await getRepository(PhoneNumber).create(createData);
        await getRepository(PhoneNumber).save(created);

        return phoneNumber;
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