import express from 'express';
import cors from 'cors';
import pg from 'pg';
import client from 'prom-client';
import { setTimeout as delay } from 'node:timers/promises';

const app = express();
const port = Number(process.env.PORT || 3000);
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 2000,
  query_timeout: 2000
});
pool.on('error', err => console.error('Idle database connection failed:', err.message));
app.use(cors());
app.use(express.json());

client.collectDefaultMetrics();
const httpRequests = new client.Counter({
  name: 'http_requests_total', help: 'Total HTTP requests',
  labelNames: ['method', 'route', 'status_code']
});
app.use((req, res, next) => {
  if (req.path === '/health' || req.path === '/metrics') return next();
  res.on('finish', () => httpRequests.inc({
    method: req.method, route: req.route?.path || 'unmatched', status_code: String(res.statusCode)
  }));
  next();
});

async function initDb() {
  await pool.query(`CREATE TABLE IF NOT EXISTS books (
    id SERIAL PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL,
    price NUMERIC(10,2) NOT NULL DEFAULT 0, created_at TIMESTAMPTZ DEFAULT NOW()
  )`);
  const count = await pool.query('SELECT COUNT(*) FROM books');
  if (Number(count.rows[0].count) === 0) {
    await pool.query(`INSERT INTO books(title,author,price) VALUES
      ('The Kubernetes Book','Nigel Poulton',29.99),
      ('Designing Data-Intensive Applications','Martin Kleppmann',45.00)`);
  }
}

app.get('/health', async (req, res) => {
  if (req.query.probe === 'readiness') {
    try { await pool.query('SELECT 1'); }
    catch { return res.status(503).json({ status: 'database unavailable' }); }
  }
  res.json({ status: 'ok' });
});
app.get('/api/books', async (_req, res, next) => {
  try { res.json((await pool.query('SELECT * FROM books ORDER BY id')).rows); }
  catch (e) { next(e); }
});
app.post('/api/books', async (req, res, next) => {
  try {
    const { title, author, price = 0 } = req.body;
    if (!title || !author) return res.status(400).json({ error: 'title and author are required' });
    const result = await pool.query(
      'INSERT INTO books(title,author,price) VALUES($1,$2,$3) RETURNING *', [title, author, price]);
    res.status(201).json(result.rows[0]);
  } catch (e) { next(e); }
});
app.post('/api/orders', (req, res) => res.status(201).json({
  message: 'Demo order accepted', bookIds: req.body.bookIds || [], orderId: `ORD-${Date.now()}`
}));
app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
});
app.use((err, _req, res, _next) => {
  console.error(err); res.status(500).json({ error: 'Internal server error' });
});

async function start() {
  for (let attempt = 1; attempt <= 15; attempt++) {
    try {
      await initDb();
      app.listen(port, '0.0.0.0', () => console.log(`Bookstore API on ${port}`));
      return;
    } catch (err) {
      if (attempt === 15) throw err;
      console.error(`Waiting for PostgreSQL (attempt ${attempt}): ${err.message}`);
      await delay(2000);
    }
  }
}

start().catch(err => {
  console.error('Database initialization failed:', err.message);
  process.exit(1);
});
