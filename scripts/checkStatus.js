// scripts/checkStatus.js
import "dotenv/config";
import db from "../src/database/database.js";

async function check() {
  const client = await db.pool.connect();
  try {
    // 1. Busca o Último Pagamento criado (para você saber qual é o ID certo)
    const lastRes = await client.query("SELECT id, merchant_id, amount_brl, status FROM payments ORDER BY id DESC LIMIT 1");
    if (lastRes.rows.length > 0) {
        console.log("📊 O ÚLTIMO pagamento no banco é:", lastRes.rows[0]);
    }

    // 2. Busca o Pagamento 27 especificamente
    const ID_ALVO = 27; 
    console.log(`\n🔎 Investigando Pagamento #${ID_ALVO}...`);
    
    const res = await client.query("SELECT id, status, sweep_status, sweep_attempts FROM payments WHERE id = $1", [ID_ALVO]);

    if (res.rows.length === 0) {
        console.log("❌ Pagamento não encontrado! Você deve ter errado o ID.");
    } else {
        console.log("✅ Pagamento encontrado:", res.rows[0]);
        const p = res.rows[0];
        
        // Diagnóstico
        if (p.status !== 'paid') console.log("   -> MOTIVO: Ele ainda está 'pending'. O forcePay não funcionou.");
        else if (p.sweep_status === 'swept') console.log("   -> MOTIVO: Ele já foi sacado ('swept'). O sistema ignora.");
        else if (p.sweep_status === 'ignored') console.log("   -> MOTIVO: Ele está marcado como 'ignored'.");
        else console.log("   -> ESTRANHO: Ele deveria ser pego pelo Sweeper. Verifique os logs do servidor.");
    }

  } catch (err) {
    console.error(err);
  } finally {
    client.release();
    process.exit();
  }
}

check();