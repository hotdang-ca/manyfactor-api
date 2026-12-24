import { ChallengeType } from '../enums/ChallengeType';
import { z } from 'zod';
import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'

import { UsersService } from "../services/UsersService";

const nameField = z.string().trim().min(1);

@boundClass
export class UsersController {
    constructor(private readonly usersService: UsersService) {}

    public async list(req: Request, res: Response) {
        const user = await this.usersService.getById(res.locals.jwt.sub);
        return res.json({ users: user ? [user] : [] });
    }

    public async getById(req: Request, res: Response) {
        const user = await this.usersService.getById(res.locals.jwt.sub);
        if (!user) return res.sendStatus(404);
        return res.json({ user });
    }

    public async updateById(req: Request, res: Response) {
        const input = z.object({
            firstName: nameField,
            lastName: nameField,
            preferredLoginMethod: z.enum(ChallengeType),
            additionalLoginMethod: z.enum(ChallengeType).nullable(),
        }).partial().safeParse(req.body);
        if (!input.success || !Object.keys(input.data).length) return res.sendStatus(400);
        const user = await this.usersService.updateById(res.locals.jwt.sub, input.data);
        return res.status(201).json({ user });
    }

    public async signUp(req: Request, res: Response) {
        const input = z.object({
            email: z.email(),
            firstName: nameField,
            lastName: nameField,
        }).safeParse(req.body);
        if (!input.success) return res.sendStatus(400);
        const { email, firstName, lastName } = input.data;
        try {
            const user = await this.usersService.signUp(email, firstName, lastName);
            return res.json({ user });
        } catch (error) {
            if (error.code === '22021') return res.sendStatus(400);
            if (error.code === '23505') return res.sendStatus(409);
            throw error;
        }
    }
}
