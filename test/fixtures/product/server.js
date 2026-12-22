// A small made-up product for the film tests to shoot: plan a week of dinners, get one
// shopping list. Two real pages, a field, a wait and a result, which is the shape most
// products have. `node test/fixtures/product/server.js [port]`.
const http = require('http'), fs = require('fs'), path = require('path')
const page = fs.readFileSync(path.join(__dirname, 'index.html'))
function serve(port = 0) {
  return new Promise(ok => { const s = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(page) }).listen(port, '127.0.0.1', () => ok({ url: `http://localhost:${s.address().port}`, close: () => s.close() })) })
}
module.exports = { serve }
if (require.main === module) serve(+process.argv[2] || 4870).then(s => console.log(s.url))
