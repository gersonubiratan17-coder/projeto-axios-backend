// scripts/fixSequence.js
import "dotenv/config";
import pkg from "pg";
const { Pool } = pkg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === "false" ? false : { rejectUnauthorized: false },
});

async function fixSequence() {
  const client = await pool.connect();
  try {
    console.log("🔧 Sincronizando Sequence com os dados existentes...");

    // 1. Descobre qual é o maior índice usado na tabela
    const res = await client.query('SELECT MAX(address_derivation_index) as max_idx FROM payments');
    const maxIdx = Number(res.rows[0].max_idx) || 0;

    console.log(`📊 O maior índice atual é: ${maxIdx}`);

    // 2. Atualiza a sequence para começar depois desse número
    // setval define o valor ATUAL, então o próximo nextval será maxIdx + 1
    await client.query("SELECT setval('derivation_index_seq', $1)", [maxIdx]);

    console.log(`✅ Sequence ajustada para iniciar em: ${maxIdx + 1}`);
    console.log("🚀 Pode criar pagamentos novos agora!");

  } catch (err) {
    console.error("❌ Erro ao corrigir sequence:", err);
  } finally {
    client.release();
    await pool.end();
  }
}

fixSequence();