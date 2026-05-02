// scripts/setPassword.js
import "dotenv/config";
import db from "../src/database/database.js";
import bcrypt from "bcryptjs";

async function setPass() {
  const client = await db.pool.connect();
  try {
    // O email que usamos no script createMerchant.js
    const email = "admin@rabby.test"; 
    const novaSenha = "senha_forte_123";

    console.log(`🔐 Definindo senha para ${email}...`);

    const hash = await bcrypt.hash(novaSenha, 10);

    const res = await client.query(`
      UPDATE merchants 
      SET password_hash = $1 
      WHERE email = $2
    `, [hash, email]);

    if (res.rowCount > 0) {
        console.log("✅ Senha atualizada! Agora você pode logar.");
        console.log(`📧 Email: ${email}`);
        console.log(`🔑 Senha: ${novaSenha}`);
    } else {
        console.log("❌ Usuário não encontrado. Verifique o email.");
    }

  } catch (err) {
    console.error(err);
  } finally {
    client.release();
    process.exit();
  }
}

setPass();