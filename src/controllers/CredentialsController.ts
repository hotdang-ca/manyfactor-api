import { Request, Response } from "express";
import { boundClass } from 'autobind-decorator'
import * as Mailgun from 'mailgun-js';

import { CredentialsService } from "../services/CredentialsService";
import { UsersService } from '../services/UsersService';

@boundClass
export class CredentialsController {
    private readonly credentialsService: CredentialsService;
    private readonly mailgunApi: Mailgun.Mailgun;

    constructor(credentialService: CredentialsService, usersService: UsersService) {
        this.credentialsService = credentialService;
        
        this.mailgunApi = new Mailgun({
            apiKey: 'key-0c2e916be6b9ff6d2bc9edc4ae854236',
            domain: 'mg.hotdang.ca',
        });
    }

    /**
     * Create a Credential record from req.body
     */
    public async create(req: Request, res: Response) {
        try {
            const credential = await this.credentialsService.create(req.body);
            return res.send({ credential });
        } catch (e) {
            return res.status(400).json({ error: e.message });
        }

    }

    public async getById(req: Request, res: Response) {
        const { id } = req.params;

        try {
            const credential = await this.credentialsService.getById(id);
            return res.status(200).json({ credential });
        } catch (e) {
            return res.status(404).json({ error: e.message });
        }
    }

    public async updateById(req: Request, res: Response) {
        const { id } = req.params;

        try {
            const updated = await this.credentialsService.updateById(id, req.body);
            return res.status(201).send({ credential: updated });
        } catch (e) {
            return res.status(404).json({ error: e.message });
        }
    }

    public async register(req: Request, res: Response) {
        const credential = await this.credentialsService.create(req.body);
        return res.status(200).send({ credential });
    }

    public async login(req: Request, res: Response) {
        const { email  } = req.body;
        if (!email) {
            console.log('bad inputs.');
            return res.status(500).json({ error: 'Bad inputs' });
        }

        try {
            const credential = await this.credentialsService.getByEmail(email);

            if (!credential) {
                console.log('no member');
                return res.status(404).json({ error: 'No such user.'});
            }

            return res.status(200).json({ credential });
        } catch (e) {
            return res.status(404).json({ error: e.message });
        }
    }

    public async forgot(req: Request, res: Response) {
        // const { email } = req.body;
        
        // if (!email) {
        //     return res.status(400).json({ error: 'You must specify a principal' });
        // }

        // // TODO: use mailgun to send out password reset URL
        // try {
        //     const resetToken = await this.credentialsService.forgot(email);
        //     const { identifier, id } = resetToken;
            
        //     // send mail
        //     const data: Mailgun.messages.SendData = {
        //         from: 'Gradfor <gradfor@mg.hotdang.ca>',
        //         to: identifier,
        //         subject: 'Help with your Password reset',
        //         text: `Hey! Gradfor here. Someone has requested a password reset. If this was you, simply click here:\n\nhttps://gradfor.hotdang.ca/reset/${id}\n\nIf this was not you, please disregard this email.\n\n - The team at Gradfor`,
        //     };
            
        //     this.mailgunApi.messages().send(data, (error: Mailgun.Error, body: Mailgun.messages.SendResponse) => {
        //         if (!error) {
        //             console.log(`issued reset token ${identifier} to ${id}`);
        //             return res.status(200).json({ id });
        //         }
                
        //         console.error('Error sending mail: ', error.message);
        //         return res.status(error.statusCode).json(error);
        //     });
        // } catch (e) {
        //     return res.status(401).json({ error: e.message });
        // }
    }
}