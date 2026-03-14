(function () {
  "use strict";

  const canvas = document.getElementById("game");
  const statusText = document.getElementById("status-text");
  const toolbar = document.getElementById("toolbar");
  const targetHealth = document.getElementById("target-health");
  const targetHealthName = document.getElementById("target-health-name");
  const targetHealthFill = document.getElementById("target-health-fill");
  const targetHealthValue = document.getElementById("target-health-value");
  const startPanel = document.getElementById("start-panel");
  const startButton = document.getElementById("start-button");

  const WORLD_HALF_X = 24;
  const WORLD_HALF_Z = 24;
  const WORLD_MAX_Y = 20;
  const REACH = 6;
  const GRAVITY = 24;
  const ENTITY_GRAVITY = 20;
  const JUMP_VELOCITY = 8.4;
  const PLAYER_ATTACK_DAMAGE = 10;
  const TREE_SPAWN_CHANCE = 0.06;
  const TREE_MIN_SPACING = 5;
  const TREE_CLEAR_RADIUS = 6;
  const TREE_MIN_TRUNK_HEIGHT = 5;
  const TREE_TRUNK_HEIGHT_VARIATION = 3;

  const BLOCKS = {
    1: { name: "草地", color: "#79c266" },
    2: { name: "泥土", color: "#7f5835" },
    3: { name: "石头", color: "#8a949d" },
    4: { name: "沙子", color: "#d9c98b" },
    5: { name: "木头", color: "#8d6134" },
    6: { name: "树叶", color: "#4b8d49" }
  };

  const SELECTABLE_BLOCKS = [1, 2, 3, 4, 5, 6];

  const ENTITY_TYPES = {
    slime: {
      kind: "monster",
      name: "夜行史莱姆",
      model: "slime",
      bodyColor: "#62d275",
      accentColor: "#e6fff0",
      detailColor: "#132028",
      radius: 0.42,
      height: 0.92,
      speed: 2.5,
      chaseRange: 10.5,
      attackRange: 1.35,
      attackDamage: 8,
      attackCooldown: 1.15,
      jumpVelocity: 6.6,
      maxHealth: 24
    },
    golem: {
      kind: "monster",
      name: "岩甲怪",
      model: "golem",
      bodyColor: "#7f8c8d",
      accentColor: "#c0cabd",
      detailColor: "#20252c",
      radius: 0.42,
      height: 2.35,
      speed: 1.9,
      chaseRange: 9.5,
      attackRange: 1.65,
      attackDamage: 12,
      attackCooldown: 1.55,
      jumpVelocity: 7.2,
      maxHealth: 42
    },
    fox: {
      kind: "pet",
      name: "像素狐",
      model: "fox",
      bodyColor: "#f0a55d",
      accentColor: "#fff1d8",
      detailColor: "#1d2026",
      radius: 0.34,
      height: 1.12,
      speed: 2.8,
      followRange: 14,
      comfortRange: 3.2,
      jumpVelocity: 6.7,
      maxHealth: 24,
      healAmount: 2,
      healCooldown: 5
    },
    sheep: {
      kind: "pet",
      name: "云团羊",
      model: "sheep",
      bodyColor: "#f4f5f2",
      accentColor: "#6f5a45",
      detailColor: "#22292d",
      radius: 0.4,
      height: 1.32,
      speed: 2.2,
      followRange: 12,
      comfortRange: 2.8,
      jumpVelocity: 6.4,
      maxHealth: 30,
      healAmount: 1,
      healCooldown: 4
    }
  };

  const MONSTER_TYPE_IDS = ["slime", "golem"];
  const PET_TYPE_IDS = ["fox", "sheep"];
  const DESIRED_POPULATION = {
    monster: 4,
    pet: 3
  };

  const world = new Map();
  const surfaceHeights = new Map();
  const renderMeshes = [];
  const entities = [];
  const entityMap = new Map();
  const keyState = Object.create(null);
  const textureCache = {};
  const blockMaterials = {};
  const materialCache = new Map();
  const geometryCache = new Map();
  const swatches = [];

  const tempMatrix = new THREE.Matrix4();
  const raycaster = new THREE.Raycaster();
  const clock = new THREE.Clock();

  let entityRayTargets = [];
  let nextEntityId = 1;
  let selectedBlockId = 1;
  let targetBlock = null;
  let targetEntity = null;
  let pointerLocked = false;
  let spawnMaintenanceTimer = 0;
  let notificationText = "";
  let notificationTimer = 0;
  let healthPanelEntity = null;
  let healthPanelTimer = 0;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9ee3ff);
  scene.fog = new THREE.Fog(0x9ee3ff, 18, 64);

  const camera = new THREE.PerspectiveCamera(
    72,
    window.innerWidth / window.innerHeight,
    0.1,
    200
  );
  camera.rotation.order = "YXZ";

  const ambientLight = new THREE.HemisphereLight(0xb5ecff, 0x567343, 1.15);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(0xfff3c7, 1.15);
  sunLight.position.set(24, 38, 18);

  const sunPivot = new THREE.Object3D();
  sunPivot.add(sunLight);
  scene.add(sunPivot);

  const blockHighlight = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.03, 1.03, 1.03)),
    new THREE.LineBasicMaterial({ color: 0xffffff })
  );
  blockHighlight.visible = false;
  scene.add(blockHighlight);

  const entityHighlight = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)),
    new THREE.LineBasicMaterial({ color: 0xffd166 })
  );
  entityHighlight.visible = false;
  scene.add(entityHighlight);

  const player = {
    position: new THREE.Vector3(0, 10, 0),
    velocity: new THREE.Vector3(),
    radius: 0.36,
    height: 1.8,
    eyeHeight: 1.62,
    yaw: -Math.PI / 4,
    pitch: -0.2,
    onGround: false,
    maxHealth: 100,
    health: 100,
    invulnerability: 0
  };

  const spawnPoint = new THREE.Vector3(0.5, 6.05, 0.5);
  const blockGeometry = new THREE.BoxGeometry(1, 1, 1);

  function worldKey(x, y, z) {
    return `${x}|${y}|${z}`;
  }

  function getBlock(x, y, z) {
    return world.get(worldKey(x, y, z)) || 0;
  }

  function setBlock(x, y, z, blockId) {
    if (y < 0 || y > WORLD_MAX_Y) {
      return;
    }

    const key = worldKey(x, y, z);
    if (blockId === 0) {
      world.delete(key);
      return;
    }

    world.set(key, blockId);
  }

  function isSolid(x, y, z) {
    return getBlock(x, y, z) !== 0;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function smoothstep(value) {
    return value * value * (3 - 2 * value);
  }

  function flatDistance(ax, az, bx, bz) {
    return Math.hypot(ax - bx, az - bz);
  }

  function hash2(x, z) {
    const result = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
    return result - Math.floor(result);
  }

  function valueNoise(x, z) {
    const x0 = Math.floor(x);
    const z0 = Math.floor(z);
    const xf = x - x0;
    const zf = z - z0;

    const h00 = hash2(x0, z0);
    const h10 = hash2(x0 + 1, z0);
    const h01 = hash2(x0, z0 + 1);
    const h11 = hash2(x0 + 1, z0 + 1);

    const u = smoothstep(xf);
    const v = smoothstep(zf);
    const top = h00 + (h10 - h00) * u;
    const bottom = h01 + (h11 - h01) * u;
    return top + (bottom - top) * v;
  }

  function fbm(x, z) {
    let total = 0;
    let amplitude = 1;
    let frequency = 1;
    let normalizer = 0;

    for (let i = 0; i < 4; i += 1) {
      total += valueNoise(x * frequency, z * frequency) * amplitude;
      normalizer += amplitude;
      amplitude *= 0.5;
      frequency *= 2;
    }

    return total / normalizer;
  }

  function terrainHeight(x, z) {
    const base = fbm(x * 0.11, z * 0.11) * 4.8;
    const ridge = Math.sin(x * 0.26) * 0.9 + Math.cos(z * 0.17) * 0.7;
    return clamp(Math.floor(3 + base + ridge), 2, 9);
  }

  function hexToRgb(hex) {
    const normalized = hex.replace("#", "");
    const value = parseInt(normalized, 16);
    return {
      r: (value >> 16) & 255,
      g: (value >> 8) & 255,
      b: value & 255
    };
  }

  function rgbToCss(rgb) {
    return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
  }

  function varyColor(rgb, amount) {
    return {
      r: clamp(Math.round(rgb.r + amount), 0, 255),
      g: clamp(Math.round(rgb.g + amount), 0, 255),
      b: clamp(Math.round(rgb.b + amount), 0, 255)
    };
  }

  function createTexture(baseHex, variance, accentHex, accentChance) {
    const key = [baseHex, variance, accentHex || "", accentChance || 0].join("-");
    if (textureCache[key]) {
      return textureCache[key];
    }

    const base = hexToRgb(baseHex);
    const accent = accentHex ? hexToRgb(accentHex) : null;
    const canvasTexture = document.createElement("canvas");
    canvasTexture.width = 16;
    canvasTexture.height = 16;
    const context = canvasTexture.getContext("2d");

    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const noise = (hash2(x * 17.3 + variance, y * 31.7 + variance) - 0.5) * variance;
        let pixel = varyColor(base, noise);
        if (accent && hash2(x * 7.1 + 41, y * 13.3 + 19) > 1 - accentChance) {
          pixel = varyColor(accent, noise * 0.45);
        }
        context.fillStyle = rgbToCss(pixel);
        context.fillRect(x, y, 1, 1);
      }
    }

    const texture = new THREE.CanvasTexture(canvasTexture);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    textureCache[key] = texture;
    return texture;
  }

  function makeFaceSet(sideTexture, topTexture, bottomTexture) {
    return [
      sideTexture,
      sideTexture,
      topTexture,
      bottomTexture,
      sideTexture,
      sideTexture
    ].map(function (texture) {
      return new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 1,
        metalness: 0
      });
    });
  }

  function createMaterials() {
    const grassTop = createTexture("#6fb84a", 42, "#9bd364", 0.18);
    const grassSide = createTexture("#7c6042", 34, "#5a8d43", 0.18);
    const dirt = createTexture("#7d5a3d", 28, "#6c472f", 0.1);
    const stone = createTexture("#8b9298", 26, "#b5bcc1", 0.14);
    const sand = createTexture("#d8cb8d", 18, "#c4b67c", 0.18);
    const woodSide = createTexture("#8d6437", 24, "#6c4c2a", 0.22);
    const woodTop = createTexture("#b28b55", 22, "#87622f", 0.25);
    const leaves = createTexture("#4d9449", 38, "#71b56a", 0.16);

    blockMaterials[1] = makeFaceSet(grassSide, grassTop, dirt);
    blockMaterials[2] = makeFaceSet(dirt, dirt, dirt);
    blockMaterials[3] = makeFaceSet(stone, stone, stone);
    blockMaterials[4] = makeFaceSet(sand, sand, sand);
    blockMaterials[5] = makeFaceSet(woodSide, woodTop, woodTop);
    blockMaterials[6] = makeFaceSet(leaves, leaves, leaves);
  }

  function getBoxGeometry(width, height, depth) {
    const key = `${width}|${height}|${depth}`;
    if (!geometryCache.has(key)) {
      geometryCache.set(key, new THREE.BoxGeometry(width, height, depth));
    }
    return geometryCache.get(key);
  }

  function getFlatMaterial(color) {
    if (!materialCache.has(color)) {
      materialCache.set(
        color,
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.95,
          metalness: 0.05
        })
      );
    }
    return materialCache.get(color);
  }

  function setupToolbar() {
    SELECTABLE_BLOCKS.forEach(function (blockId, index) {
      const slot = document.createElement("div");
      slot.className = "tool-slot";
      slot.dataset.blockId = String(blockId);

      const swatch = document.createElement("div");
      swatch.className = "tool-slot-swatch";
      swatch.style.background = `linear-gradient(135deg, ${BLOCKS[blockId].color}, rgba(255,255,255,0.12))`;

      const key = document.createElement("div");
      key.className = "tool-slot-key";
      key.textContent = String(index + 1);

      const name = document.createElement("div");
      name.className = "tool-slot-name";
      name.textContent = BLOCKS[blockId].name;

      slot.appendChild(swatch);
      slot.appendChild(key);
      slot.appendChild(name);
      toolbar.appendChild(slot);
      swatches.push(slot);
    });

    refreshToolbar();
  }

  function refreshToolbar() {
    swatches.forEach(function (slot) {
      slot.classList.toggle("is-active", Number(slot.dataset.blockId) === selectedBlockId);
    });
  }

  function generateTerrain() {
    world.clear();
    surfaceHeights.clear();

    for (let x = -WORLD_HALF_X; x < WORLD_HALF_X; x += 1) {
      for (let z = -WORLD_HALF_Z; z < WORLD_HALF_Z; z += 1) {
        const height = terrainHeight(x, z);
        const moisture = fbm((x + 80) * 0.08, (z - 50) * 0.08);
        const topBlock = moisture < 0.28 || height < 4 ? 4 : 1;
        surfaceHeights.set(worldKey(x, 0, z), height);

        for (let y = 0; y <= height; y += 1) {
          let blockId = 2;
          if (y === height) {
            blockId = topBlock;
          } else if (y < height - 2) {
            blockId = y < 2 || fbm((x + y) * 0.2, (z - y) * 0.2) > 0.62 ? 3 : 2;
          }
          setBlock(x, y, z, blockId);
        }
      }
    }

    carveSpawn();
    growTrees();
  }

  function carveSpawn() {
    const spawnHeight = 5;
    for (let x = -2; x <= 2; x += 1) {
      for (let z = -2; z <= 2; z += 1) {
        for (let y = 0; y <= WORLD_MAX_Y; y += 1) {
          setBlock(x, y, z, 0);
        }

        for (let y = 0; y <= spawnHeight; y += 1) {
          const blockId = y === spawnHeight ? 1 : y < 2 ? 3 : 2;
          setBlock(x, y, z, blockId);
        }

        surfaceHeights.set(worldKey(x, 0, z), spawnHeight);
      }
    }

    spawnPoint.set(0.5, spawnHeight + 1.05, 0.5);
    player.position.copy(spawnPoint);
  }

  function growTrees() {
    const treeBases = [];
    const minSpacingSq = TREE_MIN_SPACING * TREE_MIN_SPACING;

    for (let x = -WORLD_HALF_X + 2; x < WORLD_HALF_X - 2; x += 1) {
      for (let z = -WORLD_HALF_Z + 2; z < WORLD_HALF_Z - 2; z += 1) {
        const height = surfaceHeights.get(worldKey(x, 0, z));
        if (!height || height < 4 || getBlock(x, height, z) !== 1) {
          continue;
        }

        if (Math.abs(x) < TREE_CLEAR_RADIUS && Math.abs(z) < TREE_CLEAR_RADIUS) {
          continue;
        }

        if (hash2(x * 1.97, z * 3.11) < 1 - TREE_SPAWN_CHANCE) {
          continue;
        }

        const tooCloseToTree = treeBases.some(function (treeBase) {
          const dx = treeBase.x - x;
          const dz = treeBase.z - z;
          return dx * dx + dz * dz < minSpacingSq;
        });
        if (tooCloseToTree) {
          continue;
        }

        const trunkHeight =
          TREE_MIN_TRUNK_HEIGHT +
          Math.floor(hash2(x * 5.4, z * 1.8) * TREE_TRUNK_HEIGHT_VARIATION);
        for (let y = 1; y <= trunkHeight; y += 1) {
          setBlock(x, height + y, z, 5);
        }

        treeBases.push({ x, z });

        const top = height + trunkHeight;
        for (let ox = -2; ox <= 2; ox += 1) {
          for (let oz = -2; oz <= 2; oz += 1) {
            for (let oy = -2; oy <= 2; oy += 1) {
              if (Math.abs(ox) + Math.abs(oz) + Math.abs(oy) > 4) {
                continue;
              }

              const leafX = x + ox;
              const leafY = top + oy;
              const leafZ = z + oz;
              if (getBlock(leafX, leafY, leafZ) === 0) {
                setBlock(leafX, leafY, leafZ, 6);
              }
            }
          }
        }
      }
    }
  }

  function rebuildWorld() {
    renderMeshes.splice(0).forEach(function (mesh) {
      scene.remove(mesh);
    });

    const grouped = {};
    world.forEach(function (blockId, key) {
      if (!grouped[blockId]) {
        grouped[blockId] = [];
      }
      grouped[blockId].push(key.split("|").map(Number));
    });

    Object.keys(BLOCKS).forEach(function (blockKey) {
      const blockId = Number(blockKey);
      const positions = grouped[blockId] || [];
      if (positions.length === 0) {
        return;
      }

      const mesh = new THREE.InstancedMesh(blockGeometry, blockMaterials[blockId], positions.length);
      mesh.userData.positions = positions;
      mesh.frustumCulled = false;

      positions.forEach(function (position, index) {
        tempMatrix.makeTranslation(position[0] + 0.5, position[1] + 0.5, position[2] + 0.5);
        mesh.setMatrixAt(index, tempMatrix);
      });

      mesh.instanceMatrix.needsUpdate = true;
      renderMeshes.push(mesh);
      scene.add(mesh);
    });
  }

  function showNotice(text, duration) {
    notificationText = text;
    notificationTimer = duration || 3;
  }

  function rememberHealthTarget(entity, duration) {
    if (!entity || !entityMap.has(entity.id)) {
      return;
    }

    healthPanelEntity = entity;
    healthPanelTimer = Math.max(healthPanelTimer, duration || 0);
  }

  function hideHealthPanel() {
    healthPanelEntity = null;
    healthPanelTimer = 0;
    targetHealth.classList.add("is-hidden");
    targetHealth.classList.remove("is-monster", "is-pet");
    targetHealthFill.style.width = "0%";
  }

  function renderHealthPanel() {
    const entity =
      healthPanelEntity && entityMap.has(healthPanelEntity.id) ? healthPanelEntity : null;

    if (!entity || healthPanelTimer <= 0) {
      hideHealthPanel();
      return;
    }

    const ratio = clamp(entity.health / entity.maxHealth, 0, 1);
    targetHealth.classList.remove("is-hidden", "is-monster", "is-pet");
    targetHealth.classList.add(entity.kind === "monster" ? "is-monster" : "is-pet");
    targetHealthName.textContent = entity.name;
    targetHealthValue.textContent = `${Math.max(0, Math.ceil(entity.health))} / ${entity.maxHealth}`;
    targetHealthFill.style.width = `${Math.max(ratio * 100, entity.health > 0 ? 4 : 0)}%`;
  }

  function countEntities(kind) {
    let count = 0;
    entities.forEach(function (entity) {
      if (entity.kind === kind) {
        count += 1;
      }
    });
    return count;
  }

  function getBodyBounds(body) {
    return {
      minX: body.position.x - body.radius,
      maxX: body.position.x + body.radius,
      minY: body.position.y,
      maxY: body.position.y + body.height,
      minZ: body.position.z - body.radius,
      maxZ: body.position.z + body.radius
    };
  }

  function resolveBodyCollisions(body, axis) {
    const searchBounds = getBodyBounds(body);
    const minX = Math.floor(searchBounds.minX);
    const maxX = Math.floor(searchBounds.maxX);
    const minY = Math.floor(searchBounds.minY);
    const maxY = Math.floor(searchBounds.maxY);
    const minZ = Math.floor(searchBounds.minZ);
    const maxZ = Math.floor(searchBounds.maxZ);

    for (let x = minX; x <= maxX; x += 1) {
      for (let y = minY; y <= maxY; y += 1) {
        for (let z = minZ; z <= maxZ; z += 1) {
          if (!isSolid(x, y, z)) {
            continue;
          }

          const bounds = getBodyBounds(body);
          const overlaps =
            bounds.maxX > x &&
            bounds.minX < x + 1 &&
            bounds.maxY > y &&
            bounds.minY < y + 1 &&
            bounds.maxZ > z &&
            bounds.minZ < z + 1;

          if (!overlaps) {
            continue;
          }

          if (axis === "x") {
            if (body.velocity.x > 0) {
              body.position.x = x - body.radius;
            } else if (body.velocity.x < 0) {
              body.position.x = x + 1 + body.radius;
            }
            body.velocity.x = 0;
          } else if (axis === "z") {
            if (body.velocity.z > 0) {
              body.position.z = z - body.radius;
            } else if (body.velocity.z < 0) {
              body.position.z = z + 1 + body.radius;
            }
            body.velocity.z = 0;
          } else if (axis === "y") {
            if (body.velocity.y > 0) {
              body.position.y = y - body.height;
            } else if (body.velocity.y < 0) {
              body.position.y = y + 1;
              body.onGround = true;
            }
            body.velocity.y = 0;
          }
        }
      }
    }
  }

  function intersectsBodyBlock(body, blockX, blockY, blockZ) {
    const bounds = getBodyBounds(body);
    return (
      bounds.maxX > blockX &&
      bounds.minX < blockX + 1 &&
      bounds.maxY > blockY &&
      bounds.minY < blockY + 1 &&
      bounds.maxZ > blockZ &&
      bounds.minZ < blockZ + 1
    );
  }

  function getMoveInput() {
    const input = new THREE.Vector2(0, 0);
    if (keyState.KeyW) {
      input.y += 1;
    }
    if (keyState.KeyS) {
      input.y -= 1;
    }
    if (keyState.KeyA) {
      input.x -= 1;
    }
    if (keyState.KeyD) {
      input.x += 1;
    }
    if (input.lengthSq() > 0) {
      input.normalize();
    }
    return input;
  }

  function updatePlayer(delta) {
    const move = getMoveInput();
    const speed = keyState.ShiftLeft || keyState.ShiftRight ? 8.8 : 5.7;
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);

    player.velocity.x = (move.x * cos - move.y * sin) * speed;
    player.velocity.z = (-move.x * sin - move.y * cos) * speed;
    player.velocity.y -= GRAVITY * delta;

    if ((keyState.Space || keyState.KeyF) && player.onGround) {
      player.velocity.y = JUMP_VELOCITY;
      player.onGround = false;
    }

    player.position.x += player.velocity.x * delta;
    resolveBodyCollisions(player, "x");

    player.position.z += player.velocity.z * delta;
    resolveBodyCollisions(player, "z");

    player.position.y += player.velocity.y * delta;
    player.onGround = false;
    resolveBodyCollisions(player, "y");

    player.position.x = clamp(
      player.position.x,
      -WORLD_HALF_X + player.radius + 0.1,
      WORLD_HALF_X - player.radius - 0.1
    );
    player.position.z = clamp(
      player.position.z,
      -WORLD_HALF_Z + player.radius + 0.1,
      WORLD_HALF_Z - player.radius - 0.1
    );

    if (player.position.y < -8) {
      respawn("你掉出了世界");
    }
  }

  function findWalkableSurface(gridX, gridZ, clearance) {
    if (
      gridX < -WORLD_HALF_X + 1 ||
      gridX > WORLD_HALF_X - 2 ||
      gridZ < -WORLD_HALF_Z + 1 ||
      gridZ > WORLD_HALF_Z - 2
    ) {
      return null;
    }

    for (let y = WORLD_MAX_Y; y >= 0; y -= 1) {
      const blockId = getBlock(gridX, y, gridZ);
      if (blockId === 0 || blockId === 5 || blockId === 6) {
        continue;
      }

      let clear = true;
      for (let offset = 1; offset <= clearance; offset += 1) {
        if (getBlock(gridX, y + offset, gridZ) !== 0) {
          clear = false;
          break;
        }
      }

      if (clear) {
        return {
          x: gridX + 0.5,
          y: y + 1,
          z: gridZ + 0.5,
          blockId
        };
      }
    }

    return null;
  }

  function lerpAngle(current, target, amount) {
    let delta = target - current;
    while (delta > Math.PI) {
      delta -= Math.PI * 2;
    }
    while (delta < -Math.PI) {
      delta += Math.PI * 2;
    }
    return current + delta * amount;
  }

  function refreshEntityRayTargets() {
    entityRayTargets = [];
    entities.forEach(function (entity) {
      entity.hitMeshes.forEach(function (mesh) {
        entityRayTargets.push(mesh);
      });
    });
  }

  function addEntityPart(entity, width, height, depth, x, y, z, color, rotationX) {
    const mesh = new THREE.Mesh(
      getBoxGeometry(width, height, depth),
      getFlatMaterial(color)
    );
    mesh.position.set(x, y, z);
    if (rotationX) {
      mesh.rotation.x = rotationX;
      mesh.userData.baseRotationX = rotationX;
    }
    mesh.userData.entityRef = entity;
    entity.root.add(mesh);
    entity.hitMeshes.push(mesh);
    return mesh;
  }

  function buildSlimeModel(entity, spec) {
    const body = addEntityPart(entity, 0.92, 0.8, 0.92, 0, 0.42, 0, spec.bodyColor);
    addEntityPart(entity, 0.12, 0.12, 0.08, -0.18, 0.45, 0.47, spec.detailColor);
    addEntityPart(entity, 0.12, 0.12, 0.08, 0.18, 0.45, 0.47, spec.detailColor);
    addEntityPart(entity, 0.42, 0.08, 0.08, 0, 0.26, 0.48, spec.accentColor);
    entity.visuals.body = body;
  }

  function buildGolemModel(entity, spec) {
    const body = addEntityPart(entity, 0.94, 1.02, 0.68, 0, 1.02, 0, spec.bodyColor);
    const head = addEntityPart(entity, 0.66, 0.66, 0.66, 0, 1.9, 0.04, spec.accentColor);
    addEntityPart(entity, 0.14, 0.14, 0.08, -0.14, 1.94, 0.38, spec.detailColor);
    addEntityPart(entity, 0.14, 0.14, 0.08, 0.14, 1.94, 0.38, spec.detailColor);
    addEntityPart(entity, 0.24, 0.94, 0.24, -0.62, 1.02, 0, spec.bodyColor);
    addEntityPart(entity, 0.24, 0.94, 0.24, 0.62, 1.02, 0, spec.bodyColor);

    const legA = addEntityPart(entity, 0.28, 0.86, 0.28, -0.2, 0.43, 0, spec.detailColor);
    const legB = addEntityPart(entity, 0.28, 0.86, 0.28, 0.2, 0.43, 0, spec.detailColor);
    entity.visuals.body = body;
    entity.visuals.head = head;
    entity.visuals.legs = [legA, legB];
  }

  function buildFoxModel(entity, spec) {
    const body = addEntityPart(entity, 0.82, 0.54, 1.04, 0, 0.58, 0, spec.bodyColor);
    const head = addEntityPart(entity, 0.56, 0.52, 0.56, 0, 0.84, 0.76, spec.accentColor);
    addEntityPart(entity, 0.12, 0.18, 0.1, -0.16, 1.18, 0.79, spec.bodyColor);
    addEntityPart(entity, 0.12, 0.18, 0.1, 0.16, 1.18, 0.79, spec.bodyColor);
    addEntityPart(entity, 0.1, 0.1, 0.08, -0.14, 0.87, 1.05, spec.detailColor);
    addEntityPart(entity, 0.1, 0.1, 0.08, 0.14, 0.87, 1.05, spec.detailColor);

    const legA = addEntityPart(entity, 0.16, 0.48, 0.16, -0.22, 0.24, 0.32, spec.detailColor);
    const legB = addEntityPart(entity, 0.16, 0.48, 0.16, 0.22, 0.24, 0.32, spec.detailColor);
    const legC = addEntityPart(entity, 0.16, 0.48, 0.16, -0.22, 0.24, -0.32, spec.detailColor);
    const legD = addEntityPart(entity, 0.16, 0.48, 0.16, 0.22, 0.24, -0.32, spec.detailColor);
    const tail = addEntityPart(entity, 0.2, 0.2, 0.66, 0, 0.77, -0.78, spec.bodyColor, 0.46);

    entity.visuals.body = body;
    entity.visuals.head = head;
    entity.visuals.tail = tail;
    entity.visuals.legs = [legA, legB, legC, legD];
  }

  function buildSheepModel(entity, spec) {
    const body = addEntityPart(entity, 0.98, 0.76, 1.16, 0, 0.82, 0, spec.bodyColor);
    const head = addEntityPart(entity, 0.48, 0.48, 0.6, 0, 0.84, 0.86, spec.accentColor);
    addEntityPart(entity, 0.08, 0.08, 0.08, -0.12, 0.88, 1.18, spec.detailColor);
    addEntityPart(entity, 0.08, 0.08, 0.08, 0.12, 0.88, 1.18, spec.detailColor);

    const legA = addEntityPart(entity, 0.18, 0.62, 0.18, -0.26, 0.31, 0.34, spec.accentColor);
    const legB = addEntityPart(entity, 0.18, 0.62, 0.18, 0.26, 0.31, 0.34, spec.accentColor);
    const legC = addEntityPart(entity, 0.18, 0.62, 0.18, -0.26, 0.31, -0.34, spec.accentColor);
    const legD = addEntityPart(entity, 0.18, 0.62, 0.18, 0.26, 0.31, -0.34, spec.accentColor);

    entity.visuals.body = body;
    entity.visuals.head = head;
    entity.visuals.legs = [legA, legB, legC, legD];
  }

  function buildEntityModel(entity) {
    const spec = entity.spec;
    if (spec.model === "slime") {
      buildSlimeModel(entity, spec);
    } else if (spec.model === "golem") {
      buildGolemModel(entity, spec);
    } else if (spec.model === "fox") {
      buildFoxModel(entity, spec);
    } else if (spec.model === "sheep") {
      buildSheepModel(entity, spec);
    }
  }

  function createEntity(typeId, position) {
    const spec = ENTITY_TYPES[typeId];
    const entity = {
      id: nextEntityId++,
      typeId,
      kind: spec.kind,
      name: spec.name,
      spec,
      root: new THREE.Group(),
      hitMeshes: [],
      visuals: {},
      position: position.clone(),
      velocity: new THREE.Vector3(),
      radius: spec.radius,
      height: spec.height,
      onGround: false,
      yaw: Math.random() * Math.PI * 2,
      health: spec.maxHealth,
      maxHealth: spec.maxHealth,
      stateTimer: 0.4 + Math.random() * 1.8,
      idleTimer: 0,
      patrolTarget: position.clone(),
      attackCooldown: 0.3 + Math.random() * 0.6,
      healCooldown: 1 + Math.random() * 2,
      animationTime: Math.random() * Math.PI * 2
    };

    entity.root.position.copy(entity.position);
    buildEntityModel(entity);
    scene.add(entity.root);
    entities.push(entity);
    entityMap.set(entity.id, entity);
    refreshEntityRayTargets();
    return entity;
  }

  function removeEntity(entity) {
    const index = entities.indexOf(entity);
    if (index !== -1) {
      entities.splice(index, 1);
    }
    entityMap.delete(entity.id);
    scene.remove(entity.root);
    if (targetEntity === entity) {
      targetEntity = null;
    }
    if (healthPanelEntity === entity) {
      hideHealthPanel();
    }
    refreshEntityRayTargets();
  }

  function damageEntity(entity, amount) {
    entity.health -= amount;
    if (entity.health <= 0) {
      const notice = entity.kind === "monster"
        ? `你击败了 ${entity.name}`
        : `${entity.name} 倒下了`;
      removeEntity(entity);
      showNotice(notice, 2.6);
      return true;
    }
    return false;
  }

  function healPlayer(amount) {
    player.health = clamp(player.health + amount, 0, player.maxHealth);
  }

  function respawn(reason) {
    player.position.copy(spawnPoint);
    player.velocity.set(0, 0, 0);
    player.health = player.maxHealth;
    player.invulnerability = 1.4;
    if (reason) {
      showNotice(`${reason}，已回到出生点`, 3);
    }
  }

  function damagePlayer(amount, sourceName) {
    if (player.invulnerability > 0) {
      return;
    }

    player.health = clamp(player.health - amount, 0, player.maxHealth);
    player.invulnerability = 0.65;

    if (player.health <= 0) {
      respawn(`${sourceName} 击倒了你`);
      return;
    }

    showNotice(`${sourceName} 对你造成 ${amount} 点伤害`, 1.6);
  }

  function choosePatrolTarget(entity, anchorX, anchorZ, radius) {
    const clearance = Math.ceil(entity.height);
    for (let attempt = 0; attempt < 18; attempt += 1) {
      const angle = Math.random() * Math.PI * 2;
      const distance = 1.2 + Math.random() * radius;
      const gridX = Math.round(
        clamp(anchorX + Math.cos(angle) * distance, -WORLD_HALF_X + 2, WORLD_HALF_X - 3)
      );
      const gridZ = Math.round(
        clamp(anchorZ + Math.sin(angle) * distance, -WORLD_HALF_Z + 2, WORLD_HALF_Z - 3)
      );
      const surface = findWalkableSurface(gridX, gridZ, clearance);
      if (surface) {
        entity.patrolTarget.set(surface.x, surface.y, surface.z);
        return;
      }
    }

    entity.patrolTarget.copy(entity.position);
  }

  function isObstacleAhead(body, dirX, dirZ) {
    if (Math.abs(dirX) + Math.abs(dirZ) < 0.2) {
      return false;
    }

    const aheadX = Math.floor(body.position.x + dirX * (body.radius + 0.55));
    const aheadZ = Math.floor(body.position.z + dirZ * (body.radius + 0.55));
    const footY = Math.floor(body.position.y + 0.1);

    return (
      (isSolid(aheadX, footY, aheadZ) || isSolid(aheadX, footY + 1, aheadZ)) &&
      !isSolid(aheadX, footY + 2, aheadZ)
    );
  }

  function findSpawnPosition(typeId) {
    const spec = ENTITY_TYPES[typeId];
    const clearance = Math.ceil(spec.height);

    for (let attempt = 0; attempt < 90; attempt += 1) {
      const nearSpawn = spec.kind === "pet";
      const minRadius = nearSpawn ? 4 : 8;
      const maxRadius = nearSpawn ? 10 : 15;
      const angle = Math.random() * Math.PI * 2;
      const distance = minRadius + Math.random() * (maxRadius - minRadius);
      const gridX = Math.round(
        clamp(spawnPoint.x + Math.cos(angle) * distance, -WORLD_HALF_X + 2, WORLD_HALF_X - 3)
      );
      const gridZ = Math.round(
        clamp(spawnPoint.z + Math.sin(angle) * distance, -WORLD_HALF_Z + 2, WORLD_HALF_Z - 3)
      );
      const surface = findWalkableSurface(gridX, gridZ, clearance);
      if (!surface) {
        continue;
      }

      if (spec.kind === "monster" && surface.blockId === 4 && Math.random() > 0.2) {
        continue;
      }

      const tooCloseToPlayer =
        flatDistance(surface.x, surface.z, player.position.x, player.position.z) <
        (spec.kind === "monster" ? 5 : 2.8);
      if (tooCloseToPlayer) {
        continue;
      }

      const overlapsEntity = entities.some(function (entity) {
        return (
          flatDistance(surface.x, surface.z, entity.position.x, entity.position.z) <
          entity.radius + spec.radius + 0.8
        );
      });

      if (!overlapsEntity) {
        return new THREE.Vector3(surface.x, surface.y, surface.z);
      }
    }

    return null;
  }

  function populateEntities() {
    while (entities.length > 0) {
      removeEntity(entities[0]);
    }

    for (let i = 0; i < DESIRED_POPULATION.monster; i += 1) {
      const typeId = MONSTER_TYPE_IDS[Math.floor(Math.random() * MONSTER_TYPE_IDS.length)];
      const position = findSpawnPosition(typeId);
      if (position) {
        createEntity(typeId, position);
      }
    }

    for (let i = 0; i < DESIRED_POPULATION.pet; i += 1) {
      const typeId = PET_TYPE_IDS[Math.floor(Math.random() * PET_TYPE_IDS.length)];
      const position = findSpawnPosition(typeId);
      if (position) {
        createEntity(typeId, position);
      }
    }

    showNotice("世界已自动生成怪兽和宠物", 3.2);
  }

  function maintainPopulation(delta) {
    spawnMaintenanceTimer -= delta;
    if (spawnMaintenanceTimer > 0) {
      return;
    }

    spawnMaintenanceTimer = 5;

    while (countEntities("monster") < DESIRED_POPULATION.monster) {
      const typeId = MONSTER_TYPE_IDS[Math.floor(Math.random() * MONSTER_TYPE_IDS.length)];
      const position = findSpawnPosition(typeId);
      if (!position) {
        break;
      }
      createEntity(typeId, position);
    }

    while (countEntities("pet") < DESIRED_POPULATION.pet) {
      const typeId = PET_TYPE_IDS[Math.floor(Math.random() * PET_TYPE_IDS.length)];
      const position = findSpawnPosition(typeId);
      if (!position) {
        break;
      }
      createEntity(typeId, position);
    }
  }

  function updateEntityMotion(entity, delta, dirX, dirZ) {
    const moveAmount = Math.hypot(dirX, dirZ);
    const spec = entity.spec;
    const desiredX = moveAmount > 0 ? (dirX / moveAmount) * spec.speed : 0;
    const desiredZ = moveAmount > 0 ? (dirZ / moveAmount) * spec.speed : 0;
    const blend = Math.min(1, delta * 5.2);

    entity.velocity.x = THREE.MathUtils.lerp(entity.velocity.x, desiredX, blend);
    entity.velocity.z = THREE.MathUtils.lerp(entity.velocity.z, desiredZ, blend);
    entity.velocity.y -= ENTITY_GRAVITY * delta;

    if (entity.onGround && moveAmount > 0.15 && isObstacleAhead(entity, dirX, dirZ)) {
      entity.velocity.y = spec.jumpVelocity;
      entity.onGround = false;
    }

    entity.position.x += entity.velocity.x * delta;
    resolveBodyCollisions(entity, "x");

    entity.position.z += entity.velocity.z * delta;
    resolveBodyCollisions(entity, "z");

    entity.position.y += entity.velocity.y * delta;
    entity.onGround = false;
    resolveBodyCollisions(entity, "y");

    entity.position.x = clamp(
      entity.position.x,
      -WORLD_HALF_X + entity.radius + 0.1,
      WORLD_HALF_X - entity.radius - 0.1
    );
    entity.position.z = clamp(
      entity.position.z,
      -WORLD_HALF_Z + entity.radius + 0.1,
      WORLD_HALF_Z - entity.radius - 0.1
    );

    if (moveAmount > 0.08) {
      const targetYaw = Math.atan2(dirX, dirZ);
      entity.yaw = lerpAngle(entity.yaw, targetYaw, Math.min(1, delta * 6));
    }

    if (entity.position.y < -8) {
      const position = findSpawnPosition(entity.typeId);
      if (position) {
        entity.position.copy(position);
        entity.velocity.set(0, 0, 0);
      }
    }

    return moveAmount;
  }

  function animateEntity(entity, delta, moveAmount) {
    entity.animationTime += delta * (moveAmount > 0.08 ? 7 : 2.4);

    if (entity.visuals.body && entity.spec.model === "slime") {
      entity.visuals.body.position.y = 0.42 + Math.sin(entity.animationTime * 2.2) * 0.03;
      entity.visuals.body.scale.y = 1 + Math.sin(entity.animationTime * 4.8) * 0.08;
    }

    if (entity.visuals.legs && entity.visuals.legs.length > 0) {
      entity.visuals.legs.forEach(function (leg, index) {
        const phase = index % 2 === 0 ? 0 : Math.PI;
        leg.rotation.x = Math.sin(entity.animationTime * 3.6 + phase) * moveAmount * 0.7;
      });
    }

    if (entity.visuals.tail) {
      const baseRotation = entity.visuals.tail.userData.baseRotationX || 0;
      entity.visuals.tail.rotation.x = baseRotation + Math.sin(entity.animationTime * 2.8) * 0.18;
    }

    entity.root.position.copy(entity.position);
    entity.root.rotation.y = entity.yaw;
  }

  function updateMonsterAI(entity, delta) {
    const spec = entity.spec;
    entity.stateTimer -= delta;
    entity.attackCooldown = Math.max(0, entity.attackCooldown - delta);

    const dx = player.position.x - entity.position.x;
    const dz = player.position.z - entity.position.z;
    const dy = Math.abs(player.position.y - entity.position.y);
    const distance = Math.hypot(dx, dz);

    let dirX = 0;
    let dirZ = 0;

    if (distance < spec.chaseRange && dy < 3.2) {
      dirX = dx;
      dirZ = dz;
      if (distance < spec.attackRange && dy < 1.4 && entity.attackCooldown <= 0) {
        damagePlayer(spec.attackDamage, entity.name);
        entity.attackCooldown = spec.attackCooldown;
      }
    } else {
      if (entity.idleTimer > 0) {
        entity.idleTimer -= delta;
      } else {
        if (entity.stateTimer <= 0 || flatDistance(
          entity.position.x,
          entity.position.z,
          entity.patrolTarget.x,
          entity.patrolTarget.z
        ) < 0.45) {
          choosePatrolTarget(entity, entity.position.x, entity.position.z, 5.5);
          entity.stateTimer = 1.3 + Math.random() * 2.2;
          if (Math.random() > 0.72) {
            entity.idleTimer = 0.4 + Math.random() * 0.9;
          }
        }

        dirX = entity.patrolTarget.x - entity.position.x;
        dirZ = entity.patrolTarget.z - entity.position.z;
      }
    }

    const moveAmount = updateEntityMotion(entity, delta, dirX, dirZ);
    animateEntity(entity, delta, moveAmount);
  }

  function updatePetAI(entity, delta) {
    const spec = entity.spec;
    entity.stateTimer -= delta;
    entity.healCooldown -= delta;

    const dx = player.position.x - entity.position.x;
    const dz = player.position.z - entity.position.z;
    const distance = Math.hypot(dx, dz);

    let dirX = 0;
    let dirZ = 0;

    if (distance > spec.comfortRange && distance < spec.followRange) {
      dirX = dx;
      dirZ = dz;
    } else if (distance <= spec.comfortRange) {
      if (entity.stateTimer <= 0) {
        choosePatrolTarget(entity, player.position.x, player.position.z, 3);
        entity.stateTimer = 1.2 + Math.random() * 1.4;
      }
      dirX = entity.patrolTarget.x - entity.position.x;
      dirZ = entity.patrolTarget.z - entity.position.z;
    } else {
      if (entity.stateTimer <= 0 || flatDistance(
        entity.position.x,
        entity.position.z,
        entity.patrolTarget.x,
        entity.patrolTarget.z
      ) < 0.45) {
        choosePatrolTarget(entity, entity.position.x, entity.position.z, 4.5);
        entity.stateTimer = 1.6 + Math.random() * 2.4;
      }
      dirX = entity.patrolTarget.x - entity.position.x;
      dirZ = entity.patrolTarget.z - entity.position.z;
    }

    if (distance < 2.2 && player.health < player.maxHealth && entity.healCooldown <= 0) {
      healPlayer(spec.healAmount);
      entity.healCooldown = spec.healCooldown;
    }

    const moveAmount = updateEntityMotion(entity, delta, dirX, dirZ);
    animateEntity(entity, delta, moveAmount);
  }

  function updateEntities(delta) {
    maintainPopulation(delta);

    entities.slice().forEach(function (entity) {
      if (entity.kind === "monster") {
        updateMonsterAI(entity, delta);
      } else {
        updatePetAI(entity, delta);
      }
    });
  }

  function intersectsAnyEntity(blockX, blockY, blockZ) {
    return entities.some(function (entity) {
      return intersectsBodyBlock(entity, blockX, blockY, blockZ);
    });
  }

  function syncCamera() {
    camera.position.set(
      player.position.x,
      player.position.y + player.eyeHeight,
      player.position.z
    );
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;
  }

  function updateStatus() {
    const coords = [
      player.position.x.toFixed(1),
      player.position.y.toFixed(1),
      player.position.z.toFixed(1)
    ].join(", ");
    const targetLabel = targetEntity
      ? `瞄准: ${targetEntity.name} (${targetEntity.health}/${targetEntity.maxHealth})`
      : targetBlock
        ? `瞄准: ${BLOCKS[targetBlock.blockId].name}`
        : "瞄准: 无";
    const counts = `怪兽 ${countEntities("monster")} / 宠物 ${countEntities("pet")}`;
    const health = `生命 ${Math.ceil(player.health)}/${player.maxHealth}`;
    const mode = notificationTimer > 0
      ? `事件: ${notificationText}`
      : pointerLocked
        ? "已捕获鼠标"
        : "点击开始进入";

    statusText.textContent =
      `坐标 ${coords}\n${health}\n${counts}\n${targetLabel}\n当前方块: ${BLOCKS[selectedBlockId].name}\n${mode}`;
  }

  function updateLookTarget() {
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);

    const blockHit = raycaster.intersectObjects(renderMeshes, false).find(function (hit) {
      return hit.distance <= REACH;
    });
    const entityHit = raycaster.intersectObjects(entityRayTargets, false).find(function (hit) {
      return hit.distance <= REACH && hit.object.userData.entityRef;
    });

    const nearestBlockDistance = blockHit ? blockHit.distance : Infinity;
    const nearestEntityDistance = entityHit ? entityHit.distance : Infinity;

    targetBlock = null;
    targetEntity = null;
    blockHighlight.visible = false;
    entityHighlight.visible = false;

    if (nearestEntityDistance < nearestBlockDistance) {
      const entity = entityHit.object.userData.entityRef;
      if (!entityMap.has(entity.id)) {
        return;
      }
      targetEntity = entity;
      rememberHealthTarget(entity, 0.2);
      entityHighlight.visible = true;
      entityHighlight.position.set(
        entity.position.x,
        entity.position.y + entity.height * 0.5,
        entity.position.z
      );
      entityHighlight.scale.set(
        entity.radius * 2.2,
        entity.height * 1.02,
        entity.radius * 2.2
      );
      return;
    }

    if (!blockHit || blockHit.instanceId === undefined) {
      return;
    }

    const position = blockHit.object.userData.positions[blockHit.instanceId];
    targetBlock = {
      x: position[0],
      y: position[1],
      z: position[2],
      normal: blockHit.face ? blockHit.face.normal.clone() : new THREE.Vector3(),
      blockId: getBlock(position[0], position[1], position[2])
    };

    blockHighlight.visible = true;
    blockHighlight.position.set(position[0] + 0.5, position[1] + 0.5, position[2] + 0.5);
  }

  function attackTargetEntity() {
    if (!targetEntity) {
      return;
    }

    const attackedEntity = targetEntity;
    rememberHealthTarget(attackedEntity, 1.8);
    damageEntity(attackedEntity, PLAYER_ATTACK_DAMAGE);
    updateLookTarget();
    updateStatus();
  }

  function removeTargetBlock() {
    if (targetEntity) {
      attackTargetEntity();
      return;
    }

    if (!targetBlock) {
      return;
    }

    setBlock(targetBlock.x, targetBlock.y, targetBlock.z, 0);
    rebuildWorld();
    updateLookTarget();
    updateStatus();
  }

  function placeBlock() {
    if (targetEntity || !targetBlock) {
      return;
    }

    const placeX = targetBlock.x + Math.round(targetBlock.normal.x);
    const placeY = targetBlock.y + Math.round(targetBlock.normal.y);
    const placeZ = targetBlock.z + Math.round(targetBlock.normal.z);

    if (placeY < 0 || placeY > WORLD_MAX_Y || isSolid(placeX, placeY, placeZ)) {
      return;
    }

    if (intersectsBodyBlock(player, placeX, placeY, placeZ) || intersectsAnyEntity(placeX, placeY, placeZ)) {
      return;
    }

    setBlock(placeX, placeY, placeZ, selectedBlockId);
    rebuildWorld();
    updateLookTarget();
    updateStatus();
  }

  function cycleSelection(direction) {
    const currentIndex = SELECTABLE_BLOCKS.indexOf(selectedBlockId);
    const nextIndex =
      (currentIndex + direction + SELECTABLE_BLOCKS.length) % SELECTABLE_BLOCKS.length;
    selectedBlockId = SELECTABLE_BLOCKS[nextIndex];
    refreshToolbar();
    updateStatus();
  }

  function selectByNumber(number) {
    const blockId = SELECTABLE_BLOCKS[number - 1];
    if (!blockId) {
      return;
    }
    selectedBlockId = blockId;
    refreshToolbar();
    updateStatus();
  }

  function handlePointerLockChange() {
    pointerLocked = document.pointerLockElement === renderer.domElement;
    startPanel.classList.toggle("hidden", pointerLocked);
    updateStatus();
  }

  function initializeEvents() {
    startButton.addEventListener("click", function () {
      renderer.domElement.requestPointerLock();
    });

    document.addEventListener("pointerlockchange", handlePointerLockChange);

    document.addEventListener("mousemove", function (event) {
      if (!pointerLocked) {
        return;
      }

      player.yaw -= event.movementX * 0.0025;
      player.pitch -= event.movementY * 0.002;
      player.pitch = clamp(player.pitch, -Math.PI / 2 + 0.05, Math.PI / 2 - 0.05);
    });

    window.addEventListener("keydown", function (event) {
      keyState[event.code] = true;
      if (/^Digit[1-6]$/.test(event.code)) {
        selectByNumber(Number(event.code.replace("Digit", "")));
      }
      if (event.code === "KeyR") {
        respawn("你主动回到了出生点");
      }
    });

    window.addEventListener("keyup", function (event) {
      keyState[event.code] = false;
    });

    window.addEventListener(
      "wheel",
      function (event) {
        event.preventDefault();
        cycleSelection(event.deltaY > 0 ? 1 : -1);
      },
      { passive: false }
    );

    renderer.domElement.addEventListener("mousedown", function (event) {
      if (!pointerLocked) {
        return;
      }

      if (event.button === 0) {
        removeTargetBlock();
      } else if (event.button === 2) {
        placeBlock();
      } else if (event.button === 1 && targetBlock) {
        selectedBlockId = targetBlock.blockId;
        refreshToolbar();
        updateStatus();
      }
    });

    renderer.domElement.addEventListener("contextmenu", function (event) {
      event.preventDefault();
    });

    window.addEventListener("resize", function () {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.033);

    if (pointerLocked) {
      updatePlayer(delta);
    }

    player.invulnerability = Math.max(0, player.invulnerability - delta);
    notificationTimer = Math.max(0, notificationTimer - delta);
    healthPanelTimer = Math.max(0, healthPanelTimer - delta);

    updateEntities(delta);
    sunPivot.rotation.y += delta * 0.08;
    syncCamera();
    updateLookTarget();
    renderHealthPanel();
    updateStatus();
    renderer.render(scene, camera);
  }

  function boot() {
    createMaterials();
    setupToolbar();
    generateTerrain();
    rebuildWorld();
    populateEntities();
    respawn();
    syncCamera();
    initializeEvents();
    updateStatus();
    animate();
  }

  boot();
})();
