// 宿主剥离静态 import；公共模块通过应用绝对路径加载。
// tessera-studio：Tessera Pixel Studio（本地 Python + Gradio，src/vendor/tessera-pixel-studio）。
// 上游 Hugging Face Space thejagstudio/tessera-pixel-studio（CC BY-NC 4.0），UI 完整复用：
//   - 安装走公共工厂 local-python-program.cjs（id 'tessera-studio'，host/prepare.py
//     下载 tessera-small-fp16.pt 到安装目录 model/ 并预缓存 CLIP 文本编码器）；
//   - 工作室是长驻 Gradio 服务器，超出公共工厂"短命子进程"模型，本文件自带管理：
//     tessera_studio_start：就绪校验 → 空闲端口 → spawn venv python app.py（127.0.0.1 回环），
//       stdout 解析实际 URL，轮询健康后返回 {url}；同 installDir 进程内单例去重；
//       宿主重启/热重载后的孤儿进程按 configs/tessera-studio-server.json + 健康检查 +
//       代码指纹复用。detached+unref：host 退出后服务器存活，画布重开直接复用。
//     tessera_studio_stop：进程内 SIGTERM；孤儿按 pid+命令行核对后 kill。
// iframe 桥接协议（ui/studio.js 末尾，前缀 tessera:）：hello→ready 握手、导出 PNG 走
//   postMessage Blob 回传父页，由 components/TesseraStudioDialog.jsx 消费并 uploadFile 落地。
let programPromise;

const SERVER_CONFIG = 'tessera-studio-server.json';
const START_TIMEOUT = 300000;   // 冷启动含 torch 导入 + 模型加载（CPU 首次约 30-90 秒）
const POLL_INTERVAL = 1000;
const servers = new Map();      // installDir → { starting: Promise } | { child, url, port, exited }

async function program(ctx) {
  if (!programPromise) programPromise = (async () => {
    const [{ pathToFileURL }, path, { readdir }] = await Promise.all([import('node:url'), import('node:path'), import('node:fs/promises')]);
    const { default: library } = await import(pathToFileURL(path.join(ctx.projectDir, 'src/services/lib/local-python-program.cjs')).href);
    const files = await vendorFiles(ctx);
    return library.createLocalPythonProgram({
      id: 'tessera-studio', configPath: 'tessera-studio.json', sourceDir: 'src/vendor/tessera-pixel-studio',
      files, script: 'host/prepare.py', requirements: 'host/requirements.txt',
      dependenciesMessage: '正在安装 PyTorch、transformers 与 Gradio（首次约需数分钟）',
      notReadyMessage: 'Tessera 像素工作室尚未就绪，请先完成安装',
      installArgs: config => ['install', '--directory', config.installDir],
      validateArgs: config => ['validate', '--directory', config.installDir],
      installResult: value => {
        if (!Number.isInteger(value?.modelBytes) || value.modelBytes < 1) throw new Error('安装校验结果不完整');
        return { modelBytes: value.modelBytes };
      },
      validateResult: value => { if (!Number.isInteger(value?.modelBytes) || value.modelBytes < 1) throw new Error('模型校验失败，请重新安装'); },
      readyMessage: value => `Tessera 模型已就绪（${(value.modelBytes / 1048576).toFixed(1)} MB，启动服务器后可离线使用）`,
      installTimeout: 3600000,
    });
  })().catch(error => { programPromise = null; throw error; });
  return programPromise;
}

// 列出 vendor 目录全部运行时文件（递归，跳过 .git/model/__pycache__/venv 等），
// 上游更新后无需手工维护 files 清单。
async function vendorFiles(ctx) {
  const [path, { readdir }] = await Promise.all([import('node:path'), import('node:fs/promises')]);
  const root = path.join(ctx.projectDir, 'src/vendor/tessera-pixel-studio');
  const skip = new Set(['.git', 'model', '__pycache__', 'venv', '.DS_Store', '.local-python-program.json', '.local-python-install.lock']);
  const out = [];
  async function walk(dir, prefix) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (skip.has(entry.name) || entry.name.endsWith('.pyc')) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(path.join(dir, entry.name), rel);
      else out.push(rel);
    }
  }
  await walk(root, '');
  if (!out.includes('app.py') || !out.includes('host/prepare.py') || !out.includes('host/requirements.txt')) {
    throw new Error('vendor/tessera-pixel-studio 结构不完整（缺少 app.py 或 host/ 安装脚本）');
  }
  return out;
}

