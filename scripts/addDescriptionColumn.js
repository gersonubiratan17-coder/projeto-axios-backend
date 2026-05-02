// scripts/addDescriptionColumn.js
import "dotenv/config";
import db from "../src/database/database.js";

async function update() {
  const client = await db.pool.connect();
  try {
    console.log("📝 Adicionando coluna de Descrição...");
    await client.query("BEGIN");

    await client.query(`
      ALTER TABLE merchants 
      ADD COLUMN IF NOT EXISTS description TEXT;
    `);

    await client.query("COMMIT");
    console.log("✅ Banco atualizado!");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
  } finally {
    client.release();
    process.exit();
  }
}

update();