import "dotenv/config";
import pg from "pg";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });

async function addPaymentSettings() {
  try {
    console.log("🛠️  Adicionando configurações de pagamento...");

    await db.query(`
      ALTER TABLE merchants 
      ADD COLUMN IF NOT EXISTS accepts_pix BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS accepts_crypto BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS accepts_card BOOLEAN DEFAULT false;
    `);

    console.log("✅ Colunas de pagamento criadas com sucesso!");
  } catch (error) {
    console.error("❌ Erro:", error.message);
  } finally {
    await db.end();
  }
}

addPaymentSettings();