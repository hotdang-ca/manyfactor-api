import { database } from './database';
import { migrationUrl } from './config';

export default database(migrationUrl(process.env));
