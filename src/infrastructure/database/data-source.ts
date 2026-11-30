import 'dotenv/config';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { buildTypeOrmOptionsFromEnv } from './typeorm.config';

export const AppDataSource = new DataSource(buildTypeOrmOptionsFromEnv());
