// scripts/testWebhook.js
import "dotenv/config";
import { dispatchWebhook } from "../src/services/webhook.dispatcher.js";
import db from "../src/database/database.js";

async function testeManual() {
  try {
    console.log("🔔 Iniciando teste manual de Webhook...");

    // Vamos usar o ID 22 (ou o último que você criou para a Loja Rabby)
    // Se não lembrar o ID, troque o número abaixo.
    const PAYMENT_ID_TESTE = 22; 

    console.log(`📨 Tentando enviar aviso do pagamento #${PAYMENT_ID_TESTE}...`);

    await dispatchWebhook(PAYMENT_ID_TESTE);

    console.log("✅ Processo finalizado! Verifique o site do Webhook.");

  } catch (err) {
    console.error("❌ Erro:", err);
  } finally {
    // Encerra conexão com banco para o script não ficar travado
    // (O dispatcher usa o pool, então precisamos fechar o pool principal se exposto, 
    // mas como importamos o db wrapper, vamos deixar o processo morrer naturalmente ou forçar exit)
    process.exit();
  }
}

testeManual();