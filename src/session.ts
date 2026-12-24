import { RequestHandler, Response } from 'express';
import { sign, verify } from 'jsonwebtoken';

export function sessions(secret: string, now: () => number) {
    const header = 'X-Access-Token';
    const issuer = 'manyfactor-api';
    const seconds = () => Math.floor(now() / 1000);
    const issue = (res: Response, sub: string, principal: string) => {
        res.header(header, sign({ principal, sub, iat: seconds() }, secret, { issuer, expiresIn: '30m' }));
        return res.json({ status: 'success', sub, principal });
    };
    const authenticate: RequestHandler = (req, res, next) => {
        const token = req.get(header);
        if (!token) {
            res.status(401).json({ message: 'not authenticated' });
            return;
        }
        try {
            const claims = verify(token, secret, { issuer, algorithms: ['HS256'], clockTimestamp: seconds() });
            if (typeof claims === 'string' || typeof claims.sub !== 'string' || !claims.sub || !claims.exp) {
                return void res.sendStatus(401);
            }
            res.locals.jwt = claims;
        } catch {
            res.status(401).json({ message: 'not authorised' });
            return;
        }
        next();
    };
    return { issue, authenticate };
}
