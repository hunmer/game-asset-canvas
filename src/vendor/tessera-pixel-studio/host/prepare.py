"""Install / validate helper for the local Tessera Pixel Studio (game-asset-canvas host).

Upstream app is the Hugging Face Space ``thejagstudio/tessera-pixel-studio`` (CC BY-NC 4.0).
This helper adds only the local-install plumbing required by the game-asset-canvas
"local python program" service contract (src/services/lib/local-python-program.cjs):

    python host/prepare.py install  --directory <installDir>
        - downloads the tessera-small-fp16.pt checkpoint into <installDir>/model/
          (resume-capable plain HTTP; honors HF_ENDPOINT / TESSERA_MODEL_REPO)
        - pre-caches the CLIP text encoder + tokenizer into the local Hugging Face
          cache, so starting the studio server later never needs the network
          (app.py would otherwise download ~600MB on first launch)
    python host/prepare.py validate --directory <installDir>
        - stdlib-only fast check that the checkpoint exists and is plausibly sized

While working, the install path emits JSON progress events ({"stage", "message",
"progress"}) on stdout and finishes with a single JSON result line shaped
{"result": {...}} (the host's parseResult only accepts that wrapper). Errors go
to stderr with a non-zero exit code so the host surfaces the message. All third-party
progress output (tqdm, pip) goes to stderr, keeping stdout parseable. The validate
path deliberately imports nothing beyond the stdlib — it runs on every status poll.
"""

from __future__ import annotations

import json
import os
import sys
import time
import urllib.request
from pathlib import Path

MODEL_REPO = os.environ.get("TESSERA_MODEL_REPO", "thejagstudio/tessera-small")
MODEL_FILE = "tessera-small-fp16.pt"
MIN_MODEL_BYTES = 50 * 1024 * 1024  # 实际约 91MB，留余量容忍上游微调
TEXT_ENCODER = os.environ.get("TESSERA_TEXT_ENCODER", "openai/clip-vit-base-patch32")
HF_BASE = os.environ.get("HF_ENDPOINT", "https://huggingface.co").rstrip("/")
MODEL_URL = f"{HF_BASE}/{MODEL_REPO}/resolve/main/{MODEL_FILE}"
DOWNLOAD_ATTEMPTS = 6


def emit(message: str, progress=None) -> None:
    event = {"stage": "install", "message": message}
    if progress is not None:
        event["progress"] = round(progress, 2)
    print(json.dumps(event, ensure_ascii=False), flush=True)


def fail(message: str) -> None:
    # 错误走 stderr + 非零退出码：宿主 runProcess 以 stderr 尾部作为错误文案上报。
    print(message, file=sys.stderr, flush=True)
    raise SystemExit(1)


def model_path(directory: Path) -> Path:
    return directory / "model" / MODEL_FILE


def head_size(url: str) -> int:
    try:
        request = urllib.request.Request(url, method="HEAD")
        with urllib.request.urlopen(request, timeout=30) as resp:
            return int(resp.headers.get("Content-Length") or 0)
    except Exception:
        return 0


def download_model(target: Path) -> int:
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists() and target.stat().st_size >= MIN_MODEL_BYTES:
        size = target.stat().st_size
        emit(f"模型已存在（{size / 1048576:.1f} MB），跳过下载", 94)
        return size

    total = head_size(MODEL_URL)
    hint = f"（约 {total / 1048576:.0f} MB）" if total else ""
    emit(f"正在下载 Tessera 模型 {MODEL_REPO}/{MODEL_FILE}{hint}，支持断点续传", 4)

    part = target.with_name(target.name + ".part")
    have = 0
    try:
        for _ in range(DOWNLOAD_ATTEMPTS):
            have = part.stat().st_size if part.exists() else 0
            headers = {"User-Agent": "game-asset-canvas-tessera-install/1.0"}
            if have:
                headers["Range"] = f"bytes={have}-"
            request = urllib.request.Request(MODEL_URL, headers=headers)
            with urllib.request.urlopen(request, timeout=60) as resp:
                status = getattr(resp, "status", 200)
                if status == 206 and have:
                    pass  # 服务端支持续传，从 have 继续
                elif have:
                    have = 0  # 服务端忽略 Range，整段重下
                length = int(resp.headers.get("Content-Length") or 0)
                if status == 206:
                    content_range = resp.headers.get("Content-Range") or ""
                    if "/" in content_range:
                        try:
                            length = int(content_range.rsplit("/", 1)[-1])
                        except ValueError:
                            length = length + have
                if length:
                    total = length
                mode = "ab" if have and status == 206 else "wb"
                last_emit = 0.0
                with open(part, mode) as fh:
                    while True:
                        chunk = resp.read(1024 * 1024)
                        if not chunk:
                            break
                        fh.write(chunk)
                        have += len(chunk)
                        now = time.monotonic()
                        if total and now - last_emit >= 0.9:
                            last_emit = now
                            emit(f"模型下载中 {have / 1048576:.1f} / {total / 1048576:.1f} MB",
                                 4 + 90 * have / total)
                if not total or have >= total:
                    break
            time.sleep(2)  # 尺寸不符（网络截断）：按已有字节续传重试
        else:
            fail("模型下载多次失败，请检查网络后重试（受限网络可在宿主环境设置 HF_ENDPOINT=https://hf-mirror.com）")
        if have < MIN_MODEL_BYTES:
            fail(f"模型文件不完整（{have} 字节），请重试")
    except SystemExit:
        raise
    except Exception as err:  # noqa: BLE001 - 上报原始网络/磁盘错误
        part.unlink(missing_ok=True)
        fail(f"模型下载失败：{err}")
    part.replace(target)
    return have


def cache_text_encoder() -> None:
    from transformers import AutoTokenizer, CLIPTextModel

    emit(f"正在预下载 CLIP 文本编码器 {TEXT_ENCODER}（约 600MB，仅首次）", 95)
    AutoTokenizer.from_pretrained(TEXT_ENCODER)
    emit("tokenizer 已缓存", 97)
    CLIPTextModel.from_pretrained(TEXT_ENCODER)
    emit("CLIP 文本编码器已缓存（后续启动离线可用）", 99)


def cmd_install(directory: Path) -> None:
    size = download_model(model_path(directory))
    cache_text_encoder()
    # 宿主协议：进度事件用 emit()（{"stage","message","progress"}）；最终结果行必须是
    # 顶层 {"result": {...}}（parseResult 只认该包装），不能用 emit 包裹。
    print(json.dumps({"result": {"modelPath": str(model_path(directory)), "modelBytes": size}}, ensure_ascii=False), flush=True)


def cmd_validate(directory: Path) -> None:
    target = model_path(directory)
    if not target.is_file():
        fail(f"模型不存在：{target}")
    size = target.stat().st_size
    if size < MIN_MODEL_BYTES:
        fail(f"模型大小异常（{size} 字节），请重新安装")
    print(json.dumps({"result": {"modelBytes": size}}, ensure_ascii=False), flush=True)


def main() -> None:
    args = sys.argv[1:]
    command = args[0] if args else ""
    directory = Path()
    i = 1
    while i < len(args):
        if args[i] == "--directory" and i + 1 < len(args):
            directory = Path(args[i + 1]).expanduser().resolve()
            i += 2
        else:
            i += 1
    if command == "install" and str(directory) not in ("", "/"):
        cmd_install(directory)
    elif command == "validate" and str(directory) not in ("", "/"):
        cmd_validate(directory)
    else:
        fail(f"用法: host/prepare.py install|validate --directory <安装目录>（收到: {sys.argv[1:]}）")


if __name__ == "__main__":
    main()
