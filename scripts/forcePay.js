// scripts/forcePay.js
import "dotenv/config";
import db from "../src/database/database.js";

async function force() {
  const client = await db.pool.connect();
  try {
    const ID_DO_PAGAMENTO = 34; // <--- COLOQUE O ID AQUI

    console.log(`🔧 Forçando pagamento #${ID_DO_PAGAMENTO} para PAID...`);
    
    await client.query(`
      UPDATE payments 
      SET status = 'paid', 
          sweep_status = NULL, -- Reseta para o sweeper pegar
          sweep_attempts = 0 
      WHERE id = $1
    `, [ID_DO_PAGAMENTO]);

    console.log("✅ Feito! Olhe o terminal do servidor agora.");

  } catch (err) {
    console.error(err);
  } finally {
    client.release();
    process.exit();
  }
}

force();