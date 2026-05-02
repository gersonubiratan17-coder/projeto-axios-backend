// scripts/addWebhookColumns.js
import "dotenv/config";
import db from "../src/database/database.js";

async function update() {
  const client = await db.pool.connect();
  try {
    console.log("🔧 Adicionando colunas de Webhook...");
    
    await client.query("BEGIN");

    // Adiciona URL e Segredo para assinar o webhook (Segurança)
    await client.query(`
      ALTER TABLE merchants 
      ADD COLUMN IF NOT EXISTS webhook_url VARCHAR(500),
      ADD COLUMN IF NOT EXISTS webhook_secret VARCHAR(100);
    `);

    await client.query("COMMIT");
    console.log("✅ Tabela Merchants atualizada com sucesso!");

  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌ Erro:", err);
  } finally {
    client.release();
    process.exit();
  }
}

update();