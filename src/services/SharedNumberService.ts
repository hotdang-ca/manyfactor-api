import { SharedPhoneNumber } from "../entity/SharedPhoneNumber";
import { getRepository } from "typeorm";
import { boundClass } from "autobind-decorator";

@boundClass
export class SharedNumberService {
    constructor() {
        console.log('Shared Numbers Service created.');
    }

    public async getAll(): Promise<SharedPhoneNumber[]> {
        const allNumbers: SharedPhoneNumber[] = await getRepository(SharedPhoneNumber).find();
        return allNumbers;
    }
}