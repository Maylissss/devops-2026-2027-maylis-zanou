const os = require('node:os');
const express = require('express');
const { createLogger, requestLogger } = require('./logger');
const { createMemoryStorage } = require('./storage/memory');
const { createMysqlStorage } = require('./storage/mysql');

const SERVICE_NAME = 'products';
const DEFAULT_PORT = 3001;
const DATABASE_VARIABLES = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];

function readConfig(env) {
  return {
    service: SERVICE_NAME,
    port: Number(env.PORT) || DEFAULT_PORT,
    environment: env.APP_ENV || 'local',
    version: env.APP_VERSION || '1.0.0',
    storage: env.STORAGE || 'memory',
  };
}

function readDatabaseConfig(env) {
  const missing = DATABASE_VARIABLES.filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new Error(`STORAGE=mysql exige les variables ${missing.join(', ')}`);
  }
  return {
    host: env.DB_HOST,
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
  };
}

function createStorage(config, env, log) {
  if (config.storage === 'memory') return createMemoryStorage();
  if (config.storage === 'mysql') return createMysqlStorage(readDatabaseConfig(env), log);
  throw new Error(`STORAGE invalide : ${config.storage} (valeurs acceptées : memory, mysql)`);
}

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function isPositiveNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function createApp() {
  const config = readConfig(process.env);
  const log = createLogger(SERVICE_NAME, process.env);
  const products = createStorage(config, process.env, log);
  const app = express();
  let healthy = null;

  app.locals.config = config;
  app.locals.log = log;
  app.use(requestLogger(log));
  app.use(express.json());

  app.get('/', (req, res) => {
    res.json({
      service: config.service,
      version: config.version,
      environment: config.environment,
      hostname: os.hostname(),
      node: process.version,
      storage: config.storage,
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.get('/health', async (req, res) => {
    try {
      await products.ping();
      if (healthy !== true) log.info('health check ok', { storage: config.storage, id: req.id });
      healthy = true;
      res.json({ status: 'ok' });
    } catch (err) {
      if (healthy !== false) log.error('database unreachable, health degraded', { host: process.env.DB_HOST, error: err, id: req.id });
      healthy = false;
      res.status(503).json({ status: 'degraded' });
    }
  });

  app.get('/products', async (req, res) => {
    const list = await products.list();
    log.debug('products listed', { count: list.length, id: req.id });
    res.json(list);
  });

  app.get('/products/:id', async (req, res) => {
    const id = parseId(req.params.id);
    const product = id && (await products.findById(id));
    if (!product) {
      log.warn('product not found', { product: req.params.id, id: req.id });
      return res.status(404).json({ error: 'produit introuvable' });
    }
    res.json(product);
  });

  app.post('/products', async (req, res) => {
    const { name, price } = req.body ?? {};
    if (typeof name !== 'string' || name.trim() === '') {
      log.warn('product rejected', { reason: 'name is required', id: req.id });
      return res.status(400).json({ error: 'le champ name est obligatoire' });
    }
    if (!isPositiveNumber(price)) {
      log.warn('product rejected', { reason: 'price must be a positive number', name, id: req.id });
      return res.status(400).json({ error: 'le champ price doit être un nombre positif' });
    }
    const product = await products.create({ name: name.trim(), price });
    log.info('product created', { product: product.id, name: product.name, price: product.price, id: req.id });
    res.status(201).json(product);
  });

  app.use((req, res) => {
    res.status(404).json({ error: 'route introuvable' });
  });

  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      log.warn('invalid JSON body', { id: req.id });
      return res.status(400).json({ error: 'corps JSON invalide' });
    }
    const isDatabaseError = Boolean(err.sqlState || err.errno) || /^E[A-Z]+$/.test(err.code || '');
    log.error(isDatabaseError ? 'database error' : 'unhandled error', { error: err, code: err.code, id: req.id });
    res.status(500).json({ error: 'erreur interne' });
  });

  return app;
}

module.exports = { createApp };
