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
        const redirect = await this.redirectsService.create(req.body);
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
}