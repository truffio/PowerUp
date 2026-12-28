// Runs the independent checks side by side, then reports each one.
import { spawn } from 'node:child_process';

const jobs = ['typecheck', 'lint', 'test', 'build'];
const results = await Promise.all(jobs.map((job) => new Promise((resolve) => {
  const started = Date.now();
  const child = spawn(`npm run --silent ${job}`, { shell: true });
  let output = '';
  child.stdout.on('data', (data) => { output += data; });
  child.stderr.on('data', (data) => { output += data; });
  child.on('close', (code) => resolve({ job, code, output, seconds: (Date.now() - started) / 1000 }));
})));
for (const { job, code, output, seconds } of results) {
  console.log(`${code === 0 ? 'PASS' : 'FAIL'} ${job} (${seconds.toFixed(1)}s)`);
  if (code !== 0 || job === 'test') console.log(output.trimEnd());
}
process.exit(results.some((result) => result.code !== 0) ? 1 : 0);
