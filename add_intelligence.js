// add_intelligence.js
import "dotenv/config";
import pg from "pg";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });

async function upgradeDatabase() {
  try {
    console.log("🧠 Adicionando Inteligência ao Banco de Dados...");

    // 1. Adicionar colunas de configuração na tabela payment_links
    console.log("⚙️  Atualizando tabela payment_links...");
    await db.query(`
      ALTER TABLE payment_links 
      ADD COLUMN IF NOT EXISTS enable_heatmap BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS enable_recovery BOOLEAN DEFAULT false,
      ADD COLUMN IF NOT EXISTS collect_name BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS collect_email BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS collect_phone BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS collect_document BOOLEAN DEFAULT true;
    `);

    // 2. Criar tabela de FUNIL DE RECUPERAÇÃO (Múltiplas mensagens)
    console.log("📢 Criando tabela recovery_steps (Funil de Mensagens)...");
    await db.query(`
      CREATE TABLE IF NOT EXISTS recovery_steps (
        id SERIAL PRIMARY KEY,
        payment_link_id INTEGER REFERENCES payment_links(id) ON DELETE CASCADE,
        message TEXT NOT NULL,
        delay_minutes INTEGER DEFAULT 15, -- Ex: 5 para 5 min, 1440 para 24h
        step_order INTEGER DEFAULT 1,     -- 1 para a primeira mensagem, 2 para a segunda...
        active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 3. Criar tabela de HEATMAP (Cliques e Eventos)
    console.log("🔥 Criando tabela analytics_events (Heatmap)...");
    await db.query(`
      CREATE TABLE IF NOT EXISTS analytics_events (
        id SERIAL PRIMARY KEY,
        payment_link_id INTEGER REFERENCES payment_links(id) ON DELETE CASCADE,
        event_type VARCHAR(50) NOT NULL, -- 'filled_email', 'reached_payment'
        customer_email VARCHAR(255),
        metadata JSONB, -- Para guardar dados extras se precisar
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 4. Criar tabela de CARRINHOS ABANDONADOS (Leads)
    console.log("🛒 Criando tabela abandoned_carts (Leads)...");
    await db.query(`
      CREATE TABLE IF NOT EXISTS abandoned_carts (
        id SERIAL PRIMARY KEY,
        payment_link_id INTEGER REFERENCES payment_links(id) ON DELETE CASCADE,
        customer_name VARCHAR(255),
        customer_phone VARCHAR(50),
        customer_email VARCHAR(255),
        status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'recovered', 'failed'
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log("✅ SUCESSO! Seu banco agora tem superpoderes de IA e Vendas.");
  } catch (error) {
    console.error("❌ Erro ao atualizar banco:", error);
  } finally {
    await db.end();
  }
}

upgradeDatabase();