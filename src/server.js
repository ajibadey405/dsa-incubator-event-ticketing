import { config } from './config.js';
import { createApp } from './http/app.js';
import { SQLiteRepository } from './repositories/sqlite.js';

const app = createApp({ repository: new SQLiteRepository() });
app.listen(config.port, () => {
  console.log(`Server listening on http://localhost:${config.port}`);
});
