import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'
import { NumbersService } from "../services/NumbersService";
import { RedirectsService } from "../services/RedirectsService";
import { SharedNumberService } from "../services/SharedNumberService";
import { SharedPhoneNumber } from "../entity/SharedPhoneNumber";

@boundClass
export class NumbersController {
    private readonly numbersService: NumbersService;
    private readonly redirectsService: RedirectsService;
    private readonly sharedNumbersService: SharedNumberService;

    constructor(
        numbersService: NumbersService,
        redirectsService: RedirectsService,
        sharedNumbersService: SharedNumberService,
    ) {
        this.numbersService = numbersService;
        this.redirectsService = redirectsService;
        this.sharedNumbersService = sharedNumbersService;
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
        
        try {
            const { phoneNumber } = await this.numbersService.findAvailableNumbers(numberOptions);
            return res.status(200).json({ phoneNumber });
        } catch {
            return res.status(502).json({ error: 'Number provider unavailable' });
        }
    }

    public async purchase(req: Request, res: Response) {
        const { phoneNumber } = req.params;
        const { sub } = res.locals.jwt;

        try {
            const purchaseRecord = await this.numbersService.purchase(phoneNumber, sub);

            if (!purchaseRecord) return res.sendStatus(403);
            return res.status(200).json(purchaseRecord);
        } catch {
            return res.sendStatus(400);
        }
    }

    public async release(req: Request, res: Response) {
        const { phoneNumber } = req.params;
        const { sub } = res.locals.jwt;

        const releaseRecord = await this.numbersService.release(phoneNumber, sub);
        
        if (releaseRecord === 'in-use') return res.sendStatus(409);
        if (releaseRecord === null) return res.sendStatus(404);
        const result = {
            deleted: releaseRecord,
        };

        return res.status(200).json(result);
    }

    public async findSharedProviderNumber(req: Request, res: Response) {
        const { shortCode } = req.params;

        const recordsUsingThisShortcode = await this.redirectsService.getByIncomingShortcode(shortCode);
        const sharedNumbers = await this.sharedNumbersService.getAll();

        let availableNumber: SharedPhoneNumber;

        for (const sharedNumber of sharedNumbers) {
            if (recordsUsingThisShortcode.findIndex((r) => r.source === sharedNumber.phoneNumber) > -1) {
                continue;
            }

            availableNumber = sharedNumber;
            break;
        }

        if (!availableNumber) {
            return res.status(404).json({ error: 'No available number.' });
        }

        return res.status(200).json({ availableNumber });
    }
}