// src/services/fiat.service.js
import { crc16ccitt } from "crc"; // Vamos precisar instalar isso ou usar uma função simples
// Para simplificar e não pedir npm install agora, vou usar uma função helper interna de CRC

// Função auxiliar para gerar o payload do Pix (BR Code)
// Isso gera um "Pix Copia e Cola" válido que aponta para a chave do merchant
function generateStaticPix(key, amount, name = "Nexus Payment", city = "Sao Paulo", txId = "***") {
  const formatField = (id, value) => {
    const len = value.length.toString().padStart(2, "0");
    return `${id}${len}${value}`;
  };

  const payload = [
    formatField("00", "01"), // Payload Format Indicator
    formatField("26", [
      formatField("00", "br.gov.bcb.pix"),
      formatField("01", key || "admin@nexus.com") // Chave Pix
    ].join("")),
    formatField("52", "0000"), // Merchant Category Code
    formatField("53", "986"), // Transaction Currency (BRL)
    formatField("54", amount.toFixed(2)), // Transaction Amount
    formatField("58", "BR"), // Country Code
    formatField("59", name), // Merchant Name
    formatField("60", city), // Merchant City
    formatField("62", [
      formatField("05", txId) // Reference Label (TxID)
    ].join(""))
  ].join("");

  // Cálculo do CRC16 (Simples) para validar o Pix
  const crc = computeCRC(payload + "6304");
  return `${payload}6304${crc}`;
}

// Algoritmo CRC16-CCITT (Polinômio 0x1021) para assinar o Pix
function computeCRC(str) {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) crc = (crc << 1) ^ 0x1021;
      else crc = crc << 1;
    }
  }
  return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Gera os dados de pagamento FIAT (Pix)
 * @param {Object} payment - Objeto do pagamento (valor, id)
 * @param {Object} merchant - Dados do merchant (chave pix, nome)
 */
export async function getFiatPaymentData(payment, merchant) {
  // Se tivermos integração real (SmartPay), chamaríamos a API aqui.
  // Por enquanto, geramos um Pix Estático usando a chave do cliente.
  
  // Se o merchant não configurou chave, usamos uma de teste do sistema
  const pixKey = merchant.pix_key || "test_key_nexus";
  
  const pixCode = generateStaticPix(
    pixKey, 
    Number(payment.amount_brl), 
    merchant.display_name || "Nexus Store",
    "Digital",
    `NEXUS${payment.id}` // Identificador único
  );

  return {
    provider: "manual_pix", // ou 'smartpay' no futuro
    pix_code: pixCode,
    qr_image: null, // O frontend gera o QR a partir do código
    instructions: "Pague via Pix Copia e Cola ou escaneie o QR Code."
  };
}