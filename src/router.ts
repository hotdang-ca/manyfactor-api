import 'reflect-metadata';
const cors = require('cors');
const JWTExpress = require('jwt-express');

import * as bodyParser from 'body-parser';
import * as express from 'express';
import { createConnection } from 'typeorm';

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

const PORT = 3001;

const API_BASE = '/api/v1';
const CREDENTIALS_ENPOINT = 'auth';
const USERS_ENDPOINT = 'users';
const CHALLENGES_ENDPOINT = 'challenges';
const REDIRECTS_ENDPOINT = 'redirects';
const WEBHOOKS_ENDPOINT = 'webhooks';
const NUMBERS_ENDPOINT = 'numbers';
const PROVIDERS_ENDPOINT = 'providers';
const DEVICE_ENDPOINT = 'devices';

const usersService = new UsersService();
const credentialsService = new CredentialsService();
const challengeService = new ChallengeService();
const redirectsService = new RedirectsService();
const webhooksService = new WebhooksService();
const inMemoryStoreService = new InMemoryStoreService();
const numbersService = new NumbersService();
const sharedProviderService = new SharedProviderService();
const sharedNumbersService = new SharedNumberService();
const deviceService = new DeviceService();
const notificationService = new NotificationService(deviceService);

const jwt = new JWTExpress(
    'manyfactor-io',
    'X-Access-Token',
    '30m',
    // .issue()
    (req:any, res:any, setPayload: (payload: any) => void) => {
        setPayload({
            principal: req.body.principal,
            sub: req.body.sub,
        });
        console.log('JWT issued');
    },
    // .verify()
    (req:any, payload: any, next: any) => {
        console.log('JWT verified', payload);
        req.jwt = payload; // add payload to req.jwt
        next();
    }
);

if (!jwt) {

} else {
    console.log('JWT Initialized.');
}


