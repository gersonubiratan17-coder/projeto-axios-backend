import "dotenv/config";
import pg from "pg";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });

async function addImageColumn() {
  try {
    console.log("🛠️  Adicionando coluna de imagem...");

    // Adiciona a coluna se ela não existir
    await db.query(`
      ALTER TABLE payment_links 
      ADD COLUMN IF NOT EXISTS cover_image TEXT;
    `);

    console.log("✅ Sucesso! Coluna 'cover_image' criada.");
  } catch (error) {
    console.error("❌ Erro:", error.message);
  } finally {
    await db.end();
  }
}

addImageColumn();