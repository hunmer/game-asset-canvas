// 扩展名用于兼容浏览器对 md/txt 返回空 MIME 或 application/octet-stream。
export const ASSET_UPLOAD_ACCEPT = {
  'image/*': [],
  'text/plain': ['.txt'],
  'text/markdown': ['.md'],
};

export function getAssetType(asset) {
  if (asset?.type === 'text' || asset?.type === 'image') return asset.type;
  if ([asset?.name, asset?.url].some((value) => /\.(md|txt)(?:[?#]|$)/i.test(value || ''))) return 'text';
  if (/^text\/(plain|markdown)(?:;|$)/i.test(asset?.mimeType || '')) return 'text';
  return 'image';
}

export function getAssetText(asset) {
  if (typeof asset?.text === 'string') return asset.text;
  return typeof asset?.content === 'string' ? asset.content : '';
}

// ---- 文件系统名消毒（「打开文件夹位置」把分类名/资产名落到宿主机目录）----
// 剔除路径分隔符、Windows 保留字符与控制字符；去首尾空白与点（尾点/空格在 Windows 非法，首点会变隐藏文件）；
// 按 UTF-8 字节数截断（macOS 单文件名分量上限 255 字节，中文 3 字节/字），避免超长被系统拒绝。
const ILLEGAL_FS_CHARS = /[/\\:*?"<>|\u0000-\u001f]/g;
const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();
function truncateUtf8Bytes(name, maxBytes) {
  const bytes = utf8Encoder.encode(name);
  if (bytes.length <= maxBytes) return name;
  let cut = maxBytes;
  // 回退到多字节字符边界，避免切出乱码
  while (cut > 0 && (bytes[cut] & 0xc0) === 0x80) cut--;
  return utf8Decoder.decode(bytes.subarray(0, cut));
}
export function sanitizeFsName(name, maxBytes = 180) {
  const cleaned = String(name ?? '')
    .replace(ILLEGAL_FS_CHARS, '_')
    .trim()
    .replace(/^[.\s]+/, '')
    .replace(/[.\s]+$/, '');
  if (!cleaned) return '';
  return truncateUtf8Bytes(cleaned, maxBytes);
}
