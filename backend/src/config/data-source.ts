import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';

/**
 * TypeORM CLI (migration generate/run) uchun standalone DataSource.
 * Ilova runtime'idan alohida ishlatiladi.
 */
loadEnv();

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  entities: ['src/**/*.entity.ts'],
  migrations: ['src/database/migrations/*.ts'],
  synchronize: false,
});
