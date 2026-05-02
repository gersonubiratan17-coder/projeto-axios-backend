// scripts/addPasswordColumn.js
import "dotenv/config";
import db from "../src/database/database.js";

async function update() {
  const client = await db.pool.connect();
  try {
    console.log("🔒 Adicionando suporte a login (Senha)...");
    
    await client.query("BEGIN");

    // Adiciona coluna de senha se não existir
    await client.query(`
      ALTER TABLE merchants 
      ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);
    `);

    await client.query("COMMIT");
    console.log("✅ Coluna password_hash adicionada com sucesso!");

  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌ Erro:", err);
  } finally {
    client.release();
    process.exit();
  }
}

update();