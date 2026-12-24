import { Request, Response } from 'express';
import { boundClass } from 'autobind-decorator';
import { z } from 'zod';
import { DeviceService } from '../services/DeviceService';

const fields = z.object({ name: z.string(), firebaseToken: z.string().nullable() }).partial();

@boundClass
export class DeviceController {
    constructor(private readonly deviceService: DeviceService) {}

    public async getById(req: Request, res: Response) {
        const device = await this.deviceService.getById(req.params.id, res.locals.jwt.sub);
        return device ? res.json({ device }) : res.sendStatus(404);
    }

    public async create(req: Request, res: Response) {
        const input = fields.safeParse(req.body);
        if (!input.success) return res.sendStatus(400);
        const device = await this.deviceService.create(res.locals.jwt.sub, input.data);
        return res.json({ device });
    }

    public async delete(req: Request, res: Response) {
        const deleted = await this.deviceService.removeById(req.params.id, res.locals.jwt.sub);
        return res.sendStatus(deleted ? 204 : 404);
    }

    public async updateById(req: Request, res: Response) {
        const input = fields.safeParse(req.body);
        if (!input.success || !Object.keys(input.data).length) return res.sendStatus(400);
        const device = await this.deviceService.updateById(req.params.id, res.locals.jwt.sub, input.data);
        return device ? res.status(201).json({ device }) : res.sendStatus(404);
    }
}
