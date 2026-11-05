// DataSource для TypeORM CLI (генерация и ручной прогон миграций). В приложении миграции
// прогоняются сами на старте (migrationsRun в app.module), synchronize выключен всегда.
//   npm run build && npm run migration:generate -- src/migrations/Имя && npm run build
import 'reflect-metadata';
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { join } from 'node:path';
import { ALL_ENTITIES } from './entities.js';

export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: ALL_ENTITIES,
  migrations: [join(import.meta.dirname, 'migrations', '*.js')],
  synchronize: false,
  extra: { options: '-c timezone=UTC' },
});
