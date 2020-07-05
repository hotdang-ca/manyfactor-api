import 'reflect-metadata';
const cors = require('cors');

import * as bodyParser from 'body-parser';
import * as express from 'express';
import { createConnection } from 'typeorm';

// TODO: isolate these as separate concerns
import { CredentialsController } from './controllers/CredentialsController';
import { CredentialsService } from './services/CredentialsService';
import { ChallengeService } from './services/ChallengeService';

import { UsersController } from './controllers/UsersController';
import { UsersService } from './services/UsersService';
import { ChallengeController } from './controllers/ChallengeController';

const PORT = 3001;

const API_BASE = '/api/v1';
const CREDENTIALS_ENPOINT = 'auth';
const USERS_ENDPOINT = 'users';
const CHALLENGES_ENDPOINT = 'challenges';

const usersService = new UsersService();
const credentialsService = new CredentialsService();
const challengeService = new ChallengeService();

createConnection().then((connection) => {
    const app = express();
    app.use(bodyParser.json());

    /**
     * Users
     */
    const usersController = new UsersController(usersService);
    app.get(`${API_BASE}/${USERS_ENDPOINT}`, usersController.list);
    app.post(`${API_BASE}/${USERS_ENDPOINT}`, usersController.create);
    app.put(`${API_BASE}/${USERS_ENDPOINT}/:id`, usersController.updateById);
    app.get(`${API_BASE}/${USERS_ENDPOINT}/:id`, usersController.getById);

    /**
     * Credentials, eg, account management
     */
    const credentialsController = new CredentialsController(credentialsService, usersService);
    app.post(`${API_BASE}/${CREDENTIALS_ENPOINT}/new`, credentialsController.create);
    app.post(`${API_BASE}/${CREDENTIALS_ENPOINT}/signin`, credentialsController.login);

    /**
     * Challenges
     */
    const challengeController = new ChallengeController(challengeService);
    app.post(`${API_BASE}/${CHALLENGES_ENDPOINT}/new`, challengeController.create);
    app.post(`${API_BASE}/${CHALLENGES_ENDPOINT}/validate`, challengeController.validate);
    
    app.listen(PORT, () => {
        console.log(`Manyfactor API Listening on port ${PORT}`);
    });
});
