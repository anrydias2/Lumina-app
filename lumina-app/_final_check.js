const http = require('http');

function doReq(method, path, data, cookie) {
  return new Promise((resolve, reject) => {
    var headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    if (cookie) headers['Cookie'] = cookie;
    if (data) headers['Content-Length'] = Buffer.byteLength(data);
    var req = http.request({
      hostname: '127.0.0.1', port: 3000, path: path, method: method, headers: headers
    }, (res) => {
      var body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve({ status: res.statusCode, location: res.headers.location, body: body, cookies: res.headers['set-cookie'] }));
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

(async () => {
  // Login como cliente
  var login = await doReq('POST', '/login', 'email=anrydias2@gmail.com&password=***');
  var cookie = login.cookies ? login.cookies[0] : null;
  console.log('Login:', login.status, '->', login.location);
  
  if (!cookie) {
    console.log('Sem cookie - login falhou');
    return;
  }

  // Pagamentos
  var pag = await doReq('GET', '/cliente/pagamentos', null, cookie);
  console.log('Pagamentos:', pag.status);
  
  // Buscar por informacoes chave
  var b = pag.body;
  var checks = [
    ['QR codeimg', b.indexOf('qrcode') !== -1],
    ['PIX mencionado', b.indexOf('PIX') !== -1 || b.indexOf('pix') !== -1],
    ['4500', b.indexOf('4500') !== -1],
    ['1750', b.indexOf('1750') !== -1],
    ['Pagar', b.indexOf('Pagar') !== -1],
    ['Copia e Cola', b.indexOf('Copia') !== -1 || b.indexOf('copia') !== -1],
  ];
  checks.forEach(function(c) { console.log('  ' + c[0] + ': ' + (c[1] ? 'SIM' : 'NAO')); });

  pool.end();
})().catch(e => { console.error(e); process.exit(1); });
