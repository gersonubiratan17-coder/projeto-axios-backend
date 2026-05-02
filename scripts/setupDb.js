// scripts/setupDb.js
import "dotenv/config";
import pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }, // Necessário para Supabase/Neon em prod
});

async function runMigration() {
  const client = await pool.connect();
  try {
    console.log("🐘 Iniciando migração do Banco de Dados Nexus...");

    await client.query("BEGIN");

    // 1. Adicionar colunas de controle de SWEEP na tabela payments
    console.log("🛠️ Atualizando tabela 'payments'...");
    await client.query(`
      ALTER TABLE payments
      ADD COLUMN IF NOT EXISTS sweep_status VARCHAR(20) DEFAULT 'pending',
      ADD COLUMN IF NOT EXISTS sweep_tx_hash VARCHAR(100),
      ADD COLUMN IF NOT EXISTS sweep_error TEXT,
      ADD COLUMN IF NOT EXISTS sweep_attempts INT DEFAULT 0;
    `);

    // 2. Criar Sequence para o Index (Fim da Race Condition)
    console.log("🔢 Criando Sequence para derivação HD...");
    await client.query(`
      CREATE SEQUENCE IF NOT EXISTS derivation_index_seq START 1;
    `);

    // 3. (Opcional) Índices para performance do Sweeper
    console.log("🚀 Criando índices de performance...");
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_payments_sweep_status 
      ON payments(status, sweep_status) 
      WHERE status = 'paid';
    `);

    await client.query("COMMIT");
    console.log("✅ Migração concluída com sucesso!");

  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌ Erro na migração:", err);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();