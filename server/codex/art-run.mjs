
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm, readdir, lstat, readFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';

function parseTurn(stdout) {
  let thread, answer, done = false;
  for (const line of stdout.split(/\r?\n/).filter(Boolean)) {
    const event = JSON.parse(line);
    if (event.type === 'thread.started') thread = event.thread_id;
    if (event.type === 'turn.failed' || event.type === 'error') throw new Error('Сеанс Codex завершился с ошибкой.');
    if (event.type === 'item.completed' && event.item?.type === 'agent_message') answer = event.item.text;
    if (event.type === 'turn.completed') done = true;
  }
  if (!done || !/^[0-9a-f-]{36}$/i.test(thread || '')) throw new Error('Сеанс Codex не завершён.');
  return { thread, answer };
}

async function generatedImage(cwd, thread) {
  const home = process.env.CODEX_HOME ?? join(homedir(), '.codex');
  for (const dir of [join(cwd, 'generated_images'), join(home, 'generated_images', thread)]) {
    const entries = await readdir(dir, { withFileTypes: true }).catch(err => {
      if (err.code === 'ENOENT') return [];
      throw err;
    });
    const files = entries.filter(entry => entry.isFile() && /\.(?:png|webp|jpe?g)$/i.test(entry.name));
    if (files.length > 1) throw new Error('Codex вернул несколько рисунков вместо одного.');
    if (files.length === 1) {
      const file = join(dir, files[0].name);
      const info = await lstat(file);
      if (!info.isFile() || info.size === 0 || info.size > 24 * 1024 ** 2) throw new Error('Неверный размер рисунка.');
      return readFile(file);
    }
  }
  throw new Error('Codex не сохранил рисунок. Проверь доступ к встроенной генерации изображений.');
}

export async function codexTurn(prompt, { schema, images = [], draw = false, signal } = {}) {
  const temporary = resolve(tmpdir());
  const cwd = await mkdtemp(join(temporary, 'igrolet-codex-'));
  try {
    if (schema) await writeFile(join(cwd, 'format.json'), JSON.stringify(schema));
    const args = ['exec', '--ignore-user-config', '--skip-git-repo-check', '--sandbox', 'read-only',
      '-c', 'approval_policy="never"', '-c', 'web_search="disabled"',
      '-c', 'model_reasoning_effort="medium"',
      ...['shell_tool', 'unified_exec', 'apps', 'plugins', 'computer_use', 'in_app_browser',
        'multi_agent', 'hooks', 'view_image'].flatMap(flag => ['--disable', flag]),
      draw ? '--enable' : '--disable', 'image_generation', '--json'];
    if (process.env.IGROLET_MODEL) args.push('--model', process.env.IGROLET_MODEL);
    if (schema) args.push('--output-schema', 'format.json');
    if (images.length) args.push('--image', images.join(','));
    args.push('-');

    // Keep storage and worker credentials out of the model's process.
    const env = {};
    for (const key of ['PATH', 'SystemRoot', 'TEMP', 'TMP', 'USERPROFILE', 'HOME', 'LOCALAPPDATA',
      'APPDATA', 'PROGRAMDATA', 'ProgramFiles', 'PATHEXT', 'LANG', 'COMSPEC', 'HOMEDRIVE',
      'HOMEPATH', 'CODEX_HOME']) {
      if (process.env[key]) env[key] = process.env[key];
    }
    const stdout = await new Promise((resolveOutput, reject) => {
      const child = spawn(process.env.IGROLET_CODEX || 'codex', args, { cwd, env, windowsHide: true, signal });
      let out = '';
      child.on('error', reject);
      child.stdin.on('error', () => {});
      child.stderr.resume();
      child.stdout.setEncoding('utf8').on('data', chunk => {
        out += chunk;
        if (out.length > 2_000_000) child.kill();
      });
      child.on('close', code => {
        if (code === 0) resolveOutput(out);
        else reject(new Error(/quota|usage limit|rate.limit/i.test(out)
          ? 'Достигнут лимит Codex.' : 'Codex не закончил этот этап.'));
      });
      child.stdin.end(prompt, 'utf8');
    });
    const turn = parseTurn(stdout);
    if (draw) return await generatedImage(cwd, turn.thread);
    return JSON.parse(turn.answer);
  } finally {
    if (dirname(cwd) === temporary) await rm(cwd, { force: true, recursive: true, maxRetries: 3 });
  }
}