async function status(input, ctx) { return (await program(ctx)).status(input, ctx); }
async function install(input, ctx) { return (await program(ctx)).install(input, ctx); }

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function freePort() {
  const net = await import('node:net');
  return await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

// 健康检查：GET / 返回 200 且页面含 tessera 标记（title/elem_id）。
async function isTesseraServer(port, timeoutMs = 2500) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) return false;
    return /tessera/i.test(await response.text());
  } catch { return false; }
}

// 代码指纹：安装目录内的纯文本运行码（app.py + tessera/*.py + ui/*），模型文件不参与。
async function codeFingerprint(installDir) {
  const [{ createHash }, path, { readdir, readFile }] = await Promise.all([import('node:crypto'), import('node:path'), import('node:fs/promises')]);
  const hash = createHash('sha1');
  async function addFile(rel) {
    try { hash.update(rel); hash.update(await readFile(path.join(installDir, rel))); } catch { /* 缺文件按空处理 */ }
  }
  await addFile('app.py');
  async function walk(dir, prefix) {
    let entries;
    try { entries = await readdir(path.join(installDir, dir), { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.name === '__pycache__' || entry.name.endsWith('.pyc')) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(path.join(dir, entry.name), rel);
      else await addFile(rel);
    }
  }
  await walk('tessera', 'tessera');
  await walk('ui', 'ui');
  return hash.digest('hex').slice(0, 12);
}

async function venvPython(installDir) {
  const path = await import('node:path');
  return path.join(installDir, 'venv', process.platform === 'win32' ? 'Scripts\\python.exe' : 'bin/python');
}

async function startServer(input, ctx) {
  const instance = await program(ctx);
  const current = await instance.status({}, ctx);
  if (current.status !== 'ready') throw new Error('Tessera 像素工作室尚未就绪，请先完成安装');
  const installDir = current.installDir;
  if (!installDir) throw new Error('安装记录缺少安装目录，请重新安装');

  // 1) 进程内单例：同 installDir 的启动请求合并等待
  const inFlight = servers.get(installDir);
  if (inFlight?.starting) return await inFlight.starting;

  const starting = (async () => {
    // 2) 复用：本进程内存活的实例 / 宿主重启后按持久化记录复用孤儿（校验健康 + 指纹一致）
    const entry = servers.get(installDir);
    if (entry?.child && !entry.exited && await isTesseraServer(entry.port)) {
      return { url: entry.url, reused: true };
    }
    if (!entry?.child) {
      const saved = await readServerConfig(ctx);
      if (saved?.port && saved?.installDir === installDir) {
        if (saved.fingerprint && saved.fingerprint !== await codeFingerprint(installDir)) {
          // vendor 更新后重装过：旧孤儿代码过期，不复用
          await stop({ installDir }, ctx);
        } else if (await isTesseraServer(saved.port)) {
          const url = `http://127.0.0.1:${saved.port}/`;
          servers.set(installDir, { child: null, url, port: saved.port, exited: false, external: true });
          return { url, reused: true, restored: true };
        }
      }
    }

    // 3) 冷启动：空闲端口 + spawn（detached：宿主退出后服务器存活）
    const [{ spawn }, path] = await Promise.all([import('node:child_process'), import('node:path')]);
    const port = await freePort();
    const python = await venvPython(installDir);
    const child = spawn(python, [path.join(installDir, 'app.py')], {
      cwd: installDir,
      detached: true, shell: false, windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        PYTHONUNBUFFERED: '1',
        PYTHONDONTWRITEBYTECODE: '1',
        PYTHONIOENCODING: 'utf-8',
        GRADIO_SERVER_NAME: '127.0.0.1',
        GRADIO_SERVER_PORT: String(port),
        GRADIO_ANALYTICS_ENABLED: 'False',
      },
    });
    child.unref();

    const record = { child, url: '', port, exited: false };
    let logTail = '';
    let printedPort = null;
    const onLog = chunk => {
      logTail = (logTail + chunk.toString('utf8')).slice(-4000);
      for (const line of chunk.toString('utf8').split(/\r?\n/)) {
        const match = line.match(/http:\/\/127\.0\.0\.1:(\d+)/);
        if (match) printedPort = Number(match[1]);
      }
    };
    child.stdout.on('data', onLog);
    child.stderr.on('data', onLog);
    child.on('exit', () => { record.exited = true; });
    child.on('error', error => { // spawn 失败（如 venv 被删除）：必须终结等待循环
      record.exited = true;
      record.spawnError = `无法启动 ${python}：${error?.message || error}`;
    });

    const deadline = Date.now() + (input?.timeoutMs || START_TIMEOUT);
    while (Date.now() < deadline) {
      if (record.exited) {
        throw new Error(`本地服务器启动失败${record.spawnError ? `（${record.spawnError}）` : '（进程退出）'}\n${logTail.trim().slice(-2000)}`);
      }
      for (const candidate of [...new Set([port, printedPort].filter(Number.isInteger))]) {
        if (await isTesseraServer(candidate, 2000)) {
          const url = `http://127.0.0.1:${candidate}/`;
          record.url = url;
          record.port = candidate;
          servers.set(installDir, record);
          await writeServerConfig(ctx, { port: candidate, installDir, pid: child.pid, fingerprint: await codeFingerprint(installDir), startedAt: Date.now() });
          return { url, reused: false, pid: child.pid };
        }
      }
      await sleep(POLL_INTERVAL);
    }
    try { child.kill('SIGKILL'); } catch { /* 已退出 */ }
    throw new Error(`本地服务器启动超时（${Math.round((input?.timeoutMs || START_TIMEOUT) / 1000)} 秒），可重试或查看安装目录日志\n${logTail.trim().slice(-2000)}`);
  })();

  servers.set(installDir, { starting });
  try {
    return await starting;
  } catch (error) {
    servers.delete(installDir);
    throw error;
  }
}

