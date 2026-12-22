// The stage shown live inside the studio runs in a frame with no origin of its own, because
// what plays there was written by an agent. A frame like that may not read files, so the
// stage's own few files come to it over an address that serves them and nothing else.
const path = require('path'), fs = require('fs')
const crypto = require('crypto'), SALT = crypto.randomBytes(12).toString('hex')
const { protocol } = require('electron')
const SCHEME = 'fetch-stage', ROOT = path.join(__dirname, '..', '..', '..')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }
const FILES = /^\/(ui\/film\/motion\/(stage\.html|stage\.js|grounds\.js)|assets\/fonts\.css|assets\/fonts\/[\w-]+\.woff2)$/

// Before the app is ready
const claim = () => protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: false, corsEnabled: true } }])
// Once it is
// A film's own footage comes the same way: only folders a film being shown has named, each
// under a name nobody could guess, and only numbered pictures out of them.
const reels = new Map()
function reel(dir) { const k = crypto.createHash('sha1').update(SALT + dir).digest('hex').slice(0, 24); reels.set(k, dir); return `${SCHEME}://stage/reel/${k}/` }
const answer = async req => {
  const at = new URL(req.url).pathname, r = /^\/reel\/([0-9a-f]{24})\/(\d{5}\.jpg)$/.exec(at)
  if (r) { try { return new Response(await fs.promises.readFile(path.join(reels.get(r[1]) || '/nowhere', r[2])), { headers: { 'content-type': 'image/jpeg', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } }) } catch { return new Response('', { status: 404 }) } }
  if (!FILES.test(at)) return new Response('', { status: 404 })
  try { return new Response(await fs.promises.readFile(path.join(ROOT, at)), { headers: { 'content-type': TYPES[path.extname(at)], 'access-control-allow-origin': '*', 'cache-control': 'no-cache' } }) } catch { return new Response('', { status: 404 }) }
}
const open = (from = protocol) => from.handle(SCHEME, answer)
module.exports = { claim, open, reel, FILES, SCHEME }
