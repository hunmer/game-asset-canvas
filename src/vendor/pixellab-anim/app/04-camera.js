/* ===== app/04-camera.js · 固定比例取景 · 拼接片段：由 build.cjs 按文件名顺序拼入同一 IIFE，不可独立运行 ===== */
  // 按动作的投影范围居中，缩放固定，给跳跃、翻滚和倒地保留空间。
  var CAMERA_HALF_SPAN = 0.68;
  var CAMERA_HEIGHT_MIN = -45, CAMERA_HEIGHT_MAX = 70;
  function clampCameraHeight(angle) {
    return Math.max(CAMERA_HEIGHT_MIN, Math.min(CAMERA_HEIGHT_MAX, angle));
  }
  function frameCamera(anim, aspect) {
    var tilt = THREE.MathUtils.degToRad(anim.t + state.cameraHeight);
    var sinTilt = Math.sin(tilt), cosTilt = Math.cos(tilt);
    camera.position.set(0, 10 * sinTilt, 10 * cosTilt);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    var yaw = THREE.MathUtils.degToRad(state.rotation);
    var sinYaw = Math.sin(yaw), cosYaw = Math.cos(yaw);
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    anim.f.forEach(function (fr) {
      for (var i = 0; i < fr.length; i += 3) {
        var x = fr[i] * cosYaw + fr[i + 2] * sinYaw;
        var z = fr[i + 2] * cosYaw - fr[i] * sinYaw;
        var y = fr[i + 1] * cosTilt - z * sinTilt;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
    });
    var w = Math.max(canvas.clientWidth, 1), h = Math.max(canvas.clientHeight, 1);
    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    var p = aspect || w / h;
    var halfWidth = CAMERA_HALF_SPAN * Math.max(p, 1);
    var halfHeight = CAMERA_HALF_SPAN * Math.max(1 / p, 1);
    camera.left = cx - halfWidth;
    camera.right = cx + halfWidth;
    camera.top = cy + halfHeight;
    camera.bottom = cy - halfHeight;
    camera.near = 0.01; camera.far = 50; camera.zoom = 1;
    camera.updateProjectionMatrix();
  }

