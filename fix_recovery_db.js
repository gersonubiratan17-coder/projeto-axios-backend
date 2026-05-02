// fix_recovery_db.js
import "dotenv/config";
import pg from "pg";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });

async function fixDatabase() {
  try {
    console.log("🔧 Corrigindo tabela de Carrinhos Abandonados...");

    // Adiciona as colunas necessárias para o Robô de Vendas avançado
    await db.query(`
      ALTER TABLE abandoned_carts 
      ADD COLUMN IF NOT EXISTS recovered BOOLEAN DEFAULT false,
      ADD COLUMN IF NOT EXISTS last_step_order INTEGER DEFAULT 0,
      ADD COLUMN IF NOT EXISTS last_contact_at TIMESTAMP;
    `);

    console.log("✅ SUCESSO! Colunas 'recovered', 'last_step_order' e 'last_contact_at' criadas.");
    console.log("🤖 O Robô de Recuperação agora pode trabalhar.");

  } catch (error) {
    console.error("❌ Erro ao corrigir banco:", error.message);
  } finally {
    await db.end();
  }
}

fixDatabase();