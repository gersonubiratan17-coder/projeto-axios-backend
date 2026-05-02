// scripts/fixDbSize.js
import "dotenv/config";
import db from "../src/database/database.js";

async function fix() {
  const client = await db.pool.connect();
  try {
    console.log("🔧 Aumentando o tamanho da coluna de segredos...");

    await client.query("BEGIN");

    // Altera o tipo da coluna para TEXT (Cabe tudo)
    await client.query(`
      ALTER TABLE merchants 
      ALTER COLUMN webhook_secret_enc TYPE TEXT;
    `);

    await client.query("COMMIT");
    console.log("✅ Banco ajustado! Agora cabe o segredo criptografado.");

  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌ Erro:", err);
  } finally {
    client.release();
    process.exit();
  }
}

fix();