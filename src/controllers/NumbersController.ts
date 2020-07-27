import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'
import { NumbersService } from "../services/NumbersService";

@boundClass
export class NumbersController {
    private readonly numbersService: NumbersService;

    constructor(numbersService: NumbersService) {
        this.numbersService = numbersService;
    }

    /**
     * Search for available twilio numbers
     */
    public async listNumbers(req: Request, res: Response) {
        const { region } = req.params;

        const numberOptions: any = {
            limit: 1,
        };

        if (region !== 'any') {
            numberOptions.inRegion = region.toUpperCase();
        }
        
        console.log('number options', numberOptions);

        const firstAvailableNumber = await this.numbersService.findAvailableNumbers(numberOptions);
        const { phoneNumber } = firstAvailableNumber;
        return res.status(200).json({ phoneNumber });
    }

    public async purchase(req: Request, res: Response) {
        const { phoneNumber } = req.params;
        const { sub } = req.jwt as any;

        try {
            const purchaseRecord = await this.numbersService.purchase(phoneNumber, sub);
            console.log('purcahse record', purchaseRecord);

            return res.status(200).json(purchaseRecord);
        } catch (err) {
            console.log('error', err);
            return res.status(400).json({ error: err.message });
        }
    }

    public async release(req: Request, res: Response) {
        const { phoneNumber } = req.params;
        const { sub } = req.jwt as any;

        // TODO: consider holding on to the number for re-use
        const releaseRecord = await this.numbersService.release(phoneNumber, sub);
        
        const result = {
            deleted: releaseRecord,
        };

        return res.status(200).json(result);
    }
}