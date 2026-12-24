import 'reflect-metadata';
const cors = require('cors');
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
import { InMemoryStoreService } from './services/InMemoryStoreService';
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
const CREDENTIALS_ENPOINT = 'auth';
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

export function createApp(db: EntityManager, config: AppConfig, providers: Providers, now = Date.now) {
    const usersService = new UsersService(db);
    const credentialsService = new CredentialsService(db);
    const challengeService = new ChallengeService(db);
    const redirectsService = new RedirectsService(db);
    const webhooksService = new WebhooksService(providers);
    const inMemoryStoreService = new InMemoryStoreService();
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
    const credentialsController = new CredentialsController(credentialsService, providers);
    
    /**
     * Challenges, creating new challenges and verification
     */
    const challengeController = new ChallengeController(
        challengeService,
        credentialsService,
        notificationService,
        providers,
        config,
    );

    /**
     * Webhooks, handling incoming messages and sending to their destination
     */
    const webhooksController = new WebhooksController(
        webhooksService,
        redirectsService,
        inMemoryStoreService,
        notificationService,
        config,
    );

    const deviceController = new DeviceController(deviceService);

    /**
     * Authenticated
     */
    app.get(`${API_BASE}/${USERS_ENDPOINT}`, jwt.authenticate, route(usersController.list));
    app.put(`${API_BASE}/${USERS_ENDPOINT}/:id`, jwt.authenticate, route(usersController.updateById));
    app.get(`${API_BASE}/${USERS_ENDPOINT}/:id`, /* jwt.authenticate, */ route(usersController.getById)); // TODO: protect with jwt
    app.get(`${API_BASE}/${USERS_ENDPOINT}/:id/redirects`, route(redirectsController.listByUserId));
    app.post(`${API_BASE}/${USERS_ENDPOINT}/:id/redirects`, route(redirectsController.create));
    // a little bit of a filter, though we don't use :userId
    // TODO: actually use :userId
    app.delete(`${API_BASE}/${USERS_ENDPOINT}/:userId/redirects/:id`, route(redirectsController.delete));

    /**
     * Unauthenticated
     */
    app.post(`${API_BASE}/${USERS_ENDPOINT}`, route(usersController.create));

    /**
     * Unauthenticated
     */
    app.post(`${API_BASE}/${CREDENTIALS_ENPOINT}/new`, route(credentialsController.create));
    app.post(`${API_BASE}/${CREDENTIALS_ENPOINT}/signin`, route(credentialsController.login));

    /**
     * Authenticated
     * jwt.authenticate,
     */
    app.put(`${API_BASE}/${CREDENTIALS_ENPOINT}/update/:id`, route(credentialsController.updateById));
    //TODO: ^^ put this in proper RESTful place

    /**
     * Unauthenticated
     */
    app.post(`${API_BASE}/${CHALLENGES_ENDPOINT}/new`, route(challengeController.create));
    app.post(`${API_BASE}/${CHALLENGES_ENDPOINT}/validate`, jwt.issue, route(challengeController.validate));
    app.get(`${API_BASE}/${CHALLENGES_ENDPOINT}/fido2-options/:userId`, route(challengeController.getFido2EnrollmentOptions));
    app.get(`${API_BASE}/${CHALLENGES_ENDPOINT}/fido2-challenge/:challengeId`, route(challengeController.getFido2ChallengeOptions));
    app.post(`${API_BASE}/${CHALLENGES_ENDPOINT}/fido2-challenge`, jwt.issue, route(challengeController.validateFido2ChallengeResponse));

    /**
     * Redirects, all AUTHENTICATED
     * TODO: actually require authentication
     */
    app.post(`${API_BASE}/${REDIRECTS_ENDPOINT}`, route(redirectsController.create));

    // TODO: make this just use the sub in the jwt token
    app.get(`${API_BASE}/${REDIRECTS_ENDPOINT}/:id`, route(redirectsController.listByUserId));
    app.delete(`${API_BASE}/${REDIRECTS_ENDPOINT}/:id`, route(redirectsController.delete));
    app.put(`${API_BASE}/${REDIRECTS_ENDPOINT}/:id`, route(redirectsController.updateById));

    // TODO: put in own redirector controller
    app.post(`${API_BASE}/${WEBHOOKS_ENDPOINT}/incoming-sms`, route(webhooksController.incomingSms));
    app.post(`${API_BASE}/${WEBHOOKS_ENDPOINT}/incoming-shared-sms`, route(webhooksController.incomingSharedSms));
    app.post(`${API_BASE}/${WEBHOOKS_ENDPOINT}/incoming-email`, route(webhooksController.incomingEmail));

    // TODO: maybe a separate endpoint
    app.get(`${API_BASE}/${WEBHOOKS_ENDPOINT}/`, jwt.authenticate, route(webhooksController.list));
    app.get(`${API_BASE}/${WEBHOOKS_ENDPOINT}/:id`, jwt.authenticate, route(webhooksController.getById));
    app.delete(`${API_BASE}/${WEBHOOKS_ENDPOINT}/:id`, jwt.authenticate, route(webhooksController.deleteById));


    app.get(`${API_BASE}/${NUMBERS_ENDPOINT}/:region`, route(numbersController.listNumbers));
    app.get(`${API_BASE}/${NUMBERS_ENDPOINT}/shortcode/:shortCode`, route(numbersController.findSharedProviderNumber));

    app.post(`${API_BASE}/${NUMBERS_ENDPOINT}/purchase/:phoneNumber`, jwt.authenticate, route(numbersController.purchase));
    app.delete(`${API_BASE}/${NUMBERS_ENDPOINT}/:phoneNumber`, jwt.authenticate, route(numbersController.release));

    app.get(`${API_BASE}/${PROVIDERS_ENDPOINT}`, route(sharedProviderController.getAll));
    app.get(`${API_BASE}/${PROVIDERS_ENDPOINT}/:id`, route(sharedProviderController.getById));
    app.get(`${API_BASE}/${PROVIDERS_ENDPOINT}/name/:name`, route(sharedProviderController.findByName));
    app.get(`${API_BASE}/${PROVIDERS_ENDPOINT}/number/:number`, route(sharedProviderController.findByNumber));

    app.get(`${API_BASE}/${DEVICE_ENDPOINT}/:id`, route(deviceController.getById)); // TODO: protect with JWT
    app.put(`${API_BASE}/${DEVICE_ENDPOINT}/:id`, route(deviceController.updateById));
    app.post(`${API_BASE}/${DEVICE_ENDPOINT}`, route(deviceController.create));
    app.delete(`${API_BASE}/${DEVICE_ENDPOINT}/:id`, route(deviceController.delete));

    const handleError: express.ErrorRequestHandler = (error, _req, res, next) => {
        if (res.headersSent || error.status < 500) return next(error);
        res.status(500).json({ error: 'Internal server error' });
    };
    app.use(handleError);
    return app;
}
