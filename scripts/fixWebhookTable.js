// scripts/fixWebhookTable.js
import "dotenv/config";
import db from "../src/database/database.js";

async function fix() {
  const client = await db.pool.connect();
  try {
    console.log("🔧 Corrigindo tabela webhook_attempts...");
    
    // Adiciona a coluna que está faltando
    await client.query(`
      ALTER TABLE webhook_attempts 
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
    `);

    console.log("✅ Coluna 'updated_at' adicionada com sucesso!");

  } catch (err) {
    console.error("❌ Erro ao corrigir tabela:", err);
  } finally {
    client.release();
    process.exit();
  }
}

fix();