async function stop(input, ctx) {
  let stopped = false;
  let installDir = typeof input?.installDir === 'string' ? input.installDir : null;

  // 1) 进程内实例
  if (installDir) {
    const entry = servers.get(installDir);
    if (entry?.child && !entry.exited) {
      try { entry.child.kill('SIGTERM'); stopped = true; } catch { /* 已退出 */ }
    }
    servers.delete(installDir);
  }

  // 2) 持久化孤儿：按 pid + 命令行核对（防 pid 复用误杀）
  const saved = await readServerConfig(ctx);
  const savedDir = saved?.installDir;
  if (saved?.pid && savedDir) {
    if (installDir === null) installDir = savedDir;
    if (installDir === savedDir) {
      try {
        let command = '';
        if (process.platform !== 'win32') {
          const { execFile } = await import('node:child_process');
          command = await new Promise(resolve => {
            execFile('ps', ['-p', String(saved.pid), '-o', 'command='], { timeout: 3000 }, (err, stdout) => resolve(err ? '' : String(stdout || '')));
          });
          if (command.includes('app.py') && command.includes(savedDir)) {
            process.kill(saved.pid, 'SIGTERM');
            stopped = true;
          }
        } else if (saved.pid > 0) {
          process.kill(saved.pid); // win32：TerminateProcess
          stopped = true;
        }
      } catch { /* 进程已不存在或无权限 */ }
    }
  }

  await writeServerConfig(ctx, null);
  return { stopped };
}

async function readServerConfig(ctx) {
  try {
    const value = await ctx.readConfig(SERVER_CONFIG);
    return value && typeof value === 'object' && value.port ? value : null;
  } catch { return null; }
}

async function writeServerConfig(ctx, value) {
  try { await ctx.updateConfig(SERVER_CONFIG, () => value || {}); } catch { /* 配置写入失败不致命 */ }
}

export default {
  tessera_studio_status: status,
  tessera_studio_install: install,
  tessera_studio_start: startServer,
  tessera_studio_stop: stop,
};
