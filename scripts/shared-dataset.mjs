import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { addContribution, rebuildDataset } from '../lib/shared-dataset.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const [command, ...args] = process.argv.slice(2);
try {
  let index;
  if (command === 'add') {
    const options = {};
    for (let i = 0; i < args.length; i += 2) {
      const key = args[i];
      if (!['--run', '--capture', '--protocol'].includes(key) || !args[i + 1] || options[key]) throw new Error('Argumentos no válidos');
      options[key] = args[i + 1];
    }
    index = addContribution(root, options['--run'] ?? '', options['--capture'] ?? '', options['--protocol'] ?? null);
  } else if (['build', 'check'].includes(command)) {
    if (args.some(a => a !== '--tracked') || command === 'build' && args.length) throw new Error('Argumentos no válidos');
    index = rebuildDataset(root, command === 'check');
    if (args.includes('--tracked')) {
      const tracked = new Set(execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0'));
      for (const path of Object.keys(index.sources)) if (!tracked.has(path)) throw new Error('Fuente fuera de Git: ' + path);
    }
  } else throw new Error('Usar add, build o check');
  console.log(JSON.stringify({ version: index.version, ...index.counts }));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
