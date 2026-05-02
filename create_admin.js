import "dotenv/config";
import db from "./src/database/database.js";
import bcrypt from "bcrypt";

async function createAdmin() {
  try {
    const email = "admin@axios.com";
    const password = "123";
    // Carteira Fake da Polygon (formato válido) para passar na regra do banco
    const walletTeste = "0x71C7656EC7ab88b098defB751B7401B5f6d8976F"; 

    console.log("🔨 Criando Admin com carteira obrigatória...");

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // 🔴 MUDANÇA AQUI: Adicionei settlement_address no INSERT
    const res = await db.query(`
      INSERT INTO merchants (name, email, password_hash, settlement_address)
      VALUES ($1, $2, $3, $4)
      RETURNING id, email;
    `, ["Admin Master", email, passwordHash, walletTeste]);

    console.log("\n✅ USUÁRIO CRIADO COM SUCESSO!");
    console.log("--------------------------------");
    console.log(`📧 Login: ${email}`);
    console.log(`🔑 Senha: ${password}`);
    console.log("--------------------------------\n");

  } catch (err) {
    if (err.code === '23505') {
        console.log("⚠️  O usuário já existe.");
    } else {
        console.error("❌ Erro:", err.message);
    }
  } finally {
      process.exit();
  }
}

createAdmin();