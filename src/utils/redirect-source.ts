import { EntityManager, In } from 'typeorm';

export function localNumber(number: string) {
    return number.replace(/^\+?1(?=[0-9]{10}$)/, '');
}

export function numberVariants(source: string) {
    return In([source, '+1' + source]);
}

// A number cannot change hands while a Redirect claims the same incoming address.
export function lockSource(db: EntityManager, source: string) {
    return db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [source]);
}
