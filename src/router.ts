import { InboxService } from './services/InboxService';
import 'reflect-metadata';
const cors = require('cors');
import { Fido2 } from './utils/fido2-utils';
import { sessions } from './session';
import { AppConfig, Providers } from './providers';

import express, { Request, Response, RequestHandler } from 'express';
import { EntityManager } from 'typeorm';

// TODO: isolate these as separate concerns
import { CredentialsController } from './controllers/CredentialsController';

import { CredentialsService } from './services/CredentialsService';
import { ChallengeService } from './services/ChallengeService';
import { RedirectsService } from './services/RedirectsService';
import { WebhooksService } from './services/WebhooksService';
import { EphemeralPayloadStore, InMemoryStoreService } from './services/InMemoryStoreService';
import { UsersService } from './services/UsersService';
import { NumbersService } from './services/NumbersService';
import { SharedProviderService } from './services/SharedProviderService';
import { SharedNumberService } from './services/SharedNumberService';
import { DeviceService } from './services/DeviceService';

import { SharedServiceController } from './controllers/SharedServiceController';
import { UsersController } from './controllers/UsersController';
import { ChallengeController } from './controllers/ChallengeController';
import { RedirectsController } from './controllers/RedirectsController';
import { WebhooksController } from './controllers/WebhooksController';
import { NumbersController } from './controllers/NumbersController';
import { DeviceController } from './controllers/DeviceController';
import { NotificationService } from './services/NotificationService';


const API_BASE = '/api/v1';
const CREDENTIALS_ENDPOINT = 'auth';
const USERS_ENDPOINT = 'users';
const CHALLENGES_ENDPOINT = 'challenges';
const REDIRECTS_ENDPOINT = 'redirects';
const WEBHOOKS_ENDPOINT = 'webhooks';
const NUMBERS_ENDPOINT = 'numbers';
const PROVIDERS_ENDPOINT = 'providers';
const DEVICE_ENDPOINT = 'devices';

