// Fetch run from its source is a separate Fetch. Main-process module, and the first thing
// main.js does: before any window, any setting is read, and any key is asked for.
//
// It gets a folder of its own for settings, socket and recordings, and Chromium's mock
// keychain. The two only make sense together. Electron run from node_modules is not the
// binary that owns the installed app's Keychain item, so asking for that item puts a
// prompt on somebody's screen; and a mock key used on the installed app's folder could
// not read what is saved there. So neither is ever done alone, and there is no way to
// run from source on the installed app's profile.
//
// FETCH_PROFILE names the folder. Without it, "Fetch Dev" beside the installed app's.
// It is set either way, because the modules that find the recordings folder and the
// keystore read it. The packaged app returns at the first line.

const fs = require('fs')
const path = require('path')

module.exports = function devProfile(app, env = process.env) {
  if (app.isPackaged) return null
  const own = path.resolve(env.FETCH_PROFILE || path.join(app.getPath('appData'), 'Fetch Dev'))
  if (own === path.join(app.getPath('appData'), 'Fetch')) throw new Error('FETCH_PROFILE is the installed Fetch\'s own folder. Give a run from source a folder of its own.')
  fs.mkdirSync(path.join(own, 'Movies'), { recursive: true })
  app.commandLine.appendSwitch('use-mock-keychain')
  app.setName('Fetch Dev')
  app.setPath('userData', own)
  app.setPath('videos', path.join(own, 'Movies'))
  env.FETCH_PROFILE = own
  env.FETCH_CHAT_DIR = own
  env.FETCH_SOCKET = path.join(own, 'agent.sock')
  return own
}
