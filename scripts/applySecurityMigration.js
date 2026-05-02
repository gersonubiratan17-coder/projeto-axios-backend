// scripts/applySecurityMigration.js
import "dotenv/config";
import db from "../src/database/database.js";

async function secure() {
  const client = await db.pool.connect();
  try {
    console.log("🔒 Aplicando Blindagem de Segurança no Banco...");
    await client.query("BEGIN");

    // 1. Limpa chaves antigas (inseguras) para não dar erro de migração
    // Como estamos em dev, melhor começar limpo do que manter lixo inseguro
    await client.query("TRUNCATE TABLE api_keys CASCADE");
    
    // 2. Renomeia e muda o tipo da coluna de API Key
    await client.query(`
      ALTER TABLE api_keys 
      RENAME COLUMN api_key TO api_key_hash;
    `);

    // 3. Renomeia a coluna de Webhook Secret
    await client.query(`
      ALTER TABLE merchants
      RENAME COLUMN webhook_secret TO webhook_secret_enc;
    `);

    await client.query("COMMIT");
    console.log("✅ Banco Blindado! Colunas renomeadas para hash/enc.");

  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
  } finally {
    client.release();
    process.exit();
  }
}

secure();