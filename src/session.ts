import { RequestHandler } from 'express';
import { sign, verify } from 'jsonwebtoken';

export function sessions(secret: string, now: () => number) {
    const header = 'X-Access-Token';
    const seconds = () => Math.floor(now() / 1000);
    const issue: RequestHandler = (req, res, next) => {
        const { principal, sub } = req.body;
        res.header(header, sign({ principal, sub, iat: seconds() }, secret, { expiresIn: '30m' }));
        next();
    };
    const authenticate: RequestHandler = (req, res, next) => {
        const token = req.get(header);
        if (!token) {
            res.status(403).json({ message: 'not authenticated' });
            return;
        }
        try {
            res.locals.jwt = verify(token, secret, { algorithms: ['HS256'], clockTimestamp: seconds() });
        } catch {
            res.status(401).json({ message: 'not authorised' });
            return;
        }
        next();
    };
    return { issue, authenticate };
}
