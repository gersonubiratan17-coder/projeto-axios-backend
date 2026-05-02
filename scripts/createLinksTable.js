// scripts/createLinksTable.js
import "dotenv/config";
import db from "../src/database/database.js";

async function create() {
  const client = await db.pool.connect();
  try {
    console.log("🔗 Criando tabela de Links de Pagamento...");
    await client.query("BEGIN");

    await client.query(`
      CREATE TABLE IF NOT EXISTS payment_links (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
        
        -- Configurações do Produto
        title VARCHAR(255) NOT NULL,
        description TEXT,
        price_brl NUMERIC(18,2) NOT NULL,
        
        -- Personalização Específica deste Link (Override)
        brand_color VARCHAR(20), 
        logo_url TEXT,
        
        -- Configs de Coleta (JSON)
        checkout_config JSONB DEFAULT '{}',
        
        slug VARCHAR(255) UNIQUE, -- Para URL amigável (ex: nexus.com/pay/curso-vip)
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    
    await client.query("CREATE INDEX IF NOT EXISTS idx_links_merchant ON payment_links (merchant_id)");
    await client.query("CREATE INDEX IF NOT EXISTS idx_links_slug ON payment_links (slug)");

    await client.query("COMMIT");
    console.log("✅ Tabela 'payment_links' criada!");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌ Erro:", err);
  } finally {
    client.release();
    process.exit();
  }
}

create();