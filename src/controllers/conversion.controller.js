import { convertBRLtoUSDC } from "../services/price.service.js";
import { logError } from "../utils/logger.js";

export async function convertCurrencyHandler(req, res) {
  try {
    const brl = parseFloat(req.params.amount);

    if (isNaN(brl) || brl <= 0) {
      return res.status(400).json({ 
        success: false, 
        error: "Valor inválido. Insira um número positivo." 
      });
    }

    // Aqui a mágica do Spread acontece (dentro do service)
    const result = await convertBRLtoUSDC(brl);
    
    return res.json({
        success: true,
        data: result
    });

  } catch (error) {
    logError("Erro no Controller de Conversão:", error);
    return res.status(500).json({ success: false, error: "Erro ao realizar cotação." });
  }
}