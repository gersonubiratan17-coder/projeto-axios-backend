// src/utils/paymentTTL.js

export function getExpirationTTL() {
  const env = process.env.NODE_ENV?.toLowerCase() || "development";

  // Ambiente desenvolvimento
  if (env !== "production") {
    return 60 * 60; // <--- MUDEI PARA 1 HORA (3600s) PARA VOCÊ TESTAR TRANQUILO
  }

  // Produção → 15 minutos
  return 15 * 60; 
}