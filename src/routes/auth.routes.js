import { Router } from "express";
import db from "../database/database.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || "segredo_super_secreto";

// Rota: POST /auth/login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // 1. Acha o usuário
    const result = await db.query("SELECT * FROM merchants WHERE email = $1", [email]);
    const merchant = result.rows[0];

    if (!merchant) return res.status(401).json({ error: "E-mail não cadastrado." });

    // 2. Confere a senha
    const validPassword = await bcrypt.compare(password, merchant.password_hash);
    if (!validPassword) return res.status(401).json({ error: "Senha incorreta." });

    // 3. Gera o Token
    const token = jwt.sign(
        { id: merchant.id, email: merchant.email }, 
        JWT_SECRET, 
        { expiresIn: "1d" }
    );

    console.log(`✅ Login sucesso: ${email}`);

    // 4. ENVIA O TOKEN (Importante: o nome da chave é 'token')
    res.json({ 
      success: true, 
      token: token, 
      user: { 
        name: merchant.name, 
        email: merchant.email 
      } 
    });

  } catch (error) {
    console.error("Erro no login:", error);
    res.status(500).json({ error: "Erro interno no servidor." });
  }
});

export default router;