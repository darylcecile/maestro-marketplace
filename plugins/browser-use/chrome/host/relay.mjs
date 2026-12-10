// Maestro's native-messaging host for the browser-use extension in Chrome, Brave or Edge.
// The browser starts this through the launcher Maestro writes when the owner connects their browser:
//   ELECTRON_RUN_AS_NODE=1 <Maestro executable> relay.mjs --socket <path> <caller origin> [parent window]
// It has no logic of its own: it refuses any caller but Maestro's extension, then carries the browser's frames
// (32-bit little-endian length, then JSON) between the browser and Maestro's socket unchanged. Maestro speaks Pine's
// protocol 1 with the extension. The socket (owner-only) is the way in; nothing is written to disk.
import net from 'node:net'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

/** chrome/EXTENSION_ID: derived from the public key in chrome/extension/manifest.json. */
export const EXTENSION_IDS = ['inkffggkafpajgaapcijgopkhhlaaibm']

/** The socket and the caller from the arguments, or why they are refused. */
export function parseArgs(argv) {
  const at = argv.indexOf('--socket')
  const socket = at >= 0 ? argv[at + 1] : undefined
  const origin = argv.find(a => a.startsWith('chrome-extension://'))
  if (!socket) return { error: 'no --socket given' }
  const id = /^chrome-extension:\/\/([a-p]{32})\/$/.exec(origin ?? '')?.[1]
  if (!id || !EXTENSION_IDS.includes(id)) return { error: 'not started by Maestro\'s extension' }
  return { socket, origin }
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.error) {
    process.stderr.write(`maestro relay: ${args.error}\n`)
    process.exit(1)
  }
  const socket = net.connect(args.socket)
  socket.once('connect', () => {
    process.stdin.pipe(socket)
    socket.pipe(process.stdout)
  })
  socket.on('error', error => {
    process.stderr.write(`maestro relay: ${error.message}\n`)
    process.exit(1)
  })
  socket.on('close', () => process.exit(0))
  process.stdin.on('end', () => socket.end())
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
