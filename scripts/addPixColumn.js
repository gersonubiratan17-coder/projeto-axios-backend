// scripts/addPixColumn.js
import "dotenv/config";
import db from "../src/database/database.js";

async function update() {
  const client = await db.pool.connect();
  try {
    await client.query("ALTER TABLE merchants ADD COLUMN IF NOT EXISTS pix_key VARCHAR(100);");
    console.log("✅ Coluna Pix Key adicionada!");
  } catch (err) {
    console.error(err);
  } finally {
    client.release();
    process.exit();
  }
}
update();