// Express 4 needs rejected handler promises forwarded to its error middleware.
function route(handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler {
    return (req, res, next) => {
        handler(req, res).catch(next);
    };
}

export function createApp(db: EntityManager, config: AppConfig, providers: Providers, now = Date.now,
    payloads: EphemeralPayloadStore = new InMemoryStoreService(now)) {
    const usersService = new UsersService(db);
    const credentialsService = new CredentialsService(db);
    const challengeService = new ChallengeService(db, now);
    const redirectsService = new RedirectsService(db, payloads);
    const webhooksService = new WebhooksService(providers);
    const inbox = new InboxService(db, payloads, now, config.payloadTtlMs);
    const numbersService = new NumbersService(db, providers);
    const sharedProviderService = new SharedProviderService(db);
    const sharedNumbersService = new SharedNumberService(db);
    const deviceService = new DeviceService(db);
    const notificationService = new NotificationService(deviceService, providers);
    const jwt = sessions(config.jwtSecret, now);
    const app = express();
    app.use(express.json());
    app.use(API_BASE + '/webhooks', express.urlencoded({ extended: false }));
    
    const corsOptions = {
        exposedHeaders: ['X-Access-Token'],
        allowedHeaders: [
            'Origin', 
            'X-Requested-With', 
            'Content-Type', 'Accept',
            'Authorization',
            'X-Access-Token',
        ],
    };
    app.use(cors(corsOptions));
    app.get(API_BASE + '/health', (_req, res) => res.json({ status: 'ok' }));

    /**
     * Init controllers
     */

    /**
     * Shared Provider Controller
     */
    const sharedProviderController = new SharedServiceController(sharedProviderService);

    /**
     * Numbers Controller
     */
    const numbersController = new NumbersController(numbersService, redirectsService, sharedNumbersService);

    /**
     * Users controller
     */
    const usersController = new UsersController(usersService);
    
    /**
     * Redirects controller, manage user redirects
     */
    const redirectsController = new RedirectsController(redirectsService);

    /**
     * Credentials, eg, account management
     */
    const fido = new Fido2(config.rpId, challengeService);
    const credentialsController = new CredentialsController(credentialsService, fido, deviceService, providers);
    
    /**
     * Challenges, creating new challenges and verification
     */
    const challengeController = new ChallengeController(
        challengeService,
        credentialsService,
        notificationService,
        providers,
        config,
        fido,
        jwt.issue,
    );

    /**
     * Webhooks, handling incoming messages and sending to their destination
     */
    const webhooksController = new WebhooksController(
        webhooksService,
        redirectsService,
        inbox,
        notificationService,
        config,
    );

    const deviceController = new DeviceController(deviceService);

    app.post(API_BASE + '/auth/signup', route(usersController.signUp));
    app.post(`${API_BASE}/${CREDENTIALS_ENDPOINT}/signin`, route(credentialsController.login));
    app.post(`${API_BASE}/${CHALLENGES_ENDPOINT}/new`, route(challengeController.create));
    app.post(`${API_BASE}/${CHALLENGES_ENDPOINT}/validate`, route(challengeController.validate));
    app.get(`${API_BASE}/${CHALLENGES_ENDPOINT}/fido2-challenge/:challengeId`, route(challengeController.getFido2ChallengeOptions));
    app.post(`${API_BASE}/${CHALLENGES_ENDPOINT}/fido2-challenge`, route(challengeController.validateFido2ChallengeResponse));
    app.post(`${API_BASE}/${WEBHOOKS_ENDPOINT}/incoming-sms`, route(webhooksController.incomingSms));
    app.post(`${API_BASE}/${WEBHOOKS_ENDPOINT}/incoming-shared-sms`, route(webhooksController.incomingSharedSms));
    app.post(`${API_BASE}/${WEBHOOKS_ENDPOINT}/incoming-email`, route(webhooksController.incomingEmail));

    app.get(`${API_BASE}/${PROVIDERS_ENDPOINT}`, route(sharedProviderController.getAll));
    app.get(`${API_BASE}/${PROVIDERS_ENDPOINT}/:id`, route(sharedProviderController.getById));
    app.get(`${API_BASE}/${PROVIDERS_ENDPOINT}/name/:name`, route(sharedProviderController.findByName));
    app.get(`${API_BASE}/${PROVIDERS_ENDPOINT}/number/:number`, route(sharedProviderController.findByNumber));

    app.use(API_BASE, jwt.authenticate);
    app.use(API_BASE, (req, res, next) => {
        const { user, userId, sub } = req.body ?? {};
        const owner = typeof user === 'object' ? user?.id : user;
        if ([owner, userId, sub].some(id => id !== undefined && id !== res.locals.jwt.sub)) {
            return void res.sendStatus(403);
        }
        next();
    });
    const ownUser: RequestHandler = (req, res, next) => {
        if ((req.params.userId ?? req.params.id) !== res.locals.jwt.sub) return void res.sendStatus(403);
        next();
    };

    app.get(`${API_BASE}/${USERS_ENDPOINT}`, route(usersController.list));
    app.put(`${API_BASE}/${USERS_ENDPOINT}/:id`, ownUser, route(usersController.updateById));
    app.get(`${API_BASE}/${USERS_ENDPOINT}/:id`, ownUser, route(usersController.getById));
    app.get(`${API_BASE}/${USERS_ENDPOINT}/:id/redirects`, ownUser, route(redirectsController.listByUserId));
    app.post(`${API_BASE}/${USERS_ENDPOINT}/:id/redirects`, ownUser, route(redirectsController.create));
    app.delete(`${API_BASE}/${USERS_ENDPOINT}/:userId/redirects/:id`, ownUser, route(redirectsController.delete));
    app.put(`${API_BASE}/${CREDENTIALS_ENDPOINT}/update/:id`, route(credentialsController.updateById));
    app.get(`${API_BASE}/${CHALLENGES_ENDPOINT}/fido2-options/:userId`, ownUser, route(challengeController.getFido2EnrollmentOptions));
    app.post(`${API_BASE}/${REDIRECTS_ENDPOINT}`, route(redirectsController.create));
    app.get(`${API_BASE}/${REDIRECTS_ENDPOINT}/:id`, ownUser, route(redirectsController.listByUserId));
    app.delete(`${API_BASE}/${REDIRECTS_ENDPOINT}/:id`, route(redirectsController.delete));
    app.put(`${API_BASE}/${REDIRECTS_ENDPOINT}/:id`, route(redirectsController.updateById));
    app.get(`${API_BASE}/${WEBHOOKS_ENDPOINT}/`, route(webhooksController.list));
    app.get(`${API_BASE}/${WEBHOOKS_ENDPOINT}/:id`, route(webhooksController.getById));
    app.delete(`${API_BASE}/${WEBHOOKS_ENDPOINT}/:id`, route(webhooksController.deleteById));
    app.get(`${API_BASE}/${NUMBERS_ENDPOINT}/:region`, route(numbersController.listNumbers));
    app.get(`${API_BASE}/${NUMBERS_ENDPOINT}/shortcode/:shortCode`, route(numbersController.findSharedProviderNumber));
    app.post(`${API_BASE}/${NUMBERS_ENDPOINT}/purchase/:phoneNumber`, route(numbersController.purchase));
    app.delete(`${API_BASE}/${NUMBERS_ENDPOINT}/:phoneNumber`, route(numbersController.release));
    app.get(`${API_BASE}/${DEVICE_ENDPOINT}/:id`, route(deviceController.getById));
    app.put(`${API_BASE}/${DEVICE_ENDPOINT}/:id`, route(deviceController.updateById));
    app.post(`${API_BASE}/${DEVICE_ENDPOINT}`, route(deviceController.create));
    app.delete(`${API_BASE}/${DEVICE_ENDPOINT}/:id`, route(deviceController.delete));

    const handleError: express.ErrorRequestHandler = (error, _req, res, next) => {
        if (!res.headersSent && error.type === 'entity.parse.failed') {
            return res.status(400).json({ error: 'Malformed request' });
        }
        if (res.headersSent || error.status < 500) return next(error);
        res.status(500).json({ error: 'Internal server error' });
    };
    app.use(handleError);
    return app;
}