createConnection().then((connection) => {
    const app = express();
    app.use(bodyParser.json());
    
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
    console.log('CORS Set.');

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
    const credentialsController = new CredentialsController(credentialsService);
    
    /**
     * Challenges, creating new challenges and verification
     */
    const challengeController = new ChallengeController(
        challengeService,
        credentialsService,
        notificationService,
    );

    /**
     * Webhooks, handling incoming messages and sending to their destination
     */
    const webhooksController = new WebhooksController(
        webhooksService,
        redirectsService,
        inMemoryStoreService,
        notificationService,
    );

    const deviceController = new DeviceController(deviceService);

    /**
     * Authenticated
     */
    app.get(`${API_BASE}/${USERS_ENDPOINT}`, jwt.verify(), usersController.list);
    app.put(`${API_BASE}/${USERS_ENDPOINT}/:id`, jwt.verify(), usersController.updateById);
    app.get(`${API_BASE}/${USERS_ENDPOINT}/:id`, /* jwt.verify(), */ usersController.getById); // TODO: protect with jwt
    app.get(`${API_BASE}/${USERS_ENDPOINT}/:id/redirects`, redirectsController.listByUserId);
    app.post(`${API_BASE}/${USERS_ENDPOINT}/:id/redirects`, redirectsController.create);
    // a little bit of a filter, though we don't use :userId
    // TODO: actually use :userId
    app.delete(`${API_BASE}/${USERS_ENDPOINT}/:userId/redirects/:id`, redirectsController.delete);

    /**
     * Unauthenticated
     */
    app.post(`${API_BASE}/${USERS_ENDPOINT}`, usersController.create);

    /**
     * Unauthenticated
     */
    app.post(`${API_BASE}/${CREDENTIALS_ENPOINT}/new`, credentialsController.create);
    app.post(`${API_BASE}/${CREDENTIALS_ENPOINT}/signin`, credentialsController.login);

    /**
     * Authenticated
     * jwt.verify(),
     */
    app.put(`${API_BASE}/${CREDENTIALS_ENPOINT}/update/:id`, credentialsController.updateById);
    //TODO: ^^ put this in proper RESTful place

    /**
     * Unauthenticated
     */
    app.post(`${API_BASE}/${CHALLENGES_ENDPOINT}/new`, challengeController.create);
    app.post(`${API_BASE}/${CHALLENGES_ENDPOINT}/validate`, jwt.issue(), challengeController.validate);
    app.get(`${API_BASE}/${CHALLENGES_ENDPOINT}/fido2-options/:userId`, challengeController.getFido2EnrollmentOptions);
    app.get(`${API_BASE}/${CHALLENGES_ENDPOINT}/fido2-challenge/:challengeId`, challengeController.getFido2ChallengeOptions);
    app.post(`${API_BASE}/${CHALLENGES_ENDPOINT}/fido2-challenge`, jwt.issue(), challengeController.validateFido2ChallengeResponse);

    /**
     * Redirects, all AUTHENTICATED
     * TODO: actually require authentication
     */
    app.post(`${API_BASE}/${REDIRECTS_ENDPOINT}`, redirectsController.create);

    // TODO: make this just use the sub in the jwt token
    app.get(`${API_BASE}/${REDIRECTS_ENDPOINT}/:id`, redirectsController.listByUserId);
    app.delete(`${API_BASE}/${REDIRECTS_ENDPOINT}/:id`, redirectsController.delete);
    app.put(`${API_BASE}/${REDIRECTS_ENDPOINT}/:id`, redirectsController.updateById);

    // TODO: put in own redirector controller
    app.post(`${API_BASE}/${WEBHOOKS_ENDPOINT}/incoming-sms`, webhooksController.incomingSms);
    app.post(`${API_BASE}/${WEBHOOKS_ENDPOINT}/incoming-shared-sms`, webhooksController.incomingSharedSms);
    app.post(`${API_BASE}/${WEBHOOKS_ENDPOINT}/incoming-email`, webhooksController.incomingEmail);

    // TODO: maybe a separate endpoint
    app.get(`${API_BASE}/${WEBHOOKS_ENDPOINT}/`, jwt.verify(), webhooksController.list);
    app.get(`${API_BASE}/${WEBHOOKS_ENDPOINT}/:id`, jwt.verify(), webhooksController.getById);
    app.delete(`${API_BASE}/${WEBHOOKS_ENDPOINT}/:id`, jwt.verify(), webhooksController.deleteById);


    app.get(`${API_BASE}/${NUMBERS_ENDPOINT}/:region`, numbersController.listNumbers);
    app.get(`${API_BASE}/${NUMBERS_ENDPOINT}/shortcode/:shortCode`, numbersController.findSharedProviderNumber);

    app.post(`${API_BASE}/${NUMBERS_ENDPOINT}/purchase/:phoneNumber`, jwt.verify(), numbersController.purchase);
    app.delete(`${API_BASE}/${NUMBERS_ENDPOINT}/:phoneNumber`, jwt.verify(), numbersController.release);

    app.get(`${API_BASE}/${PROVIDERS_ENDPOINT}`, sharedProviderController.getAll);
    app.get(`${API_BASE}/${PROVIDERS_ENDPOINT}/:id`, sharedProviderController.getById);
    app.get(`${API_BASE}/${PROVIDERS_ENDPOINT}/name/:name`, sharedProviderController.findByName);
    app.get(`${API_BASE}/${PROVIDERS_ENDPOINT}/number/:number`, sharedProviderController.findByNumber);

    app.get(`${API_BASE}/${DEVICE_ENDPOINT}/:id`, deviceController.getById); // TODO: protect with JWT
    app.put(`${API_BASE}/${DEVICE_ENDPOINT}/:id`, deviceController.updateById);
    app.post(`${API_BASE}/${DEVICE_ENDPOINT}`, deviceController.create);
    app.delete(`${API_BASE}/${DEVICE_ENDPOINT}/:id`, deviceController.delete);

    app.listen(PORT, () => {
        console.log(`Manyfactor API Listening on port ${PORT}`);
    });
});
