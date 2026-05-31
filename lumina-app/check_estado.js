const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://meu_usuario:minha_senha_segura@172.16.1.3:5432/lumina_db' });
(async () => {
  const c = await pool.query("SELECT conname, pg_get_constraintdef(oid) as def FROM pg_constraint WHERE conrelid = 'veiculos'::regclass AND contype = 'c' AND conname = 'veiculos_estado_check'");
  console.log('Constraint:', c.rows[0]?.def);
  
  const v = await pool.query("SELECT id, modelo, estado FROM veiculos");
  console.log('Veículos:', JSON.stringify(v.rows));
  
  pool.end();
})().catch(e => { console.error(e); pool.end(); });
