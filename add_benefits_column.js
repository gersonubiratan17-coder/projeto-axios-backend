import "dotenv/config";
import pg from "pg";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });

async function addBenefitsColumn() {
  try {
    console.log("🛠️  Adicionando coluna de benefícios...");

    // Cria coluna JSONB para guardar a lista de textos
    await db.query(`
      ALTER TABLE payment_links 
      ADD COLUMN IF NOT EXISTS benefits JSONB DEFAULT '[]'::jsonb;
    `);

    console.log("✅ Sucesso! Coluna 'benefits' criada.");
  } catch (error) {
    console.error("❌ Erro:", error.message);
  } finally {
    await db.end();
  }
}

addBenefitsColumn();