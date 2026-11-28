// 宿主剥离静态 import；公共模块通过应用绝对路径加载。
// anime-denoise：GPT 鱼鳞噪点清理（本地 Python，src/vendor/gpt-anime-denoise）。
// 上游 https://github.com/CXP-2024/gpt-anime-denoise —— 缩到 60% → RealESRGAN anime 6B 超分 → L0 平滑。
// Web 编辑器 denoise_app.py 固定 127.0.0.1:7865（被占时回退随机端口并打印 URL）。
let programPromise;

async function program(ctx) {
  if (!programPromise) programPromise = (async () => {
    const [{ pathToFileURL }, path] = await Promise.all([import('node:url'), import('node:path')]);
    const { default: library } = await import(pathToFileURL(path.join(ctx.projectDir, 'src/services/lib/local-python-program.cjs')).href);
    return library.createLocalPythonProgram({
      id: 'anime-denoise', configPath: 'anime-denoise.json', sourceDir: 'src/vendor/gpt-anime-denoise',
      files: ['anime_denoise_node.py', 'denoise.py', 'denoise_app.py', 'app/index.html', 'app/icon.ico', 'requirements.txt'],
      script: 'anime_denoise_node.py', requirements: 'requirements.txt',
      dependenciesMessage: '正在安装 PyTorch、spandrel、NumPy 与 Pillow',
      notReadyMessage: '图片去噪引擎尚未就绪，请先完成安装',
      installArgs: config => ['install', '--directory', config.installDir],
      validateArgs: config => ['validate', '--directory', config.installDir],
      installResult: value => {
        if (value?.ok !== true || typeof value.device !== 'string') throw new Error('安装校验结果不完整');
        return { device: value.device, deviceLabel: value.deviceLabel || value.device, models: value.models };
      },
      validateResult: value => { if (value?.ok !== true) throw new Error('程序校验失败，请重新安装'); },
      readyMessage: value => `图片去噪引擎已就绪（${value.deviceLabel || value.device || '本地'}）`,
    });
  })().catch(error => { programPromise = null; throw error; });
  return programPromise;
}

async function requireReady(ctx) {
  const instance = await program(ctx);
  if ((await instance.status({}, ctx)).status !== 'ready') throw new Error('图片去噪引擎尚未就绪，请先完成安装');
  return instance;
}

async function status(input, ctx) { return (await program(ctx)).status(input, ctx); }
async function install(input, ctx) { return (await program(ctx)).install(input, ctx); }

async function denoise(input, ctx) {
  const image = typeof input?.image === 'string' ? input.image : '';
  if (!image.startsWith('data:image/')) throw new Error('image 必须是 data:image/...;base64,... 形式的 dataURL');
  if (image.length > 64 * 1024 * 1024) throw new Error('图片超过 48 MB 上限，请先缩小');
  const params = input?.params || {};
  let down = params.down ?? 60;
  let l0 = params.l0 ?? 0.001;
  if (typeof down !== 'number' || !Number.isFinite(down) || down < 0.05 || down > 100) throw new Error('down 必须是 1-100 的百分比');
  if (down > 1.0) down = down / 100;  // 百分比换算为比例
  if (typeof l0 !== 'number' || !Number.isFinite(l0) || l0 < 0 || l0 > 0.05) throw new Error('l0 必须在 0-0.05 之间');
  const instance = await requireReady(ctx);
  return instance.runReady(ctx, async ({ config, paths, run, parseResult }) => {
    const value = parseResult(await run(paths.python,
      [paths.script, 'denoise', '--directory', config.installDir],
      { input: { image, params: { down, l0 } }, timeout: 900000 }));
    if (value?.ok !== true || typeof value.image !== 'string' || !value.image.startsWith('data:image/png;base64,')) {
      throw new Error(typeof value?.error === 'string' && value.error ? value.error : '去噪失败：Python 未返回有效结果');
    }
    return { image: value.image, width: value.width || 0, height: value.height || 0, bytes: value.bytes || 0, elapsed: value.elapsed || 0 };
  });
}

