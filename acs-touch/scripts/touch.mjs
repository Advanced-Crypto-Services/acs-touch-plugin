#!/usr/bin/env node
// link <address> <pairing code> | unlink
import { link, removeLink } from '../lib/touch.mjs';

const [action, host, code] = process.argv.slice(2);
try {
  if (action === 'link' && host && code) {
    await link(host, code);
    console.log('Linked. The Touch now shows what your agents do.');
  } else if (action === 'unlink') {
    removeLink();
    console.log('Removed the link on this computer. To remove it on the Touch too, open Settings, Device, Agents.');
  } else {
    console.log('Usage: link <address> <pairing code>, or unlink');
    process.exitCode = 1;
  }
} catch (e) {
  console.log(e.message);
  process.exitCode = 1;
}
