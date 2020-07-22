import { Request, Response } from "express";
import { RedirectsService } from "../services/RedirectsService";
import { boundClass } from "autobind-decorator";

@boundClass
export class RedirectsController {
    private readonly redirectsService: RedirectsService;

    constructor(service: RedirectsService) {
        this.redirectsService = service;
    }

    public async create(req: Request, res: Response) {
        // if using off the users endpoint, it won't have a user id; so let's assign it here.
        let payload = req.body;
        if (req.params && req.params.id) {
            payload = {
                ...payload,
                user: req.params.id,
            };
        }

        console.log('new redirect', payload);
        const redirect = await this.redirectsService.create(payload);
        return res.send({ redirect });
    }

    public async listByUserId(req: Request, res: Response) {
        const redirects = await this.redirectsService.getByUserId(req.params.id);
        return res.send({ redirects });
    }

    public async delete(req: Request, res: Response) {
        const { id } = req.params;
        await this.redirectsService.removeById(id);
        return res.status(204).send();
    }

    public async updateById(req: Request, res: Response) {
        const { id } = req.params;

        try {
            const updated = await this.redirectsService.updateById(id, req.body);
            return res.status(201).send({ redirect: updated });
        } catch (e) {
            return res.status(404).json({ error: e.message });
        }
    }

    public async requestNumber(req: Request, res: Response) {
        const { id } = req.params;
        const { region } = req.body;
        
        await this.redirectsService.requestNumber(id, region);
        return res.status(200).json({ status: 'ok' });
    }
}