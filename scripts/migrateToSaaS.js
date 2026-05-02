// scripts/migrateToSaaS.js
import "dotenv/config";
import db from "../src/database/database.js";

async function migrate() {
  const client = await db.pool.connect();
  try {
    console.log("🏗️ Transformando Nexus em Plataforma SaaS...");

    await client.query("BEGIN");

    // 1. Criar Tabela de Merchants (Seus Clientes)
    console.log("creation: Tabela Merchants...");
    await client.query(`
      CREATE TABLE IF NOT EXISTS merchants (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        
        -- A carteira ONDE ELE VAI RECEBER O DINHEIRO (Cold Wallet dele)
        settlement_address VARCHAR(80) NOT NULL,
        
        -- Configurações do SaaS
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // 2. Atualizar Tabela de Pagamentos
    // Agora o merchant_id deixa de ser um texto solto ("teste") e vira um link real
    console.log("alter: Tabela Payments...");
    
    // (Opcional) Limpa dados antigos de teste para evitar conflito de chave estrangeira
    // Descomente a linha abaixo se quiser limpar tudo e começar zerado
    // await client.query("TRUNCATE TABLE payments CASCADE");

    // Adiciona coluna de custo de gás (Transparência Premium)
    await client.query(`
      ALTER TABLE payments 
      ADD COLUMN IF NOT EXISTS network_fee_eth NUMERIC(30,0), -- Quanto custou o gas
      ADD COLUMN IF NOT EXISTS net_amount_usdc NUMERIC(24,8); -- Quanto sobrou pro cliente
    `);

    // 3. Atualizar Tabela de Chaves
    console.log("alter: Tabela API Keys...");
    await client.query(`
      ALTER TABLE api_keys
      ADD COLUMN IF NOT EXISTS owner_merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE;
    `);

    await client.query("COMMIT");
    console.log("✅ Sucesso! O Banco de Dados agora é Multi-Cliente (SaaS).");

  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌ Erro na migração:", err);
  } finally {
    client.release();
    process.exit();
  }
}

migrate();