/* ===== app/03-rig.js · FBX 骨架构建、克隆重绑、分区着色与姿态应用 · 拼接片段：由 build.cjs 按文件名顺序拼入同一 IIFE，不可独立运行 ===== */
  // ---------- FBX 骨架（照搬 MannequinBody，扩展多模型支持：mannequin / chibi）----------
  var rig = null; // 当前激活 rig: {id, group, bones, map, restPose, legLength, bodyHeight, hipHeightRatio, scaleMode, cameraPad, material, partMaterial}
  var rigs = {};  // modelId → rig 缓存（按需构建，切模型零重复解析）
  var MIXAMO_MAP = {
    root: "mixamorigHips", neck: "mixamorigNeck", head: "mixamorigHead",
    thighL: "mixamorigLeftUpLeg", legL: "mixamorigLeftLeg", footL: "mixamorigLeftFoot",
    thighR: "mixamorigRightUpLeg", legR: "mixamorigRightLeg", footR: "mixamorigRightFoot",
    shoulderL: "mixamorigLeftShoulder", armL: "mixamorigLeftArm", forearmL: "mixamorigLeftForeArm", handL: "mixamorigLeftHand",
    shoulderR: "mixamorigRightShoulder", armR: "mixamorigRightArm", forearmR: "mixamorigRightForeArm", handR: "mixamorigRightHand"
  };
  var RIG_PROFILES = {
    mannequin: {
      scaleMode: "leg",
      cameraPad: 1,
      map: {
        root: "rootx", neck: "neckx", head: "headx",
        thighL: "thigh_stretchl", legL: "leg_stretchl", footL: "footl",
        thighR: "thigh_stretchr", legR: "leg_stretchr", footR: "footr",
        shoulderL: "shoulderl", armL: "arm_stretchl", forearmL: "forearm_stretchl", handL: "handl",
        shoulderR: "shoulderr", armR: "arm_stretchr", forearmR: "forearm_stretchr", handR: "handr"
      }
    },
    chibi: {
      scaleMode: "height",
      heightOverLeg: 2.8778, // 对齐标准人偶总高（mannequin 226.32 / 78.64）
      targetHipRatio: 0.370, // 标准人偶髋高占总高比，用于脚底对齐同一地平面
      cameraPad: 1.12,
      skipShoulderAlign: true, // 二头身锁骨保持 rest 角度，避免上翻拉扯胸腔两侧
      cleanTorsoWeights: true, // 清洗 Mixamo T-Pose 渗入腋下/肋部的手臂与锁骨权重，消除两侧凸起
      map: MIXAMO_MAP
    },
    head45: {
      scaleMode: "height",
      heightOverLeg: 2.8778,
      targetHipRatio: 0.370,
      cameraPad: 1.06,
      map: MIXAMO_MAP
    },
    normal: {
      scaleMode: "height",
      heightOverLeg: 2.8778,
      targetHipRatio: 0.370,
      cameraPad: 1.06,
      map: MIXAMO_MAP
    }
  };

  function cloneSkinned(source) { // 照搬源码的克隆重绑
    var cloneToSource = new Map(), sourceToClone = new Map();
    var clone = source.clone();
    (function walk(src, dst) {
      cloneToSource.set(dst, src); sourceToClone.set(src, dst);
      for (var i = 0; i < src.children.length; i++) walk(src.children[i], dst.children[i]);
    })(source, clone);
    clone.traverse(function (node) {
      if (!node.isSkinnedMesh) return;
      var srcMesh = cloneToSource.get(node);
      var srcBones = srcMesh.skeleton.bones;
      node.skeleton = srcMesh.skeleton.clone();
      node.bindMatrix.copy(srcMesh.bindMatrix);
      node.skeleton.bones = srcBones.map(function (b) { return sourceToClone.get(b); });
      node.bind(node.skeleton, node.bindMatrix);
    });
    return clone;
  }

  function bodyPartColor(boneName) {
    // 低饱和哑光色调，接近黏土模型分区标注，避免高亮荧光感（兼容 mannequin 与 Mixamo 骨架）。
    if (/^(head|neck)/i.test(boneName) || /mixamorig(Head|Neck)/i.test(boneName)) return 0xc4a35a;
    if (/^(shoulder|arm_|forearm_|hand)/i.test(boneName)) return /l$/i.test(boneName) ? 0xb9837f : 0x7f93b9;
    if (/mixamorigLeft(Shoulder|Arm|ForeArm|Hand)/i.test(boneName)) return 0xb9837f;
    if (/mixamorigRight(Shoulder|Arm|ForeArm|Hand)/i.test(boneName)) return 0x7f93b9;
    if (/^(thigh_|leg_|foot|toes_)/i.test(boneName)) return /l$/i.test(boneName) ? 0x7fa892 : 0x9c86b3;
    if (/mixamorigLeft(UpLeg|Leg|Foot|Toe)/i.test(boneName)) return 0x7fa892;
    if (/mixamorigRight(UpLeg|Leg|Foot|Toe)/i.test(boneName)) return 0x9c86b3;
    return 0xbfa17e;
  }

  function cleanChibiTorsoWeights(mesh) {
    // Mixamo 自动绑骨在 T-Pose 二头身上会把 Arm/Shoulder 权重渗到腋下肋部（y<4.9, |x|<1.5），
    // 手臂下垂时产生两侧凸起。此处按几何位置平滑将溢出权重转回 Spine1/Spine2 并重新归一化。
    var geom = mesh.geometry;
    var pos = geom.getAttribute("position");
    var si = geom.getAttribute("skinIndex");
    var sw = geom.getAttribute("skinWeight");
    if (!pos || !si || !sw || !mesh.skeleton) return;
    var skelBones = mesh.skeleton.bones;
    var armSet = {}, spine1Idx = -1, spine2Idx = -1;
    for (var b = 0; b < skelBones.length; b++) {
      var nm = skelBones[b].name;
      if (/mixamorig(Left|Right)(Shoulder|Arm)$/.test(nm)) armSet[b] = true;
      if (nm === "mixamorigSpine1") spine1Idx = b;
      if (nm === "mixamorigSpine2") spine2Idx = b;
    }
    if (spine2Idx < 0) return;
    if (spine1Idx < 0) spine1Idx = spine2Idx;
    function smoothstep(e0, e1, v) {
      var t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    }
    for (var i = 0; i < pos.count; i++) {
      var ax = Math.abs(pos.getX(i)), y = pos.getY(i);
      if (y > 5.05 || ax > 1.52) continue;
      // y <= 4.55 纯躯干区 100% 清洗；y in [4.55, 5.05] 且 |x| < 1.52 平滑过渡到腋窝折痕
      var fy = 1 - smoothstep(4.55, 5.05, y);
      var fx = y <= 4.55 ? 1 : (1 - smoothstep(1.18, 1.52, ax));
      var k = fy * fx;
      if (k <= 0.001) continue;
      var removed = 0, targetIdx = y >= 4.15 ? spine2Idx : spine1Idx;
      var targetSlot = -1, minSlot = 0;
      for (var j = 0; j < 4; j++) {
        var bi = si.array[i * 4 + j], w = sw.array[i * 4 + j];
        if (armSet[bi] && w > 0) {
          var take = w * k;
          sw.array[i * 4 + j] = w - take;
          removed += take;
        }
        if (bi === targetIdx) targetSlot = j;
        if (sw.array[i * 4 + j] < sw.array[i * 4 + minSlot]) minSlot = j;
      }
      if (removed <= 0) continue;
      if (targetSlot >= 0) {
        sw.array[i * 4 + targetSlot] += removed;
      } else {
        si.array[i * 4 + minSlot] = targetIdx;
        sw.array[i * 4 + minSlot] = removed;
      }
      var sum = sw.array[i * 4] + sw.array[i * 4 + 1] + sw.array[i * 4 + 2] + sw.array[i * 4 + 3];
      if (sum > 1e-6) {
        for (var j2 = 0; j2 < 4; j2++) sw.array[i * 4 + j2] /= sum;
      }
    }
    si.needsUpdate = true;
    sw.needsUpdate = true;
  }

  function addBodyPartColors(mesh) {
    // 按最大蒙皮权重所属骨骼分区，仅新增颜色，不改顶点位置、权重或骨架。
    var geometry = mesh.geometry.clone();
    var indices = geometry.getAttribute("skinIndex"), weights = geometry.getAttribute("skinWeight");
    var colors = new Float32Array(geometry.getAttribute("position").count * 3);
    var color = new THREE.Color();
    for (var i = 0; i < indices.count; i++) {
      var slot = 0;
      for (var j = 1; j < 4; j++) {
        if (weights.array[i * 4 + j] > weights.array[i * 4 + slot]) slot = j;
      }
      var bone = mesh.skeleton.bones[indices.array[i * 4 + slot]];
      color.setHex(bodyPartColor(bone ? bone.name : ""));
      color.toArray(colors, i * 3);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    mesh.geometry = geometry;
  }

  function setBodyPartColors(enabled) {
    if (!rig) return;
    rig.group.traverse(function (node) {
      if (node.isSkinnedMesh) node.material = enabled ? rig.partMaterial : rig.material;
    });
  }

  function buildRig(modelId) {
    var id = (modelId && FBX_MODELS[modelId]) ? modelId : "mannequin";
    var profile = RIG_PROFILES[id] || RIG_PROFILES.mannequin;
    var b64 = FBX_MODELS[id] || FBX_B64;
    var bin = atob(b64);
    var buf = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    var fbx = new THREE.FBXLoader().parse(buf.buffer, "");
    var model = cloneSkinned(fbx);
    var mat = new THREE.MeshStandardMaterial({ color: MAT_COLOR, roughness: 0.5, metalness: 0.05, skinning: true });
    var partMaterial = mat.clone();
    partMaterial.color.setHex(0xffffff);
    partMaterial.vertexColors = true;
    // 哑光黏土质感：低反光、无金属感，让分区色更柔和。
    partMaterial.roughness = 0.85;
    partMaterial.metalness = 0;
    var bones = {};
    model.traverse(function (n) {
      if (n.isBone) {
        n.scale.setScalar(1);
        if (n.userData.originalPosition) n.position.copy(n.userData.originalPosition);
        bones[n.name] = n;
      }
      if (n.isSkinnedMesh) {
        if (profile.cleanTorsoWeights) cleanChibiTorsoWeights(n);
        addBodyPartColors(n);
        n.material = mat;
      }
    });
    var group = new THREE.Group();
    group.add(model);
    group.updateMatrixWorld(true);
    var restPose = {};
    Object.keys(bones).forEach(function (k) {
      restPose[k] = { quaternion: bones[k].quaternion.clone(), position: bones[k].position.clone() };
    });
    var M = profile.map;
    var legLength = worldPos(bones[M.thighL]).distanceTo(worldPos(bones[M.legL]))
      + worldPos(bones[M.legL]).distanceTo(worldPos(bones[M.footL]));
    var box = new THREE.Box3().setFromObject(group);
    var bodyHeight = Math.max(box.max.y - box.min.y, 1e-4);
    var hipHeightRatio = (worldPos(bones[M.root]).y - box.min.y) / bodyHeight;
    return {
      id: id, group: group, bones: bones, map: M, restPose: restPose,
      legLength: legLength, bodyHeight: bodyHeight, hipHeightRatio: hipHeightRatio,
      scaleMode: profile.scaleMode || "leg",
      heightOverLeg: profile.heightOverLeg || 2.8778,
      targetHipRatio: profile.targetHipRatio || 0.370,
      cameraPad: profile.cameraPad || 1,
      skipShoulderAlign: !!profile.skipShoulderAlign,
      material: mat, partMaterial: partMaterial
    };
  }

  function getOrBuildRig(modelId) {
    var id = (modelId && FBX_MODELS[modelId]) ? modelId : "mannequin";
    if (!rigs[id]) rigs[id] = buildRig(id);
    return rigs[id];
  }

  function switchModel(modelId, opts) {
    var id = (modelId && FBX_MODELS[modelId]) ? modelId : "mannequin";
    var nextRig = getOrBuildRig(id);
    if (rig && rig.group.parent) scene.remove(rig.group);
    rig = nextRig;
    scene.add(rig.group);
    window.__rig = rig;
    state.model = id;
    var colorsToggle = document.getElementById("body-colors-toggle");
    if (colorsToggle) {
      rig.group.traverse(function (node) {
        if (node.isSkinnedMesh) node.material = colorsToggle.checked ? rig.partMaterial : rig.material;
      });
    }
    var modelSelect = document.getElementById("model-select");
    if (modelSelect && modelSelect.value !== id) modelSelect.value = id;
    if (!opts || !opts.silentPersist) {
      try { localStorage.setItem(MODEL_KEY, id); } catch (e) {}
    }
    if (!opts || !opts.skipReload) {
      // 切换模型后刷新专属动作开关与左侧列表；当前动作在新列表中仍存在时保持不跳变，否则切到首项
      syncExclusiveRow();
      var metaList = getMeta(id);
      if (activeCat !== "All" && activeCat !== "Favorites") {
        var hasCat = metaList.some(function (m) { return m.category === activeCat; });
        if (!hasCat) activeCat = "All";
      }
      buildTabs();
      buildDirs();
      buildList();
      var targetId = (state.animId && metaList.some(function (m) { return m.value === state.animId; }))
        ? state.animId
        : (metaList[0] ? metaList[0].value : null);
      if (targetId) {
        loadAnim(targetId, state.dir);
      } else {
        state.animId = null; state.anim = null;
        activeBatchItem = null;
        renderBatchBar();
        if (!opts || !opts.silentNotify) notifySelection();
      }
    }
    return id;
  }

  // 姿态应用（照搬源码，rest/当前帧区分一致；通过 rig.map 支持多骨架重定向）
  var _wp = new THREE.Vector3();
  function applyPose(rig, joints, rest) {
    var bones = rig.bones;
    var M = rig.map;
    Object.keys(bones).forEach(function (k) {
      bones[k].quaternion.copy(rig.restPose[k].quaternion);
      bones[k].position.copy(rig.restPose[k].position);
    });
    rig.group.position.set(0, 0, 0);
    var legLen = function (side) {
      return joints[side + " HIP"].distanceTo(joints[side + " KNEE"]) + joints[side + " KNEE"].distanceTo(joints[side + " LEG"]);
    };
    var avgLeg = (legLen("LEFT") + legLen("RIGHT")) / 2;
    var scale = rig.scaleMode === "height"
      ? (avgLeg * rig.heightOverLeg) / rig.bodyHeight
      : avgLeg / rig.legLength;
    rig.group.scale.setScalar(scale);
    rig.group.updateMatrixWorld(true);

    var hipC = mid(joints["LEFT HIP"], joints["RIGHT HIP"]);
    var A = basisFrom(joints["LEFT HIP"].clone().sub(joints["RIGHT HIP"]), joints.NECK.clone().sub(hipC));
    var I = basisFrom(worldPos(bones[M.thighL]).clone().sub(worldPos(bones[M.thighR])),
      worldPos(bones[M.neck]).clone().sub(worldPos(bones[M.root])));
    var s = new THREE.Quaternion().setFromRotationMatrix(A.multiply(I.transpose()));
    applyWorldDeltaQuat(bones[M.root], s);

    [["L", "LEFT"], ["R", "RIGHT"]].forEach(function (pair) {
      var side = pair[0], S = pair[1];
      alignBone(bones[M["thigh" + side]], bones[M["leg" + side]], joints[S + " KNEE"].clone().sub(joints[S + " HIP"]));
      alignBone(bones[M["leg" + side]], bones[M["foot" + side]], joints[S + " LEG"].clone().sub(joints[S + " KNEE"]));
      if (!rig.skipShoulderAlign) {
        alignBone(bones[M["shoulder" + side]], bones[M["arm" + side]], joints[S + " SHOULDER"].clone().sub(joints.NECK));
      }
      alignBone(bones[M["arm" + side]], bones[M["forearm" + side]], joints[S + " ELBOW"].clone().sub(joints[S + " SHOULDER"]));
      alignBone(bones[M["forearm" + side]], bones[M["hand" + side]], joints[S + " ARM"].clone().sub(joints[S + " ELBOW"]));
    });

    var l = headCenter(rest).sub(rest.NECK).applyQuaternion(s).normalize();
    var u = headCenter(joints).sub(joints.NECK).normalize();
    applyWorldDeltaQuat(bones[M.neck], new THREE.Quaternion().setFromUnitVectors(l, u));

    rig.group.position.add(hipC.clone().sub(worldPos(bones[M.root])));
    if (rig.scaleMode === "height") {
      // 二头身腿短髋低，向下微调使脚底与标准人偶对齐同一地平面，大脑袋居中不裁切
      rig.group.position.y -= (rig.targetHipRatio - rig.hipHeightRatio) * rig.bodyHeight * scale;
    }
    rig.group.updateMatrixWorld(true);
  }

