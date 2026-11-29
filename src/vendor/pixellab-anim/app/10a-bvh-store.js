/* ===== app/10a-bvh-store.js · BVH 动捕商店 · 拼接片段：由 build.cjs 按文件名顺序拼入同一 IIFE，不可独立运行 =====
 * 功能：浏览两个 GitHub 动捕仓库的动作索引（万代南梦宫 Bandai-Namco-Research-Motiondataset / CMU cmu-mocap），
 *       按需 fetch 单个 BVH（raw.githubusercontent.com，CORS 允许 *），在浏览器内转换为模板 18 关节 8 方向动作，
 *       注册到通用动作列表（category "Mocap"），生成缩略图并持久化到 IndexedDB（重开时重转换恢复）。
 * 数据：window.__BVH_STORE（build.cjs 注入 store-index.json；gen-store-index.mjs 生成，仅路径+大小+描述，不含动作数据）。
 *       索引缺失时入口按钮保持隐藏（优雅降级）。
 * 持久化：IndexedDB pixellab-anim-bvhstore/motions（keyPath id，存 BVH 原文+缩略图+meta）；不可用时静默降级为内存态。
 * 依赖（IIFE 内提升）：jointsToFlat(10-import)、escapeHtml(09-list)、buildTabs/buildList(09-list)、
 *       loadAnim/getAnim(05-player)、MODELS_DATA/LABELS(00-context)、DIRECTIONS(07-ui-constants)、T()(06-i18n)、
 *       batchActive(13-export，置 true 抑制 notifySelection 误报)、window.__captureThumb(14-boot)。
 */

  // ---------- 商店状态 ----------
  var storeActiveSrc = "bandai";
  var storeQuery = "";
  var storeExpandedGroups = {}; // 组 key → 展开
  var storeImportedIds = {};    // 已导入（IndexedDB 同步镜像）的 motion id
  var storeFetching = {};       // id → 获取中
  var storeErr = {};            // id → 错误消息
  var storePendingAnim = null;  // URL 指定的 store: 动作在 boot 时尚未恢复，登记待恢复
  var storeCache = {};          // srcId → {groups:[{key,name,entries}], entries:[], byId:{}}

  function storeSrcById(srcId) {
    var s = window.__BVH_STORE && window.__BVH_STORE.sources;
    if (!s) return null;
    for (var i = 0; i < s.length; i++) if (s[i].id === srcId) return s[i];
    return null;
  }

  // ---------- 小工具 ----------
  function bCap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function bTrunc(s, n) {
    s = String(s || "");
    return s.length > n ? s.slice(0, Math.max(1, n - 1)) + "…" : s;
  }

  // ---------- 语言感知条目（lang 为 06-i18n 的 IIFE 级共享变量，13-export 的 lang-btn 切换） ----------
  // 条目在 storeBuild 时同时生成中英两个字段（labelEn/labelZh/subEn/subZh/descEn/descZh），
  // 渲染时按当前语言取用；CMU 中文来自索引（gen-store-index.mjs 注入 store-zh.json 翻译表）。
  function storeLangZh() { return lang === "zh"; }
  function storePick(o, base) {
    return o[base + (storeLangZh() ? "Zh" : "En")] || o[base + "En"] || o[base] || "";
  }

  // 万代南梦宫数据集词汇中文对照（内容/风格；label/group 渲染用，切换语言无需重建索引）
  var B_CONTENTS_ZH = {
    "bow": "鞠躬", "bye": "挥手告别", "byebye": "双手挥别", "call": "呼唤示意", "dance-long": "长舞段",
    "dance-short": "短舞段", "dash": "冲刺", "guide": "引导指引", "kick": "踢腿", "punch": "出拳",
    "raise-up-both-hands": "双手举起", "raise-up-left-hand": "举左手", "raise-up-right-hand": "举右手",
    "respond": "回应示意", "run": "奔跑", "slash": "挥砍", "walk": "行走", "walk-back": "后退走",
    "walk-left": "向左移步", "walk-right": "向右移步", "walk-turn-left": "左转行走", "walk-turn-right": "右转行走",
    "wave-both-hands": "双手挥动", "wave-left-hand": "挥动左手", "wave-right-hand": "挥动右手"
  };
  var B_STYLES_ZH = {
    "active": "活力", "angry": "愤怒", "childish": "孩子气", "chimpira": "小混混", "elderly": "老态",
    "exhausted": "精疲力尽", "feminine": "女性化", "giant": "巨人", "happy": "开心", "masculine": "男子气概",
    "masculinity": "阳刚", "musical": "音乐律动", "normal": "普通", "not-confident": "不自信", "old": "年老",
    "proud": "高傲", "sad": "悲伤", "tired": "疲惫", "youthful": "朝气"
  };

  // ---------- 索引 → 可渲染条目（懒构建缓存；中英双语字段，渲染时按语言取用） ----------
  function storeBuild(src) {
    var groups = [], entries = [], byId = {};
    var rawBase = "https://raw.githubusercontent.com/" + src.repo + "/" + src.branch + "/";
    var i, j;
    if (src.id === "bandai") {
      for (i = 0; i < src.groups.length; i++) {
        var g = src.groups[i];
        var gkey = g.ds + "|" + g.c + "|" + g.s;
        var cEn = g.c.replace(/-/g, " ");
        var cZh = B_CONTENTS_ZH[g.c] || cEn;
        var sZh = B_STYLES_ZH[g.s] || g.s;
        var gEntries = [];
        for (j = 0; j < g.f.length; j++) {
          var v = g.f[j][0], size = g.f[j][1];
          var stem = "dataset-" + g.ds + "_" + g.c + "_" + g.s + "_" + v;
          var path = "dataset/Bandai-Namco-Research-Motiondataset-" + g.ds + "/data/" + stem + ".bvh";
          var e = {
            id: "store:bandai:" + stem, srcId: "bandai", path: path, size: size,
            labelEn: bCap(cEn) + " (" + g.s + " " + v + ")",
            labelZh: cZh + "（" + sZh + " " + v + "）",
            subEn: "DS" + g.ds + " · " + cEn + " · " + g.s + " · #" + v,
            subZh: "DS" + g.ds + " · " + cZh + " · " + sZh + " · #" + v,
            descEn: "Bandai Namco Motiondataset DS" + g.ds + " · " + cEn + " · " + g.s + " · variant " + v,
            descZh: "万代南梦宫动作数据集 DS" + g.ds + " · " + cZh + " · " + sZh + " · 变体 " + v,
            groupKey: "BandaiNamco", raw: rawBase + path
          };
          gEntries.push(e); entries.push(e); byId[e.id] = e;
        }
        groups.push({ key: gkey, nameEn: "DS" + g.ds + " · " + cEn + " · " + g.s, nameZh: "DS" + g.ds + " · " + cZh + " · " + sZh, entries: gEntries });
      }
    } else if (src.id === "cmu") {
      for (i = 0; i < src.groups.length; i++) {
        var g2 = src.groups[i];
        var gkey2 = g2.sub;
        var nameEn2 = g2.name;
        var nameZh2 = g2.nz || g2.name;
        var gEntries2 = [];
        for (j = 0; j < g2.f.length; j++) {
          var stem2 = g2.f[j][0], size2 = g2.f[j][1], desc = g2.f[j][2] || "";
          var descZh2 = g2.f[j][3] || desc; // 索引带中文用中文，否则回退英文
          var hasZh = descZh2 && descZh2 !== desc;
          var path2 = "data/" + g2.sub + "/" + stem2 + ".bvh";
          var shortEn = (desc && desc !== "Unknown") ? bTrunc(desc, 44) : "";
          var shortZh = hasZh && descZh2 !== "Unknown" ? bTrunc(descZh2, 24) : shortEn;
          var e2 = {
            id: "store:cmu:" + stem2, srcId: "cmu", path: path2, size: size2,
            labelEn: (stem2 + " " + shortEn).trim(),
            labelZh: (stem2 + " " + (shortZh || shortEn)).trim(),
            subEn: desc ? bTrunc(desc, 70) : "—",
            subZh: hasZh ? bTrunc(descZh2, 40) : (desc ? bTrunc(desc, 70) : "—"),
            descEn: "CMU mocap · Subject " + g2.sub + " (" + nameEn2 + ")" + (desc ? " · " + desc : ""),
            descZh: "CMU 动作捕捉 · 受试者 " + g2.sub + "（" + nameZh2 + "）" + (hasZh ? " · " + descZh2 : (desc ? " · " + desc : "")),
            groupKey: "CMU", raw: rawBase + path2
          };
          gEntries2.push(e2); entries.push(e2); byId[e2.id] = e2;
        }
        groups.push({ key: gkey2, nameEn: "S" + g2.sub + " · " + nameEn2, nameZh: "S" + g2.sub + " · " + nameZh2, entries: gEntries2 });
      }
    }
    return { groups: groups, entries: entries, byId: byId };
  }
  function storeData(srcId) {
    var src = storeSrcById(srcId);
    if (!src) return null;
    if (!storeCache[srcId]) storeCache[srcId] = storeBuild(src);
    return storeCache[srcId];
  }

  // ---------- BVH → 模板动作转换（import-bvh.mjs 的浏览器移植版，b 前缀避免与 01-math 冲突） ----------
  var B_DEG = Math.PI / 180;
  var B_TARGET_FPS = 8, B_MAX_FRAMES = 48;
  var B_DIRS = [["south", 0], ["south-east", 45], ["east", 90], ["north-east", 135],
    ["north", 180], ["north-west", 225], ["west", 270], ["south-west", 315]];
  var B_HEAD_LABELS = ["NOSE", "RIGHT EYE", "LEFT EYE", "RIGHT EAR", "LEFT EAR"];

  function bSub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
  function bAdd(a, b) { return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }; }
  function bMul(a, s) { return { x: a.x * s, y: a.y * s, z: a.z * s }; }
  function bMid(a, b) { return bMul(bAdd(a, b), 0.5); }
  function bLen(v) { return Math.hypot(v.x, v.y, v.z); }
  function bm3Id() { return [1, 0, 0, 0, 1, 0, 0, 0, 1]; }
  function bm3Mul(a, b) {
    var o = new Array(9);
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
      o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    }
    return o;
  }
  function bm3Rx(rad) { var c = Math.cos(rad), s = Math.sin(rad); return [1, 0, 0, 0, c, -s, 0, s, c]; }
  function bm3Ry(rad) { var c = Math.cos(rad), s = Math.sin(rad); return [c, 0, s, 0, 1, 0, -s, 0, c]; }
  function bm3Rz(rad) { var c = Math.cos(rad), s = Math.sin(rad); return [c, -s, 0, s, c, 0, 0, 0, 1]; }
  function bm3Vec(m, v) {
    return {
      x: m[0] * v.x + m[1] * v.y + m[2] * v.z,
      y: m[3] * v.x + m[4] * v.y + m[5] * v.z,
      z: m[6] * v.x + m[7] * v.y + m[8] * v.z
    };
  }
  function bm3T(m) { return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]; }

  function bParseBVH(text) {
    var lines = text.split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) { lines[i] = lines[i].trim(); }
    lines = lines.filter(Boolean);
    var idx = 0, nodes = [], stack = [], channelOffset = 0;
    while (idx < lines.length && lines[idx] !== "MOTION") {
      var line = lines[idx++];
      if (/^(ROOT|JOINT)\s+/.test(line)) {
        var node = {
          name: line.split(/\s+/)[1],
          parent: stack.length ? stack[stack.length - 1] : null,
          offset: { x: 0, y: 0, z: 0 }, channels: [], chStart: channelOffset, isEnd: false
        };
        nodes.push(node); stack.push(node);
      } else if (line.indexOf("End Site") === 0) {
        var en = {
          name: (stack.length ? stack[stack.length - 1].name : "root") + "_End",
          parent: stack.length ? stack[stack.length - 1] : null,
          offset: { x: 0, y: 0, z: 0 }, channels: [], chStart: channelOffset, isEnd: true
        };
        nodes.push(en); stack.push(en);
      } else if (line.indexOf("OFFSET") === 0) {
        var p = line.split(/\s+/).slice(1).map(Number);
        if (stack.length) stack[stack.length - 1].offset = { x: p[0], y: p[1], z: p[2] };
      } else if (line.indexOf("CHANNELS") === 0) {
        var parts = line.split(/\s+/);
        var n = parseInt(parts[1], 10);
        if (stack.length) {
          stack[stack.length - 1].channels = parts.slice(2, 2 + n);
          stack[stack.length - 1].chStart = channelOffset;
        }
        channelOffset += n;
      } else if (line === "}") {
        stack.pop();
      }
    }
    idx++; // skip MOTION
    var frameCount = 0, frameTime = 1 / 30;
    while (idx < lines.length && (/^Frames:/i.test(lines[idx]) || /^Frame Time:/i.test(lines[idx]))) {
      if (/^Frames:/i.test(lines[idx])) frameCount = parseInt(lines[idx].split(/:\s*/)[1], 10);
      if (/^Frame Time:/i.test(lines[idx])) frameTime = parseFloat(lines[idx].split(/:\s*/)[1]);
      idx++;
    }
    var frames = [];
    for (; idx < lines.length; idx++) {
      var vals = lines[idx].split(/\s+/).map(Number);
      if (vals.length >= channelOffset) frames.push(vals);
    }
    return { nodes: nodes, frameCount: frames.length, frameTime: frameTime, frames: frames };
  }

  function bEvalFrame(nodes, vals) {
    var worldPos = new Map(), worldRot = new Map();
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var lx = n.offset.x, ly = n.offset.y, lz = n.offset.z;
      var r = bm3Id();
      for (var c = 0; c < n.channels.length; c++) {
        var ch = n.channels[c], v = vals[n.chStart + c];
        if (ch === "Xposition") lx = v;
        else if (ch === "Yposition") ly = v;
        else if (ch === "Zposition") lz = v;
        else if (ch === "Xrotation") r = bm3Mul(r, bm3Rx(v * B_DEG));
        else if (ch === "Yrotation") r = bm3Mul(r, bm3Ry(v * B_DEG));
        else if (ch === "Zrotation") r = bm3Mul(r, bm3Rz(v * B_DEG));
      }
      if (!n.parent) {
        worldPos.set(n.name, { x: lx, y: ly, z: lz });
        worldRot.set(n.name, r);
      } else {
        var pPos = worldPos.get(n.parent.name), pRot = worldRot.get(n.parent.name);
        if (pPos === undefined || pRot === undefined) continue; // 父未求值（异常骨架容错）
        worldPos.set(n.name, bAdd(pPos, bm3Vec(pRot, { x: lx, y: ly, z: lz })));
        worldRot.set(n.name, bm3Mul(pRot, r));
      }
    }
    return { worldPos: worldPos, worldRot: worldRot };
  }

  function bFindJoint(nodes, patterns) {
    for (var i = 0; i < patterns.length; i++) {
      for (var j = 0; j < nodes.length; j++) {
        var n = nodes[j];
        if (!n.isEnd && patterns[i].test(n.name)) return n.name;
      }
    }
    return null;
  }

  function bJointTable(nodes) {
    var J = {
      hips: bFindJoint(nodes, [/^Hips$/i, /Hips$/i, /Pelvis/i]),
      neck: bFindJoint(nodes, [/^Neck$/i, /Neck$/i]),
      head: bFindJoint(nodes, [/^Head$/i, /Head$/i]),
      lShoulder: bFindJoint(nodes, [/^UpperArm_L$/i, /LeftArm$/i, /^LeftUpperArm$/i, /Arm_L$/i]),
      lElbow: bFindJoint(nodes, [/^LowerArm_L$/i, /LeftForeArm$/i, /^LeftLowerArm$/i, /ForeArm_L$/i]),
      lHand: bFindJoint(nodes, [/^Hand_L$/i, /LeftHand$/i]),
      rShoulder: bFindJoint(nodes, [/^UpperArm_R$/i, /RightArm$/i, /^RightUpperArm$/i, /Arm_R$/i]),
      rElbow: bFindJoint(nodes, [/^LowerArm_R$/i, /RightForeArm$/i, /^RightLowerArm$/i, /ForeArm_R$/i]),
      rHand: bFindJoint(nodes, [/^Hand_R$/i, /RightHand$/i]),
      lHip: bFindJoint(nodes, [/^UpperLeg_L$/i, /LeftUpLeg$/i, /^LeftUpperLeg$/i, /Thigh_L$/i]),
      lKnee: bFindJoint(nodes, [/^LowerLeg_L$/i, /LeftLeg$/i, /^LeftLowerLeg$/i, /Shin_L$/i]),
      lFoot: bFindJoint(nodes, [/^Foot_L$/i, /LeftFoot$/i]),
      rHip: bFindJoint(nodes, [/^UpperLeg_R$/i, /RightUpLeg$/i, /^RightUpperLeg$/i, /Thigh_R$/i]),
      rKnee: bFindJoint(nodes, [/^LowerLeg_R$/i, /RightLeg$/i, /^RightLowerLeg$/i, /Shin_R$/i]),
      rFoot: bFindJoint(nodes, [/^Foot_R$/i, /RightFoot$/i]),
      toesL: bFindJoint(nodes, [/^Toes_L$/i, /LeftToeBase$/i])
    };
    var missing = [];
    for (var k in J) if (k !== "toesL" && !J[k]) missing.push(k);
    if (missing.length) {
      throw new Error("BVH joints unmapped: " + missing.join(",") +
        " — skeleton: " + nodes.map(function (n) { return n.name; }).join(","));
    }
    return J;
  }

  function bRotY(arr, degAng) {
    if (!degAng) return arr;
    var r = degAng * B_DEG, c = Math.cos(r), s = Math.sin(r);
    return arr.map(function (j) {
      return { x: j.x * c + j.z * s, y: j.y, z: -j.x * s + j.z * c, label: j.label };
    });
  }

  // bConvertBVH(text) → {anims: {dir → {t,r,f}}, stats:{srcFrames,srcFps,outFrames,scale}}
  // 抛错：解析失败 / 关节映射失败 / 骨架退化。基准 rest 取 mannequin walking|south 的 r（缺失回退任一）。
  // 输出为原地动作：每帧髋中心水平锚定到目标髋位置（模型大小与位置固定），竖直运动量保留。
  function bConvertBVH(text) {
    var bvh = bParseBVH(text);
    if (!bvh.frames.length) throw new Error("empty MOTION section");
    var J = bJointTable(bvh.nodes);
    var an = MODELS_DATA.mannequin.anims;
    var base = an["walking|south"] || null;
    if (!base) { for (var k0 in an) { base = an[k0]; break; } }
    if (!base) throw new Error("no base anim for rest skeleton");
    var rest = [];
    for (var i = 0; i < LABELS.length; i++) {
      rest.push({ label: LABELS[i], x: base.r[i * 3], y: base.r[i * 3 + 1], z: base.r[i * 3 + 2] });
    }
    var restMap = {};
    for (var i2 = 0; i2 < rest.length; i2++) restMap[rest[i2].label] = rest[i2];
    var targetHipC = bMid(restMap["LEFT HIP"], restMap["RIGHT HIP"]);
    var headOffsets = {};
    for (var h = 0; h < B_HEAD_LABELS.length; h++) headOffsets[B_HEAD_LABELS[h]] = bSub(restMap[B_HEAD_LABELS[h]], restMap.NECK);
    // ---------- 目标骨架骨段长度（骨骼级 retarget） ----------
    // 不做「整身等比缩放」：源人形与 mannequin 比例不同（mannequin 躯干/腿≈1.25，真人≈0.63），
    // 腿长缩放会把躯干压矮（头低垂、身形缩水、相机取景过近占满舞台）。改为每根骨骼沿
    // 「对齐后的源方向」取目标骨长重建关节——身体比例与官方动作完全一致，舞台占位一致。
    function bBoneLen(a, b) { return bLen(bSub(a, b)); }
    var T_HIPHALF = bBoneLen(restMap["LEFT HIP"], restMap["RIGHT HIP"]) / 2;
    var T_TORSO = bBoneLen(restMap.NECK, targetHipC);
    var T_THIGH = { L: bBoneLen(restMap["LEFT KNEE"], restMap["LEFT HIP"]), R: bBoneLen(restMap["RIGHT KNEE"], restMap["RIGHT HIP"]) };
    var T_SHIN = { L: bBoneLen(restMap["LEFT LEG"], restMap["LEFT KNEE"]), R: bBoneLen(restMap["RIGHT LEG"], restMap["RIGHT KNEE"]) };
    var T_SHO = { L: bBoneLen(restMap["LEFT SHOULDER"], restMap.NECK), R: bBoneLen(restMap["RIGHT SHOULDER"], restMap.NECK) };
    var T_UARM = { L: bBoneLen(restMap["LEFT ELBOW"], restMap["LEFT SHOULDER"]), R: bBoneLen(restMap["RIGHT ELBOW"], restMap["RIGHT SHOULDER"]) };
    var T_FARM = { L: bBoneLen(restMap["LEFT ARM"], restMap["LEFT ELBOW"]), R: bBoneLen(restMap["RIGHT ARM"], restMap["RIGHT ELBOW"]) };
    var targetLeg = (T_THIGH.L + T_SHIN.L + T_THIGH.R + T_SHIN.R) / 2; // 仅用于退化校验

    // 第 0 帧：水平朝向对齐（south=+z）、初始髋位、身高比（竖直运动量缩放）
    var f0 = bEvalFrame(bvh.nodes, bvh.frames[0]);
    function p0(k) { return f0.worldPos.get(J[k]); }
    var srcLeg = (
      bLen(bSub(p0("lHip"), p0("lKnee"))) + bLen(bSub(p0("lKnee"), p0("lFoot"))) +
      bLen(bSub(p0("rHip"), p0("rKnee"))) + bLen(bSub(p0("rKnee"), p0("rFoot")))
    ) / 2;
    if (!srcLeg || !isFinite(srcLeg)) throw new Error("degenerate source skeleton");
    var hip0 = bMid(p0("lHip"), p0("rHip"));
    // 身高比：跳/蹲等竖直位移按 目标身高/源身高 缩放，与目标身体尺寸匹配
    var srcBodyH = Math.abs(p0("neck").y - (p0("lFoot").y + p0("rFoot").y) / 2);
    var tgtBodyH = Math.abs(restMap.NECK.y - (restMap["LEFT LEG"].y + restMap["RIGHT LEG"].y) / 2);
    var SCALE_H = srcBodyH > 1e-9 && isFinite(srcBodyH) ? tgtBodyH / srcBodyH : 1;
    // 角色左侧向量（左髋-右髋）对齐 +x；朝向背对 +z 时（脚尖判定）整体翻 180°
    var leftVec0 = bSub(p0("lHip"), p0("rHip"));
    var yawAlign = Math.atan2(leftVec0.z, leftVec0.x);
    var R_ALIGN = bm3Ry(yawAlign);
    var R_WORLD = R_ALIGN;
    if (J.toesL) {
      var footFwd = bm3Vec(R_ALIGN, bSub(f0.worldPos.get(J.toesL), p0("lFoot")));
      if (footFwd.z < 0) R_WORLD = bm3Mul(bm3Ry(Math.PI), R_ALIGN);
    }
    var headRot0Aligned = bm3Mul(R_WORLD, f0.worldRot.get(J.head));
    var headRot0Inv = bm3T(headRot0Aligned);

    // 均匀重采样至 ~8fps，封顶 48 帧
    var srcFps = 1 / bvh.frameTime;
    var step = Math.max(1, Math.round(srcFps / B_TARGET_FPS));
    var sampleIndices = [];
    for (var s = 0; s < bvh.frameCount; s += step) sampleIndices.push(s);
    if (sampleIndices.length > B_MAX_FRAMES) {
      var stride = (bvh.frameCount - 1) / (B_MAX_FRAMES - 1);
      sampleIndices = [];
      for (var kk = 0; kk < B_MAX_FRAMES; kk++) sampleIndices.push(Math.round(kk * stride));
    }
    // 骨骼级 retarget：父→子方向旋转对齐后归一化，取目标骨长放置子关节。
    // 水平根位移天然被「每帧从 targetHipC 重建」吸收（原地动作），竖直运动量走 bob。
    function retargetDir(child, parent) {
      var w = bm3Vec(R_WORLD, bSub(child, parent));
      var L = bLen(w);
      if (!(L > 1e-9) || !isFinite(L)) return null; // 退化方向 → 调用方以 rest 位兜底
      return { x: w.x / L, y: w.y / L, z: w.z / L };
    }
    var outFrames = [];
    for (var fi = 0; fi < sampleIndices.length; fi++) {
      var ev = bEvalFrame(bvh.nodes, bvh.frames[sampleIndices[fi]]);
      var sHipL = ev.worldPos.get(J.lHip), sHipR = ev.worldPos.get(J.rHip);
      var sNeck = ev.worldPos.get(J.neck);
      var hipF = bMid(sHipL, sHipR);
      var bob = (hipF.y - hip0.y) * SCALE_H; // 跳/蹲的竖直行程

      var dHipL = retargetDir(sHipL, hipF), dHipR = retargetDir(sHipR, hipF);
      var tHipL = dHipL ? bAdd(targetHipC, bMul(dHipL, T_HIPHALF)) : restMap["LEFT HIP"];
      var tHipR = dHipR ? bAdd(targetHipC, bMul(dHipR, T_HIPHALF)) : restMap["RIGHT HIP"];
      var dNeck = retargetDir(sNeck, hipF);
      var neckP = dNeck ? bAdd(targetHipC, bMul(dNeck, T_TORSO)) : restMap.NECK;

      function bLimb(srcChild, srcParent, tParent, len, fb) {
        var d = retargetDir(srcChild, srcParent);
        return d ? bAdd(tParent, bMul(d, len)) : fb;
      }
      var tKneeL = bLimb(ev.worldPos.get(J.lKnee), sHipL, tHipL, T_THIGH.L, restMap["LEFT KNEE"]);
      var tKneeR = bLimb(ev.worldPos.get(J.rKnee), sHipR, tHipR, T_THIGH.R, restMap["RIGHT KNEE"]);
      var tFootL = bLimb(ev.worldPos.get(J.lFoot), ev.worldPos.get(J.lKnee), tKneeL, T_SHIN.L, restMap["LEFT LEG"]);
      var tFootR = bLimb(ev.worldPos.get(J.rFoot), ev.worldPos.get(J.rKnee), tKneeR, T_SHIN.R, restMap["RIGHT LEG"]);
      var tShoL = bLimb(ev.worldPos.get(J.lShoulder), sNeck, neckP, T_SHO.L, restMap["LEFT SHOULDER"]);
      var tShoR = bLimb(ev.worldPos.get(J.rShoulder), sNeck, neckP, T_SHO.R, restMap["RIGHT SHOULDER"]);
      var tElbL = bLimb(ev.worldPos.get(J.lElbow), ev.worldPos.get(J.lShoulder), tShoL, T_UARM.L, restMap["LEFT ELBOW"]);
      var tElbR = bLimb(ev.worldPos.get(J.rElbow), ev.worldPos.get(J.rShoulder), tShoR, T_UARM.R, restMap["RIGHT ELBOW"]);
      var tHandL = bLimb(ev.worldPos.get(J.lHand), ev.worldPos.get(J.lElbow), tElbL, T_FARM.L, restMap["LEFT ARM"]);
      var tHandR = bLimb(ev.worldPos.get(J.rHand), ev.worldPos.get(J.rElbow), tElbR, T_FARM.R, restMap["RIGHT ARM"]);

      var headDelta = bm3Mul(bm3Mul(R_WORLD, ev.worldRot.get(J.head)), headRot0Inv);
      var byLabel = {
        "NECK": neckP,
        "LEFT SHOULDER": tShoL, "LEFT ELBOW": tElbL, "LEFT ARM": tHandL,
        "RIGHT SHOULDER": tShoR, "RIGHT ELBOW": tElbR, "RIGHT ARM": tHandR,
        "LEFT HIP": tHipL, "LEFT KNEE": tKneeL, "LEFT LEG": tFootL,
        "RIGHT HIP": tHipR, "RIGHT KNEE": tKneeR, "RIGHT LEG": tFootR
      };
      for (var hl = 0; hl < B_HEAD_LABELS.length; hl++) {
        var lbl = B_HEAD_LABELS[hl];
        byLabel[lbl] = bAdd(neckP, bm3Vec(headDelta, headOffsets[lbl]));
      }
      var fr = [];
      for (var ri = 0; ri < rest.length; ri++) {
        var j2 = byLabel[rest[ri].label];
        if (!j2) throw new Error("missing joint in converted frame: " + rest[ri].label);
        fr.push({ label: rest[ri].label, x: j2.x, y: j2.y + bob, z: j2.z });
      }
      outFrames.push(fr);
    }

    // 8 方向输出（jointsToFlat 复用 10-import，round 1e4）
    var anims = {};
    for (var di = 0; di < B_DIRS.length; di++) {
      var dir = B_DIRS[di][0], ang = B_DIRS[di][1];
      anims[dir] = {
        t: base.t,
        r: jointsToFlat(bRotY(rest, ang)),
        f: outFrames.map(function (fr2) { return jointsToFlat(bRotY(fr2, ang)); })
      };
    }
    return { anims: anims, stats: { srcFrames: bvh.frameCount, srcFps: srcFps, outFrames: outFrames.length, scale: SCALE_H } };
  }

  // ---------- IndexedDB 持久化（降级内存） ----------
  var storeDB = null, storeDBFailed = false;
  function storeDBOpen() {
    if (storeDB || storeDBFailed) return Promise.resolve(storeDB);
    return new Promise(function (res) {
      var rq = null;
      try {
        if (!window.indexedDB) { storeDBFailed = true; return res(null); }
        rq = window.indexedDB.open("pixellab-anim-bvhstore", 1);
      } catch (e) { storeDBFailed = true; return res(null); }
      rq.onupgradeneeded = function () {
        try { rq.result.createObjectStore("motions", { keyPath: "id" }); } catch (e2) {}
      };
      rq.onsuccess = function () { storeDB = rq.result; res(storeDB); };
      rq.onerror = function () { storeDBFailed = true; res(null); };
      rq.onblocked = function () { storeDBFailed = true; res(null); };
    });
  }
  function storeDBPut(rec) {
    return storeDBOpen().then(function (db) {
      if (!db) return false;
      return new Promise(function (res) {
        try {
          var tx = db.transaction("motions", "readwrite");
          tx.objectStore("motions").put(rec);
          tx.oncomplete = function () { res(true); };
          tx.onerror = function () { res(false); };
          tx.onabort = function () { res(false); };
        } catch (e) { res(false); }
      });
    });
  }
  function storeDBAll() {
    return storeDBOpen().then(function (db) {
      if (!db) return [];
      return new Promise(function (res) {
        try {
          var tx = db.transaction("motions", "readonly");
          var st = tx.objectStore("motions");
          if (st.getAll) {
            var rq = st.getAll();
            rq.onsuccess = function () { res(rq.result || []); };
            rq.onerror = function () { res([]); };
          } else {
            var out = [];
            var cur = st.openCursor();
            cur.onsuccess = function () {
              var c = cur.result;
              if (c) { out.push(c.value); c.continue(); } else res(out);
            };
            cur.onerror = function () { res(out); };
          }
        } catch (e) { res([]); }
      });
    });
  }
  function storeDBDelete(id) {
    return storeDBOpen().then(function (db) {
      if (!db) return false;
      return new Promise(function (res) {
        try {
          var tx = db.transaction("motions", "readwrite");
          tx.objectStore("motions").delete(id);
          tx.oncomplete = function () { res(true); };
          tx.onerror = function () { res(false); };
          tx.onabort = function () { res(false); };
        } catch (e) { res(false); }
      });
    });
  }

  // ---------- 注册到通用动作列表（mannequin 基础库 = 通用列表） ----------
  function storeRegister(id, label, groupKey, desc, anims, thumb) {
    var md = MODELS_DATA.mannequin;
    for (var i = 0; i < B_DIRS.length; i++) {
      md.anims[id + "|" + B_DIRS[i][0]] = anims[B_DIRS[i][0]];
    }
    if (thumb) md.thumbs[id] = thumb;
    var entry = { value: id, label: label, category: "Mocap", group: groupKey, description: desc };
    var idx = -1;
    for (var k = 0; k < md.meta.length; k++) if (md.meta[k].value === id) { idx = k; break; }
    if (idx >= 0) md.meta[idx] = entry; else md.meta.push(entry);
    storeImportedIds[id] = true;
    delete storeErr[id];
  }

  // ---------- 商店 UI ----------
  function storeItemState(id) {
    if (storeFetching[id]) return "fetching";
    if (storeErr[id]) return "err";
    if (storeImportedIds[id]) return "done";
    return "";
  }
  function storeItemHtml(e) {
    var st = storeItemState(e.id);
    var sizeTxt = e.size ? " · " + Math.max(1, Math.round(e.size / 1024)) + " KB" : "";
    var btnCls = "store-fetch-btn" + (st === "done" ? " done" : "") + (st === "err" ? " err" : "");
    var btnTxt = st === "fetching" ? T().storeFetching : st === "err" ? T().storeRetry :
      st === "done" ? T().storeReimport : T().storeImport;
    var dis = st === "fetching" ? " disabled" : "";
    return '<div class="store-item' + (st === "done" ? " imported" : "") + '" data-id="' + escapeHtml(e.id) + '">' +
      '<span class="info"><span class="nm">' + escapeHtml(storePick(e, "label")) + '</span>' +
      '<span class="ds">' + escapeHtml(storePick(e, "sub") || "") + escapeHtml(sizeTxt) + '</span></span>' +
      '<button type="button" class="' + btnCls + '" data-fetch="' + escapeHtml(e.id) + '" data-testid="store-fetch"' + dis + '>' +
      escapeHtml(btnTxt) + '</button></div>';
  }

  var B_SEARCH_CAP = 400;
  function storeRenderList() {
    var list = document.getElementById("store-list");
    if (!list) return;
    var d = storeData(storeActiveSrc);
    if (!d) { list.innerHTML = '<div class="store-empty">' + escapeHtml(T().storeEmpty) + '</div>'; return; }
    var html = [];
    var i, j, e;
    if (storeQuery) {
      // 中英两个字段都参与匹配：中文界面也能用英文关键词搜，反之亦然；
      // 多个关键词（空白分隔）取交集命中，"walk normal 001" 能命中 "Walk (normal 001)"
      var terms = storeQuery.split(/\s+/).filter(Boolean);
      var hits = [];
      for (i = 0; i < d.entries.length; i++) {
        e = d.entries[i];
        var hay = (e.labelEn + " " + e.subEn + " " + e.descEn + " " + e.labelZh + " " + e.subZh + " " + e.descZh).toLowerCase();
        var all = true;
        for (var ti = 0; ti < terms.length; ti++) if (hay.indexOf(terms[ti]) < 0) { all = false; break; }
        if (all) hits.push(e);
      }
      for (j = 0; j < Math.min(hits.length, B_SEARCH_CAP); j++) html.push(storeItemHtml(hits[j]));
      if (!hits.length) html.push('<div class="store-empty">' + escapeHtml(T().storeEmpty) + '</div>');
      else if (hits.length > B_SEARCH_CAP) {
        html.push('<div class="store-truncated">' + escapeHtml(T().storeTruncated.replace("{n}", String(B_SEARCH_CAP))) + '</div>');
      }
    } else {
      for (i = 0; i < d.groups.length; i++) {
        var g = d.groups[i];
        var open = !!storeExpandedGroups[g.key];
        html.push('<div class="store-group' + (open ? "" : " collapsed") + '">');
        html.push('<button type="button" class="store-group-head" data-gtoggle="' + escapeHtml(g.key) + '">' +
          '<svg class="chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6l4 4 4-4"/></svg>' +
          '<span>' + escapeHtml(storePick(g, "name")) + '</span><span class="cnt">' + g.entries.length + '</span></button>');
        html.push('<div class="store-group-body">');
        if (open) for (j = 0; j < g.entries.length; j++) html.push(storeItemHtml(g.entries[j]));
        html.push("</div></div>");
      }
    }
    list.innerHTML = html.join("");
  }

  function storeRefreshItemBtn(id) {
    var list = document.getElementById("store-list");
    if (!list) return;
    var btns = list.querySelectorAll('.store-fetch-btn[data-fetch="' + id + '"]');
    var d = storeData(storeActiveSrc);
    var e = d && d.byId[id];
    for (var i = 0; i < btns.length; i++) {
      var wrap = btns[i].parentNode;
      if (wrap && wrap.className) {
        wrap.className = "store-item" + (storeImportedIds[id] ? " imported" : "");
      }
      var fresh = e ? storeItemHtml(e) : "";
      if (fresh) {
        var tmp = document.createElement("div");
        tmp.innerHTML = fresh;
        var freshBtn = tmp.querySelector("button");
        if (freshBtn) {
          btns[i].className = freshBtn.className;
          btns[i].disabled = freshBtn.disabled;
          btns[i].textContent = freshBtn.textContent;
        }
      }
    }
  }

  function storeSetStatus(msg, isErr) {
    var el = document.getElementById("store-status");
    if (!el) return;
    el.textContent = msg || "";
    el.classList.toggle("err", !!isErr);
  }
  function updateStoreCount() {
    var src = storeSrcById(storeActiveSrc);
    var el = document.getElementById("store-count");
    if (el && src) el.textContent = src.motionCount + " " + T().storeMotionsUnit;
  }
  function updateStoreLicense() {
    var src = storeSrcById(storeActiveSrc);
    var el = document.getElementById("store-license");
    if (!el || !src) return;
    el.textContent = "";
    el.appendChild(document.createTextNode(src.label + " · " + src.license + " · "));
    var a = document.createElement("a");
    a.href = src.url; a.target = "_blank"; a.rel = "noreferrer";
    a.textContent = src.repo;
    el.appendChild(a);
    el.title = src.note || "";
  }

  function openStore() {
    var modal = document.getElementById("store-modal");
    if (!modal) return;
    modal.classList.add("show");
    updateStoreCount(); updateStoreLicense(); storeRenderList();
    storeSetStatus(T().storeOfflineHint, false);
    var si = document.getElementById("store-search");
    if (si) setTimeout(function () { try { si.focus(); } catch (e) {} }, 60);
  }
  function closeStore() {
    var modal = document.getElementById("store-modal");
    if (modal) modal.classList.remove("show");
  }

  function initStoreUI() {
    var modal = document.getElementById("store-modal");
    var list = document.getElementById("store-list");
    if (!modal || !list) return;
    var openBtn = document.getElementById("store-btn");
    var closeBtn = document.getElementById("store-close");
    var search = document.getElementById("store-search");
    var tabB = document.getElementById("store-src-bandai");
    var tabC = document.getElementById("store-src-cmu");
    if (openBtn) openBtn.addEventListener("click", openStore);
    if (closeBtn) closeBtn.addEventListener("click", closeStore);
    modal.addEventListener("click", function (ev) { if (ev.target === modal) closeStore(); });
    function pickTab(srcId) {
      storeActiveSrc = srcId;
      if (tabB) tabB.classList.toggle("active", srcId === "bandai");
      if (tabC) tabC.classList.toggle("active", srcId === "cmu");
      if (search) search.value = "";
      storeQuery = "";
      updateStoreCount(); updateStoreLicense(); storeRenderList();
    }
    if (tabB) tabB.addEventListener("click", function () { pickTab("bandai"); });
    if (tabC) tabC.addEventListener("click", function () { pickTab("cmu"); });
    var deb = null;
    if (search) search.addEventListener("input", function () {
      var v = search.value;
      if (deb) clearTimeout(deb);
      deb = setTimeout(function () { storeQuery = v.trim().toLowerCase(); storeRenderList(); }, 150);
    });
    list.addEventListener("click", function (ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      var gt = t.closest("[data-gtoggle]");
      if (gt) {
        var k = gt.getAttribute("data-gtoggle");
        storeExpandedGroups[k] = !storeExpandedGroups[k];
        storeRenderList();
        return;
      }
      var fb = t.closest("[data-fetch]");
      if (fb && !fb.disabled) {
        var id = fb.getAttribute("data-fetch");
        var d = storeData(storeActiveSrc);
        var entry = d && d.byId[id];
        if (entry) storeImport(entry);
      }
    });
  }

  // ---------- 导入流：fetch → 转换 → 注册 → 缩略图 → 持久化 → 播放 ----------
  var storeStatsById = {}; // id → 帧数统计后缀（语言无关，切语言重写 meta 时复用）
  function storeImport(entry) {
    if (storeFetching[entry.id]) return;
    storeFetching[entry.id] = true;
    delete storeErr[entry.id];
    storeRefreshItemBtn(entry.id);
    var lbl = storePick(entry, "label");
    storeSetStatus(T().storeFetching + " " + lbl, false);
    var phase = "fetch";
    fetch(entry.raw)
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status + (r.statusText ? " " + r.statusText : ""));
        return r.text();
      })
      .then(function (text) {
        phase = "convert";
        var conv = bConvertBVH(text);
        var stats = " · " + conv.stats.srcFrames + "f@" + Math.round(conv.stats.srcFps) + "fps → " + conv.stats.outFrames + "f";
        var desc = storePick(entry, "descFull") + stats;
        storeStatsById[entry.id] = stats;
        storeRegister(entry.id, lbl, entry.groupKey, desc, conv.anims, null);
        // 缩略图：__captureThumb 会临时切换模型/动作，batchActive=true 抑制其中的
        // notifySelection 误报（宿主会把 selection 持久化到节点，误报会写错方向）
        var thumb = null;
        if (typeof window.__captureThumb === "function") {
          try {
            batchActive = true;
            try { thumb = window.__captureThumb(entry.id, null, 128, "mannequin"); } finally { batchActive = false; }
          } catch (e) { thumb = null; }
        }
        if (thumb) MODELS_DATA.mannequin.thumbs[entry.id] = thumb;
        storeDBPut({
          id: entry.id, label: lbl, group: entry.groupKey, desc: desc, stats: stats,
          srcId: entry.srcId, path: entry.path, size: entry.size,
          bvhText: text, thumb: thumb, addedAt: Date.now()
        });
        buildTabs(); buildList();
        loadAnim(entry.id, "south");
        storeSetStatus(T().storeImportedMsg.replace("{n}", lbl), false);
      })
      .catch(function (err) {
        var msg = String(err && err.message || err);
        storeErr[entry.id] = msg;
        storeSetStatus((phase === "fetch" ? T().storeNetworkErr : T().storeConvertErr) + msg, true);
      })
      .then(function () {
        storeFetching[entry.id] = false;
        storeRefreshItemBtn(entry.id);
      });
  }

  // ---------- 启动恢复（IndexedDB 异步，回调必然在 14-boot start() 之后落地） ----------
  // label/desc 优先从当前索引按当前语言重导出（语言切换后重开页面即得当前语言文案），
  // 索引查不到（源索引更新）才回退 DB 记录里导入时保存的文案。
  function storeIndexEntryById(id) {
    var srcId = id.indexOf("store:bandai:") === 0 ? "bandai" : id.indexOf("store:cmu:") === 0 ? "cmu" : null;
    if (!srcId) return null;
    var d = storeData(srcId);
    return d ? d.byId[id] || null : null;
  }
  function restoreStoreMotions() {
    return storeDBAll().then(function (recs) {
      if (!recs || !recs.length) return 0;
      var ok = 0;
      for (var i = 0; i < recs.length; i++) {
        var rec = recs[i];
        try {
          var conv = bConvertBVH(rec.bvhText);
          var ent = storeIndexEntryById(rec.id);
          var lbl = ent ? storePick(ent, "label") : (rec.label || rec.id);
          var stats = rec.stats || "";
          var desc = (ent ? storePick(ent, "descFull") : (rec.desc || lbl)) + stats;
          storeStatsById[rec.id] = stats;
          storeRegister(rec.id, lbl, rec.group, desc, conv.anims, rec.thumb || null);
          ok++;
        } catch (e) {
          console.warn("[bvh-store] restore skip:", rec.id, e && e.message);
        }
      }
      if (ok > 0) { buildTabs(); buildList(); }
      return ok;
    });
  }

  // URL 指定 store: 动作但 boot 时尚未恢复：登记，恢复完成后补加载（14-boot start() 调用）
  function storeNotifyBootMiss(id, dir) {
    storePendingAnim = { id: id, dir: dir };
  }

  // 语言切换刷新（12-apply-lang 的 applyLang 在 buildList 之前调用）
  // 已导入动作的 meta label/description 同步按当前语言重写（通用动作列表即时生效）
  function storeRefreshMetaLang() {
    var md = MODELS_DATA.mannequin;
    if (!md || !md.meta) return;
    for (var id in storeImportedIds) {
      if (!storeImportedIds.hasOwnProperty(id)) continue;
      var ent = storeIndexEntryById(id);
      var lbl = ent ? storePick(ent, "label") : "";
      var desc = ent ? storePick(ent, "descFull") + (storeStatsById[id] || "") : "";
      for (var k = 0; k < md.meta.length; k++) {
        if (md.meta[k].value === id) {
          if (lbl) md.meta[k].label = lbl;
          if (desc) md.meta[k].description = desc;
          break;
        }
      }
    }
  }
  function updateStoreLang() {
    storeRefreshMetaLang(); // 须在 applyLang 的 buildList 之前完成 meta 重写
    var lbl = document.getElementById("store-btn-label"); if (lbl) lbl.textContent = T().storeBtn;
    var tEl = document.getElementById("store-title"); if (tEl) tEl.textContent = T().storeTitle;
    var sEl = document.getElementById("store-sub"); if (sEl) sEl.textContent = T().storeSub;
    var ph = document.getElementById("store-search"); if (ph) ph.placeholder = T().storeSearchPh;
    var cl = document.getElementById("store-close"); if (cl) cl.textContent = T().storeClose;
    var bTab = document.getElementById("store-src-bandai"); if (bTab) bTab.textContent = T().storeSrcBandai;
    var cTab = document.getElementById("store-src-cmu"); if (cTab) cTab.textContent = T().storeSrcCmu;
    updateStoreCount(); updateStoreLicense();
    var modal = document.getElementById("store-modal");
    if (modal && modal.classList.contains("show")) storeRenderList();
  }

  // ---------- 模块初始化（IIFE 语句在 14-boot start() 之前执行；异步回调落在其后） ----------
  (function () {
    try {
      if (!window.__BVH_STORE || !window.__BVH_STORE.sources || !window.__BVH_STORE.sources.length) return;
      var b = document.getElementById("store-btn");
      if (b) b.hidden = false;
      initStoreUI();
      restoreStoreMotions().then(function () {
        if (storePendingAnim) {
          var p = storePendingAnim;
          storePendingAnim = null;
          try { if (getAnim(p.id, p.dir)) loadAnim(p.id, p.dir); } catch (e) {}
        }
      }).catch(function (e) {
        console.warn(T().storeRestoreErr, e);
      });
    } catch (e) {
      console.warn("[bvh-store] init failed:", e);
    }
  })();

