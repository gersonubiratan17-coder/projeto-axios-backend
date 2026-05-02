// scripts/addCheckoutConfig.js
import "dotenv/config";
import db from "../src/database/database.js";

async function update() {
  const client = await db.pool.connect();
  try {
    console.log("⚙️ Adicionando configurações de coleta de dados...");
    await client.query("BEGIN");

    // Coluna JSONB para guardar configurações flexíveis
    await client.query(`
      ALTER TABLE merchants 
      ADD COLUMN IF NOT EXISTS checkout_config JSONB DEFAULT '{}';
    `);

    await client.query("COMMIT");
    console.log("✅ Banco atualizado! Agora suportamos personalização avançada.");

  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌ Erro:", err);
  } finally {
    client.release();
    process.exit();
  }
}

update();