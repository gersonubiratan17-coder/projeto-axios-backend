import "dotenv/config";
import db from "../src/database/database.js";
async function clean() {
  const client = await db.pool.connect();
  // Marca como 'cancelled' todos os pendentes antigos
  await client.query("UPDATE payments SET status = 'cancelled' WHERE status = 'pending'");
  console.log("✅ Limpeza concluída!");
  process.exit();
}
clean();