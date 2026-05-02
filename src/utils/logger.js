// src/utils/logger.js
import chalk from "chalk";
import boxen from "boxen";

export function printStartupBanner(params = {}) {
  // Extrai com valores padrão de segurança
  const { 
    port = "????", 
    wsStatus = "Desconhecido", 
    dbStatus = "Desconhecido" 
  } = params;

  const lines = [
    chalk.green("🚀 Nexus Payment Gateway iniciado!"),
    "",
    `${chalk.white("📡 Porta:")} ${chalk.cyan(port)}`,
    `${chalk.white("🧩 Banco de dados:")} ${
      dbStatus === "Conectado"
        ? chalk.green("Conectado")
        : chalk.red(dbStatus)
    }`,
    `${chalk.white("🔗 WebSocket/Monitor:")} ${
      (wsStatus && wsStatus.includes("Ativo"))
        ? chalk.green(wsStatus)
        : chalk.yellow(wsStatus)
    }`,
    "",
    chalk.gray("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"),
    chalk.white("Core Rotas:"),
    chalk.gray("───────────────────────────────────────"),
    `- POST ${chalk.cyan("/payment/create")}`,
    `- GET  ${chalk.cyan("/payment/status/:id")}`,
    `- GET  ${chalk.cyan("/wallet/info")} (Auth)`,
    "",
    chalk.gray("Webhook & Tools:"),
    `- POST ${chalk.cyan("/webhook/payment")}`,
    `- GET  ${chalk.cyan("/health")}`,
    "",
  ];

  console.log(
    boxen(lines.join("\n"), {
      padding: 1,
      margin: 1,
      borderStyle: "round",
      borderColor: "cyan",
    })
  );
}

export function logInfo(message, data = null) {
  console.log(chalk.blue("[INFO]"), chalk.white(message), data ? chalk.gray(JSON.stringify(data)) : "");
}

export function logWarn(message, data = null) {
  console.warn(chalk.yellow("[WARNING]"), chalk.white(message), data ? chalk.gray(JSON.stringify(data)) : "");
}

export function logError(message, data = null) {
  console.error(chalk.red("[ERROR]"), chalk.white(message), data ? chalk.gray(JSON.stringify(data)) : "");
}