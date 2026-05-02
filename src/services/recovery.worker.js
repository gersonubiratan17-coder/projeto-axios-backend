import db from "../database/database.js";

// Função principal que será chamada pelo server.js
export async function startRecoveryWorker() {
  console.log("🤖 Robô de Recuperação: ATIVO");
  
  // Roda a cada 60 segundos
  setInterval(async () => {
    try {
      await processRecoveryQueue();
    } catch (error) {
      console.error("⚠️ Erro no ciclo de recuperação:", error.message);
    }
  }, 60 * 1000); 
}

async function processRecoveryQueue() {
  // 1. Buscar todos os funis ativos (passos configurados pelos lojistas)
  const stepsConfig = await db.query(`
    SELECT * FROM recovery_steps WHERE active = true ORDER BY step_order ASC
  `);

  if (stepsConfig.rows.length === 0) return; // Nenhum funil configurado

  // 2. Buscar carrinhos abandonados que ainda não viraram venda (status 'pending')
  // E que não foram recuperados (recovered = false)
  const leads = await db.query(`
    SELECT * FROM abandoned_carts 
    WHERE status = 'pending' AND recovered = false
  `);

  for (const lead of leads.rows) {
    // Pega a configuração de funil para o produto desse lead
    const productSteps = stepsConfig.rows.filter(s => s.payment_link_id === lead.payment_link_id);
    
    if (productSteps.length === 0) continue;

    // Descobre qual é o próximo passo para esse lead
    // (Lógica simplificada: Se last_step for null, manda o passo 1. Se for 1, manda o 2...)
    const currentStepIndex = lead.last_step_order || 0;
    const nextStep = productSteps.find(s => s.step_order === currentStepIndex + 1);

    if (!nextStep) continue; // Funil acabou para esse lead

    // VERIFICAÇÃO DE TEMPO (A Mágica ⏳)
    // Se for o primeiro passo, conta a partir da criação do lead (created_at)
    // Se for os próximos, conta a partir do último envio (last_contact_at)
    const referenceTime = currentStepIndex === 0 ? new Date(lead.created_at) : new Date(lead.last_contact_at);
    const timeDiffMinutes = (new Date() - referenceTime) / 1000 / 60;

    if (timeDiffMinutes >= nextStep.delay_minutes) {
      // ✅ HORA DE ENVIAR!
      await sendWhatsAppMessage(lead, nextStep);
    }
  }
}

async function sendWhatsAppMessage(lead, step) {
  console.log(`\n🚀 [DISPARO AUTOMÁTICO]`);
  console.log(`📱 Para: ${lead.customer_name} (${lead.customer_phone})`);
  console.log(`💬 Mensagem: "${step.message}"`);
  console.log(`⏳ Motivo: Passaram-se ${step.delay_minutes} min da etapa anterior.`);

  // 1. Simulação de envio (Aqui entraria a chamada para API do WhatsApp)
  // await whatsappApi.sendText(lead.customer_phone, step.message);

  // 2. Atualizar o lead no banco para não enviar de novo
  await db.query(`
    UPDATE abandoned_carts 
    SET last_step_order = $1, last_contact_at = NOW()
    WHERE id = $2
  `, [step.step_order, lead.id]);
}