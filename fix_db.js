import "dotenv/config";
import pg from "pg";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });

async function fixDatabase() {
  try {
    console.log("🛠️  Tentando corrigir tabela de links (Modo BIGINT)...");

    // 1. Apaga a tabela antiga se existir
    await db.query("DROP TABLE IF EXISTS payment_links CASCADE;");

    // 2. Cria a nova tabela usando BIGINT para o merchant_id
    await db.query(`
      CREATE TABLE payment_links (
        id SERIAL PRIMARY KEY,
        merchant_id BIGINT REFERENCES merchants(id) ON DELETE CASCADE, 
        title VARCHAR(255) NOT NULL,
        price_brl DECIMAL(10,2) NOT NULL,
        description TEXT,
        slug VARCHAR(255) UNIQUE NOT NULL,
        settlement_address VARCHAR(255), 
        active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log("✅ SUCESSO! Tabela 'payment_links' recriada corretamente.");
  } catch (error) {
    console.error("❌ Erro ainda:", error.message);
    
    // Plano C: Se der erro de novo, provavelmente é UUID (comum em alguns sistemas)
    if (error.message.includes("cannot be implemented")) {
        console.log("⚠️ Tentando modo UUID...");
        try {
            await db.query("DROP TABLE IF EXISTS payment_links CASCADE;");
            await db.query(`
              CREATE TABLE payment_links (
                id SERIAL PRIMARY KEY,
                merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
                title VARCHAR(255) NOT NULL,
                price_brl DECIMAL(10,2) NOT NULL,
                description TEXT,
                slug VARCHAR(255) UNIQUE NOT NULL,
                settlement_address VARCHAR(255), 
                active BOOLEAN DEFAULT true,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
              );
            `);
            console.log("✅ SUCESSO! Tabela recriada com UUID.");
        } catch (e) {
            console.error("❌ Falha total. Verifique o tipo do ID na tabela merchants.");
        }
    }
  } finally {
    await db.end();
  }
}

fixDatabase();