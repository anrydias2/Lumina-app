const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../models/db');
const router = express.Router();

// Login page
router.get('/login', (req, res) => {
  if (req.session.user) {
    if (req.session.user.role === 'admin' || req.session.user.role === 'funcionario') return res.redirect('/admin/dashboard');
    return res.redirect('/cliente/dashboard');
  }
  res.render('login', { error: null });
});

// Login process
router.post('/login', async (req, res) => {
  console.log('*** LOGIN HIT ***', req.method, req.path);
  try {
    console.log('*** BODY:', JSON.stringify(req.body));
    const { email, password } = req.body;
    console.log('*** EMAIL:', email, 'PASS:', password);
    const result = await pool.query('SELECT * FROM users WHERE email = $1 AND ativo = true', [email]);

    if (result.rows.length === 0) {
      return res.render('login', { error: 'Credenciais inválidas' });
    }

    const user = result.rows[0];
    console.log('[AUTH] User:', user.nome, 'ativo:', user.ativo, 'role:', user.role);
    console.log('[AUTH] Hash:', user.password_hash.substring(0, 20) + '...');
    console.log('[AUTH] Password received:', JSON.stringify(password));
    const valid = await bcrypt.compare(password, user.password_hash);
    console.log('[AUTH] bcrypt valid:', valid);

    if (!valid) {
      console.log('[AUTH] FAILED: password mismatch');
      return res.render('login', { error: 'Credenciais inválidas' });
    }
    console.log('[AUTH] SUCCESS: password matches');

    req.session.user = {
      id: user.id,
      nome: user.nome,
      email: user.email,
      role: user.role
    };

    const dest = (user.role === 'admin' || user.role === 'funcionario') ? '/admin/dashboard' : '/cliente/dashboard';
    console.log('[AUTH] REDIRECTING to:', dest);
    res.redirect(dest);
  } catch (err) {
    console.error(err);
    res.render('login', { error: 'Erro ao fazer login. Tente novamente.' });
  }
});

// Logout
router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/login');
});

module.exports = router;
