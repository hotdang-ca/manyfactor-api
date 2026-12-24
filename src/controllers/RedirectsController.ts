import { Request, Response } from 'express';
import { boundClass } from 'autobind-decorator';
import { z } from 'zod';
import { RedirectsService } from '../services/RedirectsService';
import { SourceType } from '../enums/SourceType';
import { DestinationType } from '../enums/DestinationType';

const fields = z.object({
    name: z.string().trim().min(1),
    source: z.string().min(1),
    sourceType: z.enum(SourceType),
    sharedSecondarySource: z.string().nullable().optional(),
    destination: z.string(),
    destinationType: z.enum(DestinationType),
});

@boundClass
export class RedirectsController {
    constructor(private readonly redirectsService: RedirectsService) {}

    public async create(req: Request, res: Response) {
        const input = fields.safeParse(req.body);
        if (!input.success) return res.sendStatus(400);
        const redirect = await this.redirectsService.save(res.locals.jwt.sub, input.data);
        return redirect ? res.json({ redirect }) : res.sendStatus(403);
    }

    public async listByUserId(req: Request, res: Response) {
        const redirects = await this.redirectsService.getByUserId(res.locals.jwt.sub);
        return res.json({ redirects });
    }

    public async delete(req: Request, res: Response) {
        const deleted = await this.redirectsService.removeById(req.params.id, res.locals.jwt.sub);
        return res.sendStatus(deleted ? 204 : 404);
    }

    public async updateById(req: Request, res: Response) {
        const input = fields.partial().required({ name: true }).safeParse(req.body);
        if (!input.success) return res.sendStatus(400);
        const redirect = await this.redirectsService.save(res.locals.jwt.sub, input.data, req.params.id);
        return redirect ? res.status(201).json({ redirect }) : res.sendStatus(404);
    }
}
