// src/services/price.service.js
import axios from "axios";
import { parseUnits } from "ethers";

// =====================================================
// 💰 CONFIGURAÇÕES DE LUCRO (O SEGREDINHO)
// =====================================================
// Margem de segurança + Lucro sobre a cotação.
// 1.5% significa que pediremos 1.5% a mais de USDC do cliente
// para garantir que a volatilidade não coma seu lucro.
const SPREAD_PERCENTAGE = 1.5; 

// =====================================================
// CONFIGURAÇÕES TÉCNICAS
// =====================================================
const TIMEOUT = 4000; // Aumentei um pouco para evitar falsos negativos
const MAX_RATE = 20;  
const MIN_RATE = 3;   

// Fontes de cotação
const AWESOME_URL = "https://economia.awesomeapi.com.br/json/last/USD-BRL";
const FALLBACK_URL = "https://api.exchangerate.host/latest?base=USD&symbols=BRL";
const BINANCE_URL = "https://api.binance.com/api/v3/ticker/price?symbol=USDTBRL";

// =====================================================
// HELPERS
// =====================================================

function precision(val, decimals = 6) {
  return Number(Number(val).toFixed(decimals));
}

function validateRate(rate) {
  if (!rate || Number.isNaN(rate)) {
    throw new Error("Taxa de câmbio inválida");
  }
  if (rate < MIN_RATE || rate > MAX_RATE) {
    throw new Error(`Taxa fora da faixa segura: ${rate}`);
  }
  return rate;
}

// =====================================================
// FONTES DE DADOS
// =====================================================
async function fetchAwesome() {
  const res = await axios.get(AWESOME_URL, { timeout: TIMEOUT });
  const item = res.data?.USDBRL;
  if (!item) throw new Error("Sem dados USDBRL na AwesomeAPI");
  return validateRate(parseFloat(item.ask));
}

async function fetchFallback() {
  const res = await axios.get(FALLBACK_URL, { timeout: TIMEOUT });
  const rate = parseFloat(res.data?.rates?.BRL);
  return validateRate(rate);
}

async function fetchBinance() {
  const res = await axios.get(BINANCE_URL, { timeout: TIMEOUT });
  return validateRate(parseFloat(res.data?.price));
}

// =====================================================
// BUSCA COTAÇÃO ORIGINAL (SEM SPREAD)
// =====================================================
export async function getBRLtoUSD() {
  try {
    return await fetchAwesome();
  } catch (err1) {
    console.warn("⚠️ AwesomeAPI falhou → fallback:", err1.message);
    try {
      return await fetchFallback();
    } catch (err2) {
      console.warn("⚠️ Exchangerate falhou → Binance:", err2.message);
      return await fetchBinance();
    }
  }
}

// =====================================================
// CONVERSÃO COM LUCRO (SPREAD APLICADO)
// =====================================================
export async function convertBRLtoUSDC(brlAmount) {
  const brl = Number(brlAmount);

  if (!brl || Number.isNaN(brl) || brl <= 0) {
    throw new Error("BRL inválido para conversão");
  }

  // 1. Pega cotação de mercado (Ex: 5.00)
  const marketRate = await getBRLtoUSD();

  // 2. Aplica o Spread INVERSO (Para pedir mais USDC)
  // Se queremos ganhar 1.5%, reduzimos a taxa de conversão em 1.5%
  // Matemática: 100 BRL / 5.00 = 20 USDC
  // Matemática: 100 BRL / 4.925 = 20.30 USDC (Lucro!)
  const spreadFactor = 1 - (SPREAD_PERCENTAGE / 100);
  const effectiveRate = marketRate * spreadFactor;

  // 3. Calcula o valor final
  const usd = precision(brl / effectiveRate, 6);
  
  // USDC assume paridade 1:1 com USD
  const usdc = usd;

  // Prepara para Blockchain (BigInt string)
  const sanitized = usdc.toFixed(6);
  const usdc_atomic = parseUnits(sanitized, 6).toString();

  return {
    brl: precision(brl, 2),
    usd,
    usdc,
    usdc_atomic,
    rate_market: precision(marketRate, 4),
    rate_effective: precision(effectiveRate, 4), // Taxa usada pro cliente
    spread_percent: SPREAD_PERCENTAGE
  };
}