import 'reflect-metadata';
import { DataSource } from 'typeorm';

export function database(url: string, schema = 'public') {
    return new DataSource({
        type: 'postgres',
        url,
        schema,
        // Historical migrations use unqualified table names.
        extra: { options: '-c search_path=' + schema },
        uuidExtension: 'pgcrypto',
        installExtensions: false,
        entities: [__dirname + '/entity/*.js'],
        migrations: [__dirname + '/migration/*.js'],
    });
}
