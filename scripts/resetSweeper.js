// scripts/resetSweeper.js
import "dotenv/config";
import pkg from "pg";
const { Pool } = pkg;

// Configuração do banco igual ao seu sistema
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === "false" ? false : { rejectUnauthorized: false },
});

async function limparSujeira() {
  const client = await pool.connect();
  try {
    console.log("🧹 Iniciando limpeza dos pagamentos travados...");

    // O COMANDO SQL MÁGICO
    const query = `
      UPDATE payments 
      SET sweep_status = 'ignored', 
          sweep_error = 'Limpeza Manual: Endereço antigo/errado',
          updated_at = NOW()
      WHERE status = 'paid' 
      AND (sweep_status IS NULL OR sweep_status = 'pending' OR sweep_status = 'error');
    `;

    const res = await client.query(query);

    console.log(`✅ Sucesso! ${res.rowCount} pagamentos foram marcados como 'ignorados'.`);
    console.log("🚀 O Sweeper não vai mais tentar processar esses pagamentos antigos.");

  } catch (err) {
    console.error("❌ Erro ao limpar:", err);
  } finally {
    client.release();
    await pool.end();
  }
}

limparSujeira();