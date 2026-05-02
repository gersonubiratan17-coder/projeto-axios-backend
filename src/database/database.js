// src/database/database.js
import pkg from "pg";
const { Pool } = pkg;

const { DATABASE_URL, DB_SSL } = process.env;

if (!DATABASE_URL) throw new Error("DATABASE_URL não definido no .env");

const sslConfig = DB_SSL === "false" ? false : { rejectUnauthorized: false };

export const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: sslConfig,
  max: 20, 
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

// ===============================
// MIGRAÇÕES AUTOMÁTICAS (SELF-HEALING)
// ===============================
async function runMigrations() {
  const client = await pool.connect();
  try {
    console.log("🗄️ Verificando integridade do Banco de Dados...");

    await client.query("BEGIN");

    // 1. SEQUENCE
    await client.query(`CREATE SEQUENCE IF NOT EXISTS derivation_index_seq START 1`);

    // 2. TABELA MERCHANTS (SaaS)
    await client.query(`
      CREATE TABLE IF NOT EXISTS merchants (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255),
        settlement_address VARCHAR(80) NOT NULL,
        
        -- Configurações
        webhook_url VARCHAR(500),
        webhook_secret_enc TEXT, -- Criptografado
        fee_percentage NUMERIC(5,2) DEFAULT 0.85,
        
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // 3. TABELA PAYMENTS
    await client.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id SERIAL PRIMARY KEY,
        merchant_id VARCHAR(255) NOT NULL,
        amount_brl NUMERIC(18,2) NOT NULL,
        amount_usd NUMERIC(24,8),
        amount_usdc NUMERIC(24,8),
        amount_atomic TEXT,
        rate_usdbrl NUMERIC(18,8),
        status VARCHAR(50) NOT NULL DEFAULT 'pending',
        address_derivation_index INTEGER,
        receiving_address VARCHAR(80),
        transaction_hash VARCHAR(120),
        confirmations INTEGER,
        settlement_date TIMESTAMPTZ,
        
        -- Sweeper Control
        sweep_status VARCHAR(20) DEFAULT 'pending',
        sweep_tx_hash VARCHAR(100),
        sweep_error TEXT,
        sweep_attempts INT DEFAULT 0,
        
        -- Financials
        network_fee_eth NUMERIC(30,0),
        net_amount_usdc NUMERIC(24,8),

        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '15 min'
      );
    `);

    // Índices
    await client.query(`CREATE INDEX IF NOT EXISTS idx_pay_merchant ON payments (merchant_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_pay_status ON payments (status)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_pay_address ON payments (receiving_address)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_payments_sweep_status ON payments(status, sweep_status) WHERE status = 'paid'`);

    // Unique Index Seguro
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relname = 'idx_payments_derivation_unique') THEN
          CREATE UNIQUE INDEX idx_payments_derivation_unique ON payments(address_derivation_index);
        END IF;
      END $$;
    `);

    // 4. API KEYS (Blindadas)
    await client.query(`
      CREATE TABLE IF NOT EXISTS api_keys (
        id BIGSERIAL PRIMARY KEY,
        merchant_id VARCHAR(255) NOT NULL,
        key_type VARCHAR(20) NOT NULL DEFAULT 'live',
        
        api_key_hash TEXT NOT NULL, -- HASHED (Seguro)
        
        owner_merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_keys_merchant ON api_keys (merchant_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_keys_hash ON api_keys (api_key_hash)`);

    // 5. AUDIT LOGS
    await client.query(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id BIGSERIAL PRIMARY KEY,
        event_type VARCHAR(100) NOT NULL,
        message TEXT,
        details JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // 6. WALLET DERIVATIONS
    await client.query(`
      CREATE TABLE IF NOT EXISTS wallet_derivations (
        id BIGSERIAL PRIMARY KEY,
        payment_id INTEGER REFERENCES payments(id) ON DELETE CASCADE,
        derivation_index INTEGER NOT NULL UNIQUE,
        address VARCHAR(80) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // 7. WEBHOOK ATTEMPTS
    await client.query(`
      CREATE TABLE IF NOT EXISTS webhook_attempts (
        id BIGSERIAL PRIMARY KEY,
        payment_id INTEGER REFERENCES payments(id) ON DELETE CASCADE,
        url VARCHAR(500) NOT NULL,
        status VARCHAR(20) NOT NULL,
        http_code INTEGER,
        response_body TEXT,
        attempt_count INTEGER DEFAULT 0,
        next_attempt_at TIMESTAMPTZ DEFAULT NOW(),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_webhook_status ON webhook_attempts (status)`);

    await client.query("COMMIT");
    console.log("✅ Banco de Dados: Sincronizado e Seguro.");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌ Erro CRÍTICO na migração:", err);
    throw err; 
  } finally {
    client.release();
  }
}

const migrationsPromise = runMigrations();

const db = {
  ready: migrationsPromise,
  pool,
  async query(text, params = []) {
    await migrationsPromise;
    return pool.query(text, params);
  },
};

export default db;