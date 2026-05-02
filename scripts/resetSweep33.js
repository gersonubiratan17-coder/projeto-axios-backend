// scripts/resetSweep33.js
import "dotenv/config";
import db from "../src/database/database.js";

async function reset() {
  const client = await db.pool.connect();
  try {
    console.log("🔄 Resetando Pagamento 33 para nova tentativa...");
    
    // Limpa o status de erro e zera as tentativas
    await client.query(`
        UPDATE payments 
        SET sweep_status = NULL, 
            sweep_error = NULL,
            sweep_attempts = 0 
        WHERE id = 33
    `);

    console.log("✅ Pagamento 33 resetado! O Sweeper vai pegar ele em breve.");

  } catch (err) {
    console.error(err);
  } finally {
    client.release();
    process.exit();
  }
}

reset();