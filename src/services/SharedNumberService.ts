import { SharedPhoneNumber } from "../entity/SharedPhoneNumber";
import { EntityManager } from "typeorm";
import { boundClass } from "autobind-decorator";

@boundClass
export class SharedNumberService {
    constructor(private readonly db: EntityManager) {}

    public async getAll(): Promise<SharedPhoneNumber[]> {
        const allNumbers: SharedPhoneNumber[] = await this.db.getRepository(SharedPhoneNumber).find();
        return allNumbers;
    }
}