const EDITOR_PORT = 7865;
const INFO_TIMEOUT = 1500;

async function fetchInfo(url, timeoutMs = INFO_TIMEOUT) {
  try {
    const response = await fetch(`${url.replace(/\/$/, '')}/api/info`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) return null;
    const info = await response.json();
    return info && typeof info === 'object' ? info : null;
  } catch { return null; }
}

async function expectedVersion(installDir) {
  const [{ createHash }, path, fs] = await Promise.all([import('node:crypto'), import('node:path'), import('node:fs/promises')]);
  const hash = createHash('sha1');
  for (const name of ['denoise_app.py', 'denoise.py']) {
    hash.update(await fs.readFile(path.join(installDir, name)));
  }
  return hash.digest('hex').slice(0, 12);
}

async function startEditor(input, ctx) {
  const instance = await requireReady(ctx);
  const current = await instance.status({}, ctx);
  const installDir = current.installDir;
  if (!installDir) throw new Error('安装记录缺少安装目录，请重新安装');
  const [{ pathToFileURL }, path, { spawn }] = await Promise.all([import('node:url'), import('node:path'), import('node:child_process')]);
  const denoiseApp = path.join(installDir, 'denoise_app.py');
  const venvPython = path.join(installDir, 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  const wanted = await expectedVersion(installDir);
  const fallbackUrl = `http://127.0.0.1:${EDITOR_PORT}`;

  const found = await fetchInfo(fallbackUrl);
  if (found && found.app === 'anime-denoise' && found.version === wanted) {
    return { running: true, url: fallbackUrl, device: found.device || '', version: found.version, pid: found.pid || 0, resumed: true };
  }

  // spawn detached（host 退出后编辑器仍在，画布下次打开直接复用）
  const child = spawn(venvPython, [denoiseApp, '--no-browser'], {
    detached: true, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1' },
  });
  child.unref();
  let stderrTail = '';
  child.stderr.on('data', chunk => { stderrTail = (stderrTail + chunk.toString('utf8')).slice(-4000); });
  let printedUrl = null;
  child.stdout.on('data', chunk => {
    for (const line of chunk.toString('utf8').split(/\r?\n/)) {
      const match = line.match(/running at (http:\/\/127\.0\.0\.1:\d+)\/?/i);
      if (match) printedUrl = match[1];
    }
  });
  const closed = new Promise(resolve => child.on('close', () => resolve(true)));

  const deadline = Date.now() + (input?.timeoutMs || 60000);
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 400));
    for (const url of [printedUrl, fallbackUrl].filter(Boolean)) {
      const info = await fetchInfo(url, 1000);
      if (info && info.app === 'anime-denoise' && info.version === wanted) {
        return { running: true, url, device: info.device || '', version: info.version, pid: info.pid || child.pid || 0, resumed: false };
      }
    }
    if (printedUrl === null && await Promise.race([closed, new Promise(resolve => setTimeout(() => resolve(false), 0))])) {
      // 同版本已在运行（子进程按设计直接退出）或端口被占：再探一次固定端口
      const last = await fetchInfo(fallbackUrl, 2000);
      if (last && last.app === 'anime-denoise' && last.version === wanted) {
        return { running: true, url: fallbackUrl, device: last.device || '', version: last.version, pid: last.pid || 0, resumed: true };
      }
      throw new Error(stderrTail.trim() || '图片去噪编辑器启动失败（7865 端口可能被其他程序占用）');
    }
  }
  throw new Error(stderrTail.trim() || '图片去噪编辑器启动超时，请重试或直接在终端运行 denoise_app.py');
}

export default {
  anime_denoise_status: status,
  anime_denoise_install: install,
  anime_denoise_denoise: denoise,
  anime_denoise_server_start: startEditor,
};
