const { pool } = require('../models/db');

// Middleware: verificar permissão
async function requirePermission(action, entityType) {
  return async (req, res, next) => {
    if (!req.session.user || !req.session.user.id) {
      return res.redirect('/login');
    }

    try {
      // Usuário admin tem todas as permissões
      if (req.session.user.role === 'admin') {
        return next();
      }

      // Buscar permissões do usuário
      const result = await pool.query(
        'SELECT r.permissions FROM user_roles ur JOIN roles r ON ur.role_id = r.id WHERE ur.user_id = $1',
        [req.session.user.id]
      );

      if (result.rows.length === 0) {
        return res.status(403).json({ error: 'Usuário sem permissão.' });
      }

      // Verificar permissões
      const permissions = result.rows.reduce((acc, row) => ({ ...acc, ...row.permissions }), {});

      if (permissions.all) {
        return next();
      }

      const entityPerms = permissions[entityType] || [];
      if (entityPerms.includes(action) || entityPerms.includes('read') && ['read', 'list'].includes(action)) {
        return next();
      }

      if (entityPerms.includes('own') && action === 'read') {
        return next();
      }

      return res.status(403).json({ error: 'Permissão negada.' });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Erro interno.' });
    }
  };
}

// Middleware: registrar ação
async function logAction(req, action, entityType, entityId, details) {
  details = details || '';
  try {
    await pool.query(
      'INSERT INTO action_logs (user_id, action, entity_type, entity_id, details, ip_address) VALUES ($1, $2, $3, $4, $5, $6)',
      [req.session.user ? req.session.user.id : null, action, entityType, entityId, details, req.ip]
    );
  } catch (err) {
    console.error('Log error:', err);
  }
}

module.exports = { requirePermission, logAction };