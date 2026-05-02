// src/routes/settings.routes.js
import { Router } from "express";
import db from "../database/database.js";

const router = Router();

// GET: Pega as configurações (vamos pegar do primeiro link ativo por enquanto)
router.get("/", async (req, res) => {
  try {
    // Pega o primeiro link criado para exibir as configs (MVP)
    const linkResult = await db.query(`
      SELECT * FROM payment_links ORDER BY created_at DESC LIMIT 1
    `);

    if (linkResult.rows.length === 0) {
      return res.json({ success: false, message: "Nenhum link encontrado" });
    }

    const link = linkResult.rows[0];

    // Pega a mensagem de recuperação (o primeiro passo do funil)
    const recoveryResult = await db.query(`
      SELECT message FROM recovery_steps WHERE payment_link_id = $1 ORDER BY step_order ASC LIMIT 1
    `, [link.id]);

    const recoveryMessage = recoveryResult.rows.length > 0 ? recoveryResult.rows[0].message : "";

    return res.json({
      success: true,
      data: {
        ...link,
        recovery_message: recoveryMessage // Manda pro front exibir no campo de texto
      }
    });
  } catch (error) {
    console.error("Erro ao buscar settings:", error);
    res.status(500).json({ success: false });
  }
});

// PUT: Salva as configurações e configura o Funil de Mensagens
router.put("/", async (req, res) => {
  const { 
    accepts_pix, accepts_crypto, settlement_address, name, // Configs antigas
    enable_heatmap, enable_recovery, recovery_message,     // Configs de inteligência
    collect_name, collect_phone, collect_document          // Configs de form
  } = req.body;

  try {
    // 1. Descobrir qual link estamos editando (MVP: O mais recente)
    const linkCheck = await db.query("SELECT id FROM payment_links ORDER BY created_at DESC LIMIT 1");
    if (linkCheck.rows.length === 0) return res.status(404).json({ error: "Loja não configurada" });
    
    const linkId = linkCheck.rows[0].id;

    // 2. Atualizar a tabela principal (payment_links)
    await db.query(`
      UPDATE payment_links 
      SET 
        settlement_address = $1, 
        title = $2,
        enable_heatmap = $3,
        enable_recovery = $4,
        collect_name = $5,
        collect_phone = $6,
        collect_document = $7
      WHERE id = $8
    `, [
      settlement_address, name, 
      enable_heatmap || true, enable_recovery || false,
      collect_name, collect_phone, collect_document,
      linkId
    ]);

    // 3. Atualizar o Funil de Recuperação (recovery_steps)
    // Primeiro, limpamos os passos antigos desse link para reescrever
    await db.query("DELETE FROM recovery_steps WHERE payment_link_id = $1", [linkId]);

    if (enable_recovery && recovery_message) {
      // Inserimos a mensagem como o "Passo 1" com delay padrão de 15 min
      // Futuro: Aqui você fará um loop para inserir várias mensagens com delays diferentes
      await db.query(`
        INSERT INTO recovery_steps (payment_link_id, message, delay_minutes, step_order)
        VALUES ($1, $2, $3, $4)
      `, [linkId, recovery_message, 15, 1]);
    }

    return res.json({ success: true });

  } catch (error) {
    console.error("Erro ao salvar settings:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;