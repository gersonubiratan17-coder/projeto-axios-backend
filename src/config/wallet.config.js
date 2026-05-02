// src/config/wallet.config.js
import "dotenv/config";
import { ethers, HDNodeWallet } from "ethers";

////////////////////////////////////////////////////////////////////////////////
// 1 — VALIDAÇÕES INICIAIS
////////////////////////////////////////////////////////////////////////////////

// AQUI ESTA A CORREÇÃO: Agora lemos RPC_URL (que está no seu .env novo)
const RPC_URL = process.env.RPC_URL;
const MNEMONIC = process.env.HD_WALLET_MNEMONIC;
export const USDC_ADDRESS = process.env.USDC_CONTRACT?.toLowerCase();

if (!RPC_URL) throw new Error("RPC_URL não definido no .env");
if (!MNEMONIC) throw new Error("HD_WALLET_MNEMONIC não definido");
if (!USDC_ADDRESS) throw new Error("USDC_CONTRACT não definido");

// Validar palavra-semente
const words = MNEMONIC.trim().split(/\s+/);
if (words.length < 12) {
  throw new Error("MNEMONIC inválido — mínimo 12 palavras");
}

if (!ethers.isAddress(USDC_ADDRESS)) {
  throw new Error("USDC_CONTRACT inválido — não é um endereço válido");
}

////////////////////////////////////////////////////////////////////////////////
// 2 — PROVIDER GLOBAL
////////////////////////////////////////////////////////////////////////////////

export const provider = new ethers.JsonRpcProvider(RPC_URL);

////////////////////////////////////////////////////////////////////////////////
// 3 — HD WALLET BASE
////////////////////////////////////////////////////////////////////////////////

// Caminho padrão
export const HD_BASE_PATH_STRING = "44'/60'/0'/0"; 

const masterNode = HDNodeWallet.fromPhrase(MNEMONIC, "", "m");
const baseNode = masterNode.derivePath(HD_BASE_PATH_STRING);

function validateIndex(i) {
  const num = Number(i);
  if (typeof num !== "number" || Number.isNaN(num) || num < 0) {
    throw new Error(`Índice HD inválido: ${i}`);
  }
  if (num > 5_000_000) {
    throw new Error(`Derivação HD muito alta (${num})`);
  }
  return num;
}

export function getHdAccount(index = 0) {
  const i = validateIndex(index);
  const childWallet = baseNode.derivePath(String(i));
  return childWallet.connect(provider);
}

export function getMainWallet() {
  return getHdAccount(0);
}

////////////////////////////////////////////////////////////////////////////////
// 4 — USDC CONTRACT
////////////////////////////////////////////////////////////////////////////////

const USDC_ABI = [
  "event Transfer(address indexed from, address indexed to, uint256 value)",
  "function balanceOf(address) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function transfer(address to, uint256 value) returns (bool)",
  "function estimateGas(address to, uint256 value) view returns (uint256)"
];

export function getUsdcContract(signerOrProvider = provider) {
  return new ethers.Contract(USDC_ADDRESS, USDC_ABI, signerOrProvider);
}

////////////////////////////////////////////////////////////////////////////////
// 5 — MAIN WALLET INFO
////////////////////////////////////////////////////////////////////////////////

let cachedDecimals = null;

export async function getMainWalletInfo() {
  const wallet = getMainWallet();
  const network = await provider.getNetwork();
  const balanceWei = await provider.getBalance(wallet.address);
  const usdc = getUsdcContract();

  if (cachedDecimals === null) {
    try {
        cachedDecimals = await usdc.decimals();
    } catch (e) {
        cachedDecimals = 6; // Fallback
    }
  }

  const raw = await usdc.balanceOf(wallet.address);

  return {
    address: wallet.address.toLowerCase(),
    path: `m/${HD_BASE_PATH_STRING}/0`,
    network: {
      chainId: Number(network.chainId),
      name: network.name,
    },
    native: {
      balance: ethers.formatEther(balanceWei),
      symbol: "POL/MATIC" 
    },
    usdc: {
      address: USDC_ADDRESS,
      raw: raw.toString(),
      formatted: Number(raw) / 10 ** Number(cachedDecimals),
      decimals: Number(cachedDecimals),
    },
  };
}