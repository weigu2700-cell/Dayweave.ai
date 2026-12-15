import { createApp } from './bootstrap.js';
import { ConfigService } from '@nestjs/config';
import type { Environment } from './config/environment.js';

const app = await createApp();
const config = app.get(ConfigService<Environment, true>);
await app.listen(
  config.get('PORT', { infer: true }),
  config.get('HOST', { infer: true }),
);
