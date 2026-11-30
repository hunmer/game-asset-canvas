/* ===== app/02-scene.js · 渲染器/场景/相机/灯光初始化 · 拼接片段：由 build.cjs 按文件名顺序拼入同一 IIFE，不可独立运行 ===== */
  // ---------- 场景 ----------
  var canvas = document.getElementById("scene");
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  var scene = new THREE.Scene();
  var camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50);
  var hemiLight = new THREE.HemisphereLight(0xe8e4ff, 0x1a2233, 0.48); // 30% 默认
  scene.add(hemiLight);
  var dirLight = new THREE.DirectionalLight(0xffffff, 0.66); // 30% 默认
  dirLight.position.set(1.5, 3, 2.5);
  scene.add(dirLight);

  var previewGround = new THREE.Group();
  previewGround.name = "preview-ground";
  previewGround.position.y = -0.43; // 对齐标准站姿的脚底
  previewGround.visible = false;
  var groundSurface = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({
    color: 0x72839b, side: THREE.DoubleSide, transparent: true, opacity: 0.16, depthWrite: false
  }));
  groundSurface.rotation.x = -Math.PI / 2;
  previewGround.add(groundSurface);
  var groundGrid = new THREE.GridHelper(4, 20, 0x8298b3, 0x55677f);
  groundGrid.material.transparent = true;
  groundGrid.material.opacity = 0.55;
  groundGrid.material.depthWrite = false;
  groundGrid.renderOrder = 1;
  previewGround.add(groundGrid);
  scene.add(previewGround);
