// scripts/addFeeColumn.js
import "dotenv/config";
import db from "../src/database/database.js";

async function update() {
  const client = await db.pool.connect();
  try {
    console.log("💰 Adicionando configuração de Taxas...");
    
    await client.query("BEGIN");

    // Adiciona coluna de taxa com o SEU NOVO PADRÃO (0.85%)
    await client.query(`
      ALTER TABLE merchants 
      ADD COLUMN IF NOT EXISTS fee_percentage NUMERIC(5,2) DEFAULT 0.85;
    `);

    await client.query("COMMIT");
    console.log("✅ Tabela Merchants atualizada! Taxa padrão: 0.85%");

  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌ Erro:", err);
  } finally {
    client.release();
    process.exit();
  }
}

update();