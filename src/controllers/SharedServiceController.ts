import { SharedProviderService } from "../services/SharedProviderService";
import { Request, Response } from "express";
import { boundClass } from "autobind-decorator";

@boundClass
export class SharedServiceController {
    private readonly _sharedProviderService: SharedProviderService;

    constructor(sharedProviderService: SharedProviderService) {
        this._sharedProviderService = sharedProviderService;
    }
    
    public async getAll(_: Request, res: Response) {
        const allProviders = await this._sharedProviderService.getAll();

        return res.status(200).json({
            providers: allProviders,
        });
    }

    public async getById(req: Request, res: Response) {
        const { id } = req.params;
        const provider = await this._sharedProviderService.getById(id);
        if (provider) {
            return res.status(200).json({ provider });
        }

        return res.status(404).json({ error: 'Not found' });
    }

    public async findByName(req: Request, res: Response) {
        const { name } = req.params;

        const provider = await this._sharedProviderService.getByName(name);
        if (provider) {
            return res.status(200).json({ provider });
        }

        return res.status(404).json({ error: 'Not found' });
    }

    public async findByNumber(req: Request, res: Response) {
        const { number } = req.params;

        const provider = await this._sharedProviderService.getByNumber(number);
        if (provider) {
            return res.status(200).json({ provider });
        }

        return res.status(404).json({ error: 'Not found' });
    }
}