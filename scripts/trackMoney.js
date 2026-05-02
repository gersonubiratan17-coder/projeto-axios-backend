// scripts/trackMoney.js
import "dotenv/config";
import db from "../src/database/database.js";

async function track() {
  const client = await db.pool.connect();
  try {
    console.log("🕵️‍♂️ Rastreando os últimos pagamentos processados...");

    const res = await client.query(`
      SELECT id, merchant_id, amount_usdc, net_amount_usdc, sweep_status, sweep_tx_hash, sweep_error 
      FROM payments 
      WHERE status = 'paid' 
      ORDER BY id DESC 
      LIMIT 3
    `);

    console.table(res.rows);

  } catch (err) {
    console.error(err);
  } finally {
    client.release();
    process.exit();
  }
}

track();