import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'

import { UsersService } from "../services/UsersService";

@boundClass
export class UsersController {
    private readonly usersService: UsersService;

    constructor(service: UsersService) {
        this.usersService = service;
    }
    /**
     * List all users w/o relations
     */
    public async list(req: Request, res: Response) {
        console.log(req.headers);
        
        const users = await this.usersService.all();
        return res.json({ users });
    }

    /**
     * Create a User record from req.body
     */
    public async create(req: Request, res: Response) {
        const user = await this.usersService.create(req.body);
        return res.send({ user });
    }

    public async getById(req: Request, res: Response) {
        const { id } = req.params;

        try {
            const user = await this.usersService.getById(id);
            return res.status(200).json({ user });
        } catch (e) {
            return res.status(404).json({ error: e.message });
        }
    }

    public async updateById(req: Request, res: Response) {
        const { id } = req.params;

        try {
            const updated = await this.usersService.updateById(id, req.body);
            return res.status(201).send({ user: updated });
        } catch (e) {
            return res.status(404).json({ error: e.message });
        }
    }

    /**
     * The sign up endpoint. Create's a student, and has
     * room for additional setup.
     */
    public async signUp(req: Request, res: Response) {
        const student = await this.usersService.create(req.body);
        return res.status(200).send({ student });
    }
}