// scripts/clearWebhooks.js
import "dotenv/config";
import db from "../src/database/database.js";

async function clear() {
  const client = await db.pool.connect();
  try {
    console.log("🧹 Limpando histórico de tentativas de Webhook...");
    
    // Deleta todas as tentativas (sucesso ou falha) para começar do zero
    await client.query("TRUNCATE TABLE webhook_attempts CASCADE");

    console.log("✅ Histórico limpo! O terminal ficará silencioso agora.");

  } catch (err) {
    console.error("❌ Erro:", err);
  } finally {
    client.release();
    process.exit();
  }
}

clear();