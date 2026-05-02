# 📘 Nexus Payment Gateway — API Reference v1.0

**Base URL (Local):** `http://localhost:4000`
**Protocolo:** JSON over HTTP
**Autenticação:** Headers Customizados (`x-api-key`, `x-admin-secret`)

---

## 🔐 1. Autenticação & Segurança

### API Key (Merchants)
Para rotas de pagamento e carteira, use a chave gerada no cadastro.
* **Header:** `x-api-key`
* **Valor:** `nexus_live_...`

### Admin Secret (Dono)
Para rotas administrativas (Estatísticas).
* **Header:** `x-admin-secret`
* **Valor:** Definido no `.env` (ADMIN_SECRET).

### Rate Limits
* **Criação de Pagamento:** 20 req/min por IP.
* **Webhooks:** 60 req/min por IP.
* **Geral:** 100 req/min.

---

## 👤 2. Onboarding (Cadastro)

### Criar Nova Conta (Merchant)
Rota pública para registrar novos clientes no SaaS.

* **POST** `/auth/signup`
* **Body:**
```json
{
  "name": "Nome da Loja",
  "email": "email@loja.com",
  "password": "senha_segura",
  "settlement_address": "0x..." // Carteira onde o cliente recebe o lucro (Polygon)
}