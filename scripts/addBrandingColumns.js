// scripts/addBrandingColumns.js
import "dotenv/config";
import db from "../src/database/database.js";

async function update() {
  const client = await db.pool.connect();
  try {
    console.log("🎨 Adicionando colunas de Branding...");
    
    await client.query("BEGIN");

    await client.query(`
      ALTER TABLE merchants 
      ADD COLUMN IF NOT EXISTS display_name VARCHAR(100), -- Nome que aparece no checkout
      ADD COLUMN IF NOT EXISTS brand_color VARCHAR(20) DEFAULT '#4F46E5', -- Cor principal (Hex)
      ADD COLUMN IF NOT EXISTS logo_url TEXT; -- URL da logo (opcional)
    `);

    // Atualiza os merchants existentes com valores padrão
    await client.query(`
      UPDATE merchants 
      SET display_name = name, brand_color = '#4F46E5' 
      WHERE display_name IS NULL
    `);

    await client.query("COMMIT");
    console.log("✅ Banco atualizado com sucesso!");

  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌ Erro:", err);
  } finally {
    client.release();
    process.exit();
  }
}

update();