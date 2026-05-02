// scripts/updateMerchantWebhook.js
import "dotenv/config";
import db from "../src/database/database.js";

async function update() {
  const client = await db.pool.connect();
  try {
    // 1. SUA URL DO WEBHOOK.SITE
    const novaUrl = "https://webhook.site/#!/view/5ecaf80f-fdba-403f-ada1-21ee286087b4/eed3295e-475d-4f55-81ff-1bd716205f01/1"; 

    console.log(`🔗 Configurando webhook para: ${novaUrl}`);

    // 2. Atualiza a "Loja Segura"
    // Note que não precisamos atualizar o 'secret' agora pois ele já foi criado criptografado
    const res = await client.query(`
      UPDATE merchants 
      SET webhook_url = $1
      WHERE email = 'seguranca@loja.com'
    `, [novaUrl]);

    if (res.rowCount > 0) {
        console.log("✅ Webhook configurado com sucesso para a Loja Segura!");
    } else {
        console.log("⚠️ Não encontrei a loja 'seguranca@loja.com'. Você rodou o createMerchant.js?");
    }

  } catch (err) {
    console.error(err);
  } finally {
    client.release();
    process.exit();
  }
}

update();