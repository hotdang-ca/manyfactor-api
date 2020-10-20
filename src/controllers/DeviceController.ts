import { Request, Response } from "express";
import { boundClass } from "autobind-decorator";

import { DeviceService } from "../services/DeviceService";

@boundClass
export class DeviceController {
    private readonly deviceService: DeviceService;

    constructor(service: DeviceService) {
        this.deviceService = service;
    }

    public async getById(req: Request, res: Response) {
        const device = await this.deviceService.getById(req.params.id);
        return res.send({ device });
    }
    
    public async create(req: Request, res: Response) {
        let payload = req.body;        
        const device = await this.deviceService.create(payload);
        return res.send({ device });
    }

    public async delete(req: Request, res: Response) {
        const { id } = req.params;
        await this.deviceService.removeById(id);
        return res.status(204).send();
    }

    public async updateById(req: Request, res: Response) {
        const { id } = req.params;

        try {
            const updated = await this.deviceService.updateById(id, req.body);
            return res.status(201).send({ redirect: updated });
        } catch (e) {
            return res.status(404).json({ error: e.message });
        }
    }
}