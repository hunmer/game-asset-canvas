/* ProtoCraft UI — 13a2-srpg-presets.js：按游戏类型分组的页面预设（先加载 13a，再加载 13b）
   - 13a 的 10 个通用预设未标 group → 归入「通用」
   - 本文件向 PAGE_PRESETS 追加「战棋 / SRPG」分组：地图战斗 / 行动菜单 / 战斗预测 / 单位状态 / 出击准备 / 章节地图
   所有 build() 返回元素数组（createShapeElement / createComponentElement，见 06-elements.js） */
    const PAGE_PRESET_GROUPS = ['通用', '战棋 / SRPG'];
    function presetGroupOf(preset) { return preset.group || '通用'; }

    /* —— 小工具：减少 build() 里的重复样板 —— */
    const SRPG = {
      panel: '#1E293B', line: '#334155', deep: '#0B1220', dark: '#0F172A',
      text: '#F8FAFC', sub: '#94A3B8', muted: '#64748B',
      ally: '#3B82F6', enemy: '#EF4444', gold: '#F59E0B', green: '#10B981', purple: '#8B5CF6'
    };

    function srpgRect(els, x, y, w, h, fill, stroke, radius, name, extra) {
      const r = createShapeElement('rect', x, y, w, h, Object.assign({
        fill, stroke: stroke || 'transparent', strokeWidth: stroke ? 2 : 0,
        radius: radius || 0, name: name || '面板'
      }, extra || {}));
      els.push(r);
      return r;
    }

    function srpgText(els, x, y, w, h, text, size, color, opts) {
      const o = opts || {};
      const t = createShapeElement('text', x, y, w, h, {
        text, fontSize: size, textColor: color,
        fontWeight: o.weight || '500', textAlign: o.align || 'left', name: o.name || text.slice(0, 12)
      });
      els.push(t);
      return t;
    }

    function srpgBtn(els, x, y, w, h, text, opts) {
      const o = opts || {};
      const b = createComponentElement('button', x, y, w, h);
      b.text = text; b.radius = o.radius ?? 10; b.fontSize = o.size || 14; b.name = o.name || text;
      if (o.variant === 'primary') { b.fill = o.fill || SRPG.ally; b.stroke = o.stroke || '#93C5FD'; b.textColor = '#FFFFFF'; }
      else if (o.variant === 'danger') { b.fill = SRPG.dark; b.variant = 'outline'; b.stroke = SRPG.enemy; b.textColor = '#FCA5A5'; }
      else if (o.variant === 'gold') { b.fill = SRPG.gold; b.stroke = '#FCD34D'; b.textColor = '#0F172A'; }
      else { b.variant = 'outline'; b.fill = o.fill || SRPG.dark; b.stroke = o.stroke || '#475569'; b.textColor = o.textColor || '#E2E8F0'; }
      return b;
    }

    function srpgBadge(els, x, y, w, text, fill, stroke, color, name) {
      const b = createComponentElement('badge', x, y, w, 26);
      b.text = text; b.fill = fill; b.stroke = stroke; b.textColor = color; b.fontSize = 12; b.name = name || text;
      els.push(b);
      return b;
    }

    /* 棋盘单位：方形头像 + 头顶名字 + 脚下血条；faction 'ally' | 'enemy' */
    function srpgUnit(els, cx, cy, size, u) {
      const s = size || 48;
      const color = u.faction === 'enemy' ? SRPG.enemy : SRPG.ally;
      const av = createComponentElement('avatar', cx - s / 2, cy - s / 2, s, s);
      av.variant = 'rounded'; av.radius = Math.round(s * 0.28);
      av.text = u.ch; av.fill = u.faction === 'enemy' ? '#451A1A' : '#172554';
      av.stroke = u.active ? SRPG.gold : color; av.strokeWidth = u.active ? 4 : 2.5;
      av.name = `${u.faction === 'enemy' ? '敌方' : '我方'}单位 · ${u.name}`;
      els.push(av);
      const hp = createComponentElement('hpbar', cx - s / 2, cy + s / 2 - 6, s, 8);
      hp.text = ''; hp.percent = u.percent; hp.fill = u.faction === 'enemy' ? SRPG.enemy : SRPG.green;
      hp.stroke = '#0B1220'; hp.strokeWidth = 1; hp.radius = 3; hp.name = `${u.name} 血条`;
      els.push(hp);
      const nm = createShapeElement('text', cx - 60, cy - s / 2 - 20, 120, 18, {
        text: u.name, fontSize: 11, textColor: u.active ? '#FDE047' : SRPG.text, fontWeight: '600', textAlign: 'center', name: `${u.name} 名牌`
      });
      els.push(nm);
      if (u.active) {
        const arrow = createShapeElement('polygon', cx - 10, cy - s / 2 - 40, 20, 14, {
          points: [[0, 0], [20, 0], [10, 14]], fill: SRPG.gold, stroke: 'transparent', strokeWidth: 0, name: '当前行动单位标记'
        });
        els.push(arrow);
      }
      return av;
    }

    /* 行动菜单/预测弹窗共用的淡色棋盘底纹 */
    function srpgBackdropGrid(els) {
      const cell = 96;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 14; c++) {
          srpgRect(els, c * cell, r * cell, cell, cell, r % 2 === c % 2 ? 'rgba(30,41,59,0.55)' : 'rgba(15,23,42,0.55)', null, 0, '背景棋盘格');
        }
      }
      srpgRect(els, 0, 0, 1280, 720, 'rgba(2,6,23,0.6)', null, 0, '遮罩');
    }

    /* 地形字符 → 颜色 */
    const SRPG_TERRAIN = {
      '.': { fill: '#1E293B', stroke: '#334155', name: '平地', def: 0, avoid: 0 },
      'F': { fill: '#14532D', stroke: '#166534', name: '森林', def: 2, avoid: 20 },
      'W': { fill: '#0C4A6E', stroke: '#0E7490', name: '河流', def: 0, avoid: 0, block: true },
      'M': { fill: '#3F3F46', stroke: '#52525B', name: '山地', def: 4, avoid: 30, block: true },
      'R': { fill: '#292524', stroke: '#44403C', name: '道路', def: 0, avoid: 0 },
      'B': { fill: '#78350F', stroke: '#B45309', name: '桥', def: 0, avoid: 0 }
    };

    PAGE_PRESETS.push(
      /* ====================================================================
         战棋 / SRPG · 地图战斗：棋盘 + 地形 + 移动/攻击范围 + 回合轴 + 单位信息
         ==================================================================== */
      {
        id: 'srpg-battle-map', name: '战棋 · 地图战斗', desc: '棋盘地形 · 移动/攻击范围 · 回合轴 · 行动指令',
        group: '战棋 / SRPG',
        canvasW: 1280, canvasH: 720, canvasBg: '#0B1220', ratio: '16:9',
        icon: `<svg viewBox="0 0 64 36" class="w-full h-full"><rect width="64" height="36" rx="4" fill="#0B1220"/><rect x="6" y="6" width="52" height="24" fill="#1E293B" stroke="#334155" stroke-width="0.8"/><path d="M6 18 h52 M23 6 v24 M40 6 v24 M57 6 v24 M6 12 h52 M6 24 h52" stroke="#334155" stroke-width="0.8"/><rect x="23" y="12" width="17" height="12" fill="rgba(59,130,246,0.35)" stroke="#60A5FA" stroke-width="0.8"/><rect x="40" y="18" width="17" height="12" fill="rgba(239,68,68,0.35)" stroke="#F87171" stroke-width="0.8"/><rect x="26" y="13" width="7" height="7" rx="1.5" fill="#2563EB" stroke="#93C5FD" stroke-width="0.8"/><rect x="44" y="20" width="7" height="7" rx="1.5" fill="#7F1D1D" stroke="#EF4444" stroke-width="0.8"/><rect x="0" y="32" width="64" height="4" fill="#0F172A"/></svg>`,
        build() {
          const els = [];
          // 顶栏：回合阶段 + 行动顺序轴 + 胜利条件 + 菜单
          srpgRect(els, 0, 0, 1280, 48, SRPG.dark, SRPG.line, 0, '顶栏');
          srpgBadge(els, 16, 11, 196, '第 3 回合 · 我方阶段', '#1E3A8A', SRPG.ally, '#BFDBFE', '回合阶段');
          const order = [
            { ch: '艾', a: true }, { ch: '兽', a: false }, { ch: '雷', a: true }, { ch: '弓', a: false },
            { ch: '米', a: true }, { ch: '骷', a: false }, { ch: '加', a: true }, { ch: '沃', a: false }
          ];
          order.forEach((o, i) => {
            const av = createComponentElement('avatar', 236 + i * 40, 8, 32, 32);
            av.variant = 'rounded'; av.radius = 8; av.text = o.ch;
            av.fill = o.a ? '#172554' : '#451A1A'; av.stroke = o.a ? SRPG.ally : SRPG.enemy; av.strokeWidth = 2;
            av.opacity = i === 0 ? 1 : 0.7; av.name = `行动顺序 ${i + 1} · ${o.ch}`;
            els.push(av);
          });
          srpgText(els, 580, 14, 460, 22, '胜利条件：击破敌将沃尔夫      失败条件：艾莉娅阵亡      剩余回合 9/12', 12, SRPG.sub, { name: '胜负条件' });
          els.push(srpgBtn(els, 1176, 8, 88, 32, '菜单', { size: 13, name: '菜单按钮' }));

          // 棋盘：17×8 格，64px
          const OX = 96, OY = 112, C = 64, COLS = 17, ROWS = 8;
          const map = [
            '.....F...W...M...',
            '...F.F...W...M...',
            '..RRRRRRBBRRRRR..',
            '.....F...W....F..',
            '....FF...W...FF..',
            '...F.....W.......',
            '.........W....M..',
            '..R.RR...W...R...'
          ];
          const unitAt = { '5,4': 1, '4,5': 1, '7,3': 1, '3,3': 1, '7,5': 1, '8,4': 1, '9,2': 1, '14,3': 1 };
          for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
              const t = SRPG_TERRAIN[map[r][c]] || SRPG_TERRAIN['.'];
              srpgRect(els, OX + c * C, OY + r * C, C, C, t.fill, t.stroke, 0, `地形 ${t.name} (${c},${r})`, { strokeWidth: 1 });
              if (t.name === '森林') {
                srpgRect(els, OX + c * C + 20, OY + r * C + 14, 24, 24, '#166534', null, 12, `树冠 (${c},${r})`);
                srpgRect(els, OX + c * C + 29, OY + r * C + 34, 6, 16, '#422006', null, 0, `树干 (${c},${r})`);
              } else if (t.name === '山地') {
                els.push(createShapeElement('triangle', OX + c * C + 8, OY + r * C + 14, 48, 44, { fill: '#52525B', stroke: '#71717A', strokeWidth: 1.5, name: `山峰 (${c},${r})` }));
              } else if (t.name === '河流') {
                srpgRect(els, OX + c * C + 12, OY + r * C + 24, 40, 6, '#0E7490', null, 3, `水纹 (${c},${r})`);
                srpgRect(els, OX + c * C + 20, OY + r * C + 40, 28, 5, '#0E7490', null, 3, `水纹 (${c},${r})`);
              }
            }
          }
          // 选中单位 (5,4) 的移动范围：曼哈顿距离 ≤4，排除河流/山地；攻击范围：相邻的敌方格
          const center = { c: 5, r: 4 };
          const inRange = (c, r) => Math.abs(c - center.c) + Math.abs(r - center.r) <= 4 && map[r][c] !== 'W' && map[r][c] !== 'M';
          for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
              if ((c === center.c && r === center.r) || !inRange(c, r)) continue;
              srpgRect(els, OX + c * C + 2, OY + r * C + 2, C - 4, C - 4, 'rgba(59,130,246,0.22)', '#60A5FA', 4, `移动范围 (${c},${r})`, { strokeWidth: 1.5 });
            }
          }
          [[7, 5], [8, 4], [6, 5], [6, 4]].forEach(([c, r]) => {
            srpgRect(els, OX + c * C + 2, OY + r * C + 2, C - 4, C - 4, 'rgba(239,68,68,0.28)', '#F87171', 4, `攻击范围 (${c},${r})`, { strokeWidth: 1.5 });
          });
          srpgRect(els, OX + 5 * C + 1, OY + 4 * C + 1, C - 2, C - 2, 'transparent', '#FDE047', 2, '光标 · 选中格', { strokeWidth: 3 });
          // 单位
          const tileC = (c, r) => ({ x: OX + c * C + C / 2, y: OY + r * C + C / 2 });
          const units = [
            { c: 5, r: 4, ch: '艾', name: '艾莉娅', percent: 0.9, active: true },
            { c: 4, r: 5, ch: '雷', name: '雷恩', percent: 1 },
            { c: 7, r: 3, ch: '米', name: '米拉', percent: 0.85 },
            { c: 3, r: 3, ch: '加', name: '加雷斯', percent: 1 },
            { c: 7, r: 5, ch: '骷', name: '骷髅兵', percent: 0.7, faction: 'enemy' },
            { c: 8, r: 4, ch: '兽', name: '兽人', percent: 0.9, faction: 'enemy' },
            { c: 9, r: 2, ch: '弓', name: '弓手', percent: 0.6, faction: 'enemy' },
            { c: 14, r: 3, ch: '沃', name: '敌将 · 沃尔夫', percent: 1, faction: 'enemy', boss: true }
          ];
          units.forEach(u => {
            const p = tileC(u.c, u.r);
            srpgUnit(els, p.x, p.y, u.boss ? 54 : 48, u);
            if (u.boss) srpgBadge(els, p.x - 30, p.y - 56, 60, '★ 将', '#7F1D1D', SRPG.gold, '#FDE047', '敌将标记');
          });
          // 底栏：选中单位信息 + 行动指令
          srpgRect(els, 0, 640, 1280, 80, SRPG.dark, SRPG.line, 0, '底栏');
          const hero = createComponentElement('avatar', 24, 652, 56, 56);
          hero.variant = 'rounded'; hero.radius = 14; hero.text = '艾'; hero.fill = '#172554'; hero.stroke = SRPG.ally; hero.name = '选中单位头像';
          els.push(hero);
          srpgText(els, 92, 646, 240, 22, '艾莉娅 · Lv.12 剑士', 15, SRPG.text, { weight: '700', name: '选中单位名' });
          const hp = createComponentElement('hpbar', 92, 674, 200, 18);
          hp.text = 'HP 38 / 42'; hp.percent = 0.9; hp.fill = SRPG.green; hp.fontSize = 11; hp.name = '选中单位 HP';
          els.push(hp);
          srpgText(els, 316, 646, 300, 20, '移动 5   攻击 18   命中 92   回避 31', 12, SRPG.sub, { name: '选中单位能力' });
          srpgText(els, 316, 670, 400, 20, '地形：森林   防御 +2   回避 +20%', 12, '#BBF7D0', { name: '地形效果' });
          els.push(srpgBtn(els, 920, 656, 104, 40, '攻击', { variant: 'primary', size: 14 }));
          els.push(srpgBtn(els, 1036, 656, 104, 40, '待机', { size: 14 }));
          els.push(srpgBtn(els, 1152, 656, 112, 40, '结束回合', { variant: 'danger', size: 13 }));
          return els;
        }
      },

      /* ====================================================================
         战棋 / SRPG · 行动菜单：选中单位卡 + 指令列表 + 说明 + 预测摘要 + 可攻击目标
         ==================================================================== */
      {
        id: 'srpg-action-menu', name: '战棋 · 行动菜单', desc: '指令列表 · 技能说明 · 预测摘要 · 目标列表',
        group: '战棋 / SRPG',
        canvasW: 1280, canvasH: 720, canvasBg: '#0B1220', ratio: '16:9',
        icon: `<svg viewBox="0 0 64 36" class="w-full h-full"><rect width="64" height="36" rx="4" fill="#0B1220"/><rect x="4" y="6" width="14" height="24" rx="2" fill="#1E293B" stroke="#3B82F6" stroke-width="0.8"/><rect x="22" y="7" width="16" height="5" rx="1.5" fill="#2563EB"/><rect x="22" y="14" width="16" height="5" rx="1.5" fill="#0F172A" stroke="#475569" stroke-width="0.6"/><rect x="22" y="21" width="16" height="5" rx="1.5" fill="#0F172A" stroke="#475569" stroke-width="0.6"/><rect x="42" y="7" width="18" height="9" rx="1.5" fill="#0F172A" stroke="#334155" stroke-width="0.6"/><rect x="44" y="10" width="6" height="3" rx="1" fill="#10B981"/><rect x="52" y="10" width="6" height="3" rx="1" fill="#F59E0B"/><rect x="42" y="19" width="18" height="11" rx="1.5" fill="#0F172A" stroke="#334155" stroke-width="0.6"/><rect x="44" y="22" width="14" height="2" rx="1" fill="#E2E8F0"/><rect x="44" y="26" width="10" height="2" rx="1" fill="#64748B"/></svg>`,
        build() {
          const els = [];
          srpgBackdropGrid(els);
          srpgText(els, 48, 36, 300, 40, '选择行动', 24, SRPG.text, { weight: '700', name: '标题' });
          srpgBadge(els, 220, 44, 150, '艾莉娅 · 行动中', '#1E3A8A', SRPG.ally, '#BFDBFE');
          srpgText(els, 960, 46, 272, 20, 'Esc 取消    Enter 确认', 12, SRPG.muted, { align: 'right', name: '快捷键提示' });

          // 左：行动单位卡
          srpgRect(els, 48, 160, 300, 400, SRPG.panel, SRPG.ally, 16, '行动单位卡', { strokeWidth: 2 });
          const av = createComponentElement('avatar', 150, 184, 96, 96);
          av.variant = 'rounded'; av.radius = 24; av.text = '艾'; av.fill = '#172554'; av.stroke = '#93C5FD'; av.strokeWidth = 3; av.name = '艾莉娅头像';
          els.push(av);
          srpgText(els, 48, 290, 300, 28, '艾莉娅', 20, SRPG.text, { align: 'center', weight: '700' });
          srpgBadge(els, 108, 326, 180, 'Lv.12 剑士 · 我方', '#0F172A', '#475569', '#CBD5E1', '职业');
          const hp = createComponentElement('hpbar', 80, 372, 236, 22);
          hp.text = 'HP 38 / 42'; hp.percent = 0.9; hp.fill = SRPG.green; hp.name = 'HP';
          els.push(hp);
          srpgText(els, 80, 408, 236, 18, '攻击 18        防御 12', 13, '#CBD5E1', { name: '能力 1' });
          srpgText(els, 80, 432, 236, 18, '命中 92        回避 31', 13, '#CBD5E1', { name: '能力 2' });
          srpgText(els, 80, 456, 236, 18, '移动 5          技能 3', 13, '#CBD5E1', { name: '能力 3' });
          srpgBadge(els, 80, 494, 124, '🛡 地形加成 +2', '#14532D', '#22C55E', '#BBF7D0', '状态 · 地形');
          srpgBadge(els, 212, 494, 104, '⚡ 加速', '#1E3A8A', SRPG.ally, '#BFDBFE', '状态 · 加速');
          const exp = createComponentElement('progressbar', 80, 536, 236, 14);
          exp.text = 'EXP 70 / 100'; exp.percent = 0.7; exp.fill = SRPG.purple; exp.fontSize = 11; exp.name = '经验进度';
          els.push(exp);

          // 中：指令列表
          const cmds = [
            { t: '⚔️  攻击', sel: true }, { t: '✨  技能' }, { t: '🧪  道具' }, { t: '💤  待机' }, { t: '↩️  取消' }
          ];
          cmds.forEach((c, i) => {
            els.push(srpgBtn(els, 420, 200 + i * 68, 220, 56, c.t, c.sel
              ? { variant: 'primary', size: 16, name: `指令 · ${c.t}` }
              : { size: 15, name: `指令 · ${c.t}` }));
          });

          // 右上：说明
          srpgRect(els, 668, 200, 440, 120, SRPG.dark, SRPG.line, 12, '指令说明');
          srpgText(els, 692, 214, 200, 22, '攻击', 16, '#93C5FD', { weight: '700' });
          srpgText(els, 692, 244, 392, 66, '选择射程内的敌方单位进行攻击。剑克斧：对斧系敌人伤害 +2、命中 +15。', 12, '#CBD5E1', { name: '说明正文' });
          // 右中：预测摘要
          srpgRect(els, 668, 340, 440, 96, SRPG.dark, SRPG.line, 12, '预测摘要');
          const forecast = [{ l: '预计伤害', v: '24', c: SRPG.text }, { l: '命中率', v: '85%', c: SRPG.green }, { l: '暴击率', v: '12%', c: SRPG.gold }];
          forecast.forEach((f, i) => {
            srpgText(els, 692 + i * 140, 360, 120, 18, f.l, 11, SRPG.muted, { name: f.l });
            srpgText(els, 692 + i * 140, 382, 120, 40, f.v, 24, f.c, { weight: '800' });
          });
          // 右下：目标列表
          srpgText(els, 668, 456, 300, 20, '可攻击目标', 13, SRPG.sub, { weight: '600', name: '目标列表标题' });
          const targets = [
            { n: '骷髅兵 · Lv.8', s: 'HP 21/30 · 伤害 24 · 命中 85% · 暴击 12%', sel: true },
            { n: '兽人 · Lv.10', s: 'HP 40/44 · 伤害 12 · 命中 72% · 暴击 5%' },
            { n: '弓手 · Lv.7', s: 'HP 18/26 · 射程 2 · 不可反击' }
          ];
          targets.forEach((t, i) => {
            const li = createComponentElement('listitem', 668, 482 + i * 58, 440, 52);
            li.text = t.n; li.subtext = t.s; li.fontSize = 14;
            li.fill = t.sel ? '#1E3A8A' : SRPG.dark; li.stroke = t.sel ? SRPG.ally : SRPG.line; li.textColor = SRPG.text;
            li.name = `目标 · ${t.n}`;
            els.push(li);
          });
          return els;
        }
      },

      /* ====================================================================
         战棋 / SRPG · 战斗预测：攻守双卡 + 预测血条 + 伤害/命中/暴击/追击 + 克制关系
         ==================================================================== */
      {
        id: 'srpg-combat-forecast', name: '战棋 · 战斗预测', desc: '攻守对比 · 预测血条 · 命中暴击 · 武器克制',
        group: '战棋 / SRPG',
        canvasW: 1280, canvasH: 720, canvasBg: '#0B1220', ratio: '16:9',
        icon: `<svg viewBox="0 0 64 36" class="w-full h-full"><rect width="64" height="36" rx="4" fill="#0B1220"/><rect x="3" y="6" width="24" height="24" rx="3" fill="#1E293B" stroke="#3B82F6" stroke-width="0.9"/><rect x="37" y="6" width="24" height="24" rx="3" fill="#1E293B" stroke="#EF4444" stroke-width="0.9"/><rect x="6" y="16" width="18" height="4" rx="2" fill="#10B981"/><rect x="6" y="23" width="12" height="3" rx="1.5" fill="#60A5FA"/><rect x="40" y="16" width="18" height="4" rx="2" fill="#EF4444"/><rect x="40" y="23" width="6" height="3" rx="1.5" fill="#FCA5A5"/><text x="32" y="21" text-anchor="middle" dominant-baseline="central" font-size="8" font-weight="900" fill="#F59E0B">VS</text></svg>`,
        build() {
          const els = [];
          srpgBackdropGrid(els);
          srpgText(els, 340, 28, 600, 44, '战 斗 预 测', 28, SRPG.text, { align: 'center', weight: '800', name: '标题' });
          srpgText(els, 340, 74, 600, 20, '第 3 回合 · 艾莉娅 发起攻击', 12, SRPG.sub, { align: 'center', name: '副标题' });

          // 卡片构造器
          function card(x, accent, role, cls, name, ch, avFill, hpText, hpPct, afterText, afterPct, afterFill, loss, rows, badges) {
            const w = 520;
            srpgRect(els, x, 120, w, 480, SRPG.panel, accent, 18, `${role}卡片`, { strokeWidth: 2 });
            srpgBadge(els, x + 24, 136, 200, `${role} · ${cls}`, accent === SRPG.ally ? '#1E3A8A' : '#451A1A', accent, accent === SRPG.ally ? '#BFDBFE' : '#FECACA');
            srpgText(els, x + 24, 186, 240, 36, name, 24, SRPG.text, { weight: '700', name: `${role}名` });
            const av = createComponentElement('avatar', x + w - 128, 134, 96, 96);
            av.variant = 'rounded'; av.radius = 24; av.text = ch; av.fill = avFill; av.stroke = accent; av.strokeWidth = 3; av.name = `${name}头像`;
            els.push(av);
            const hp = createComponentElement('hpbar', x + 24, 240, w - 48, 26);
            hp.text = hpText; hp.percent = hpPct; hp.fill = accent === SRPG.ally ? SRPG.green : SRPG.enemy; hp.name = `${role}当前 HP`;
            els.push(hp);
            const after = createComponentElement('hpbar', x + 24, 274, w - 48, 16);
            after.text = afterText; after.percent = afterPct; after.fill = afterFill; after.stroke = '#0B172A'; after.fontSize = 10; after.name = `${role}预测后 HP`;
            els.push(after);
            srpgText(els, x + 24, 298, 200, 18, loss, 11, '#FCA5A5', { name: `${role}预计损失` });
            rows.forEach((r, i) => {
              const y = 328 + i * 42;
              srpgText(els, x + 24, y + 4, 160, 20, r.l, 13, SRPG.sub, { name: `${role}${r.l}` });
              srpgText(els, x + 176, y, 120, 26, r.v, 18, r.c || SRPG.text, { weight: '800' });
              srpgText(els, x + 300, y + 4, 196, 20, r.n, 11, SRPG.muted, { name: `${role}${r.l}说明` });
            });
            badges.forEach((b, i) => els.push(srpgBadge(els, x + 24, 500 + i * 34, b.w, b.t, b.f, b.s, b.c, `${role}${b.t}`)));
          }
          card(48, SRPG.ally, '我方', 'Lv.12 剑士', '艾莉娅', '艾', '#172554',
            'HP 38 / 42', 0.9, '→ 32 / 42', 0.76, '#60A5FA', '预计损失 -6',
            [
              { l: '攻击伤害', v: '24', n: '武器 25 + 力差 · 地形加成' },
              { l: '命中率', v: '85%', c: SRPG.green, n: '技 20 · 敌回避 15' },
              { l: '暴击率', v: '12%', c: SRPG.gold, n: '技差 6 · 剑 +5' },
              { l: '追击', v: '否', n: '速度差 2（需 ≥ 4）' }
            ],
            [
              { w: 180, t: '⚔️ 钢剑 · 射程 1', f: SRPG.dark, s: '#475569', c: '#E2E8F0' },
              { w: 120, t: '剑 > 斧 ▲', f: '#14532D', s: '#22C55E', c: '#BBF7D0' },
              { w: 230, t: '✨ 破甲斩 · 消费 SP 8', f: SRPG.dark, s: SRPG.purple, c: '#C4B5FD' }
            ]);
          card(712, SRPG.enemy, '敌方', 'Lv.10 斧战士', '兽人', '兽', '#451A1A',
            'HP 40 / 44', 0.91, '→ 16 / 44', 0.36, '#FCA5A5', '预计损失 -24',
            [
              { l: '反击伤害', v: '6', n: '武器 20 · 被剑克制 -2' },
              { l: '命中率', v: '62%', c: SRPG.green, n: '技 14 · 艾莉娅回避 31' },
              { l: '暴击率', v: '4%', c: SRPG.gold, n: '技差 -6' },
              { l: '追击', v: '否', n: '速度差 -2' }
            ],
            [
              { w: 180, t: '🪓 铁斧 · 射程 1', f: SRPG.dark, s: '#475569', c: '#E2E8F0' },
              { w: 120, t: '斧 < 剑 ▼', f: '#7F1D1D', s: SRPG.enemy, c: '#FECACA' }
            ]);
          srpgText(els, 568, 300, 144, 60, 'VS', 44, SRPG.gold, { align: 'center', weight: '900', name: 'VS' });
          els.push(srpgBtn(els, 440, 624, 180, 52, '确认战斗', { variant: 'primary', size: 16 }));
          els.push(srpgBtn(els, 660, 624, 180, 52, '取消', { size: 15 }));
          srpgText(els, 440, 690, 400, 20, 'Enter 确认战斗    Esc 返回选择目标', 12, SRPG.muted, { align: 'center', name: '快捷键提示' });
          return els;
        }
      },

      /* ====================================================================
         战棋 / SRPG · 单位状态：立绘卡 + 能力值/成长率 + 装备技能支援
         ==================================================================== */
      {
        id: 'srpg-unit-status', name: '战棋 · 单位状态', desc: '立绘卡 · 能力值成长率 · 装备技能支援',
        group: '战棋 / SRPG',
        canvasW: 1280, canvasH: 720, canvasBg: '#0F172A', ratio: '16:9',
        icon: `<svg viewBox="0 0 64 36" class="w-full h-full"><rect width="64" height="36" rx="4" fill="#0F1720"/><rect x="0" y="0" width="64" height="5" fill="#0B1220"/><rect x="4" y="8" width="14" height="24" rx="2" fill="#1E293B" stroke="#334155" stroke-width="0.7"/><rect x="7" y="11" width="8" height="8" rx="2" fill="#1E3A8A" stroke="#60A5FA" stroke-width="0.6"/><rect x="6" y="22" width="10" height="2" rx="1" fill="#E2E8F0"/><rect x="6" y="26" width="8" height="2" rx="1" fill="#8B5CF6"/><rect x="22" y="8" width="24" height="24" rx="2" fill="#0B1220" stroke="#334155" stroke-width="0.7"/><rect x="25" y="12" width="6" height="2" rx="1" fill="#94A3B8"/><rect x="33" y="12" width="4" height="2" rx="1" fill="#F8FAFC"/><rect x="40" y="11.5" width="4" height="3" rx="1.5" fill="#10B981"/><rect x="25" y="18" width="6" height="2" rx="1" fill="#94A3B8"/><rect x="33" y="18" width="4" height="2" rx="1" fill="#F8FAFC"/><rect x="40" y="17.5" width="7" height="3" rx="1.5" fill="#3B82F6"/><rect x="25" y="24" width="6" height="2" rx="1" fill="#94A3B8"/><rect x="33" y="24" width="4" height="2" rx="1" fill="#F8FAFC"/><rect x="40" y="23.5" width="5" height="3" rx="1.5" fill="#94A3B8"/><rect x="50" y="8" width="10" height="24" rx="2" fill="#0B1220" stroke="#334155" stroke-width="0.7"/><rect x="52" y="11" width="6" height="6" rx="1" fill="#1E293B" stroke="#475569" stroke-width="0.5"/><rect x="52" y="20" width="6" height="6" rx="1" fill="#1E293B" stroke="#475569" stroke-width="0.5"/></svg>`,
        build() {
          const els = [];
          // 顶栏
          srpgRect(els, 0, 0, 1280, 56, SRPG.deep, SRPG.line, 0, '顶栏');
          srpgText(els, 32, 14, 200, 30, '单位状态', 20, SRPG.text, { weight: '700', name: '标题' });
          const tabs = createComponentElement('tabs', 220, 10, 360, 40);
          tabs.text = '状态, 技能, 支援, 装备'; tabs.fill = SRPG.deep; tabs.stroke = SRPG.line; tabs.name = '页签';
          els.push(tabs);
          els.push(srpgBtn(els, 1060, 10, 96, 36, '◀ 上一位', { size: 12 }));
          els.push(srpgBtn(els, 1172, 10, 96, 36, '下一位 ▶', { size: 12 }));

          // 左：立绘卡
          srpgRect(els, 40, 80, 320, 600, SRPG.panel, SRPG.line, 18, '立绘卡', { strokeWidth: 2 });
          const av = createComponentElement('avatar', 100, 108, 200, 200);
          av.variant = 'rounded'; av.radius = 40; av.text = '艾'; av.fill = '#172554'; av.stroke = '#60A5FA'; av.strokeWidth = 4; av.name = '艾莉娅立绘';
          els.push(av);
          srpgText(els, 60, 326, 280, 36, '艾莉娅', 28, SRPG.text, { align: 'center', weight: '800' });
          srpgBadge(els, 110, 370, 180, '剑士 · 我方 · 出击中', '#1E3A8A', SRPG.ally, '#BFDBFE', '职业');
          srpgText(els, 60, 408, 280, 20, 'Lv.12        经验加成 +10%', 13, '#CBD5E1', { name: '等级' });
          const exp = createComponentElement('progressbar', 60, 436, 280, 14);
          exp.text = 'EXP 70 / 100'; exp.percent = 0.7; exp.fill = SRPG.purple; exp.fontSize = 11; exp.name = '经验进度';
          els.push(exp);
          const hp = createComponentElement('hpbar', 60, 464, 280, 22);
          hp.text = 'HP 38 / 42'; hp.percent = 0.9; hp.fill = SRPG.green; hp.name = 'HP';
          els.push(hp);
          const mp = createComponentElement('hpbar', 60, 494, 280, 16);
          mp.text = 'SP 12 / 20'; mp.percent = 0.6; mp.fill = SRPG.purple; mp.fontSize = 10; mp.name = 'SP';
          els.push(mp);
          srpgText(els, 60, 526, 280, 70, '边境骑士团的年轻剑士，擅长在森林地形作战。与雷恩有支援关系，相邻时双方命中 +10。', 12, SRPG.sub, { name: '人物简介' });
          srpgBadge(els, 60, 610, 150, '🌲 森林适应 +', '#14532D', '#22C55E', '#BBF7D0', '特性');
          srpgBadge(els, 220, 610, 124, '💛 支援 雷恩 A', '#1E3A8A', SRPG.ally, '#BFDBFE', '支援摘要');

          // 中：能力值
          srpgRect(els, 384, 80, 500, 600, SRPG.dark, SRPG.line, 16, '能力值面板');
          srpgText(els, 412, 100, 200, 24, '能力值', 16, SRPG.text, { weight: '700', name: '能力值标题' });
          srpgText(els, 612, 104, 248, 20, '进度条为成长率', 11, SRPG.muted, { align: 'right', name: '成长率说明' });
          const stats = [
            ['HP', 42, 0.75], ['力量', 18, 0.55], ['魔力', 6, 0.25], ['技巧', 20, 0.6], ['速度', 17, 0.5],
            ['幸运', 14, 0.4], ['防守', 12, 0.45], ['魔防', 9, 0.3], ['体格', 11, 0.35], ['移动', 5, null]
          ];
          stats.forEach(([l, v, g], i) => {
            const y = 142 + i * 50;
            srpgText(els, 412, y + 8, 90, 22, l, 13, '#CBD5E1', { name: `能力 ${l}` });
            srpgText(els, 512, y + 2, 70, 28, String(v), 18, SRPG.text, { weight: '800', name: `${l}值` });
            if (g !== null) {
              const bar = createComponentElement('progressbar', 600, y + 9, 200, 12);
              bar.text = ''; bar.percent = g; bar.stroke = '#1E293B';
              bar.fill = g >= 0.5 ? SRPG.green : (g >= 0.35 ? SRPG.ally : '#94A3B8'); bar.name = `${l}成长率`;
              els.push(bar);
              srpgText(els, 812, y + 6, 60, 20, `${Math.round(g * 100)}%`, 12, SRPG.sub, { name: `${l}成长率文本` });
            } else {
              srpgText(els, 600, y + 6, 240, 20, '不受成长影响', 11, SRPG.muted, { name: '移动说明' });
            }
          });

          // 右：装备与技能
          srpgRect(els, 908, 80, 332, 600, SRPG.dark, SRPG.line, 16, '装备技能面板');
          srpgText(els, 936, 100, 200, 24, '装备与技能', 16, SRPG.text, { weight: '700', name: '装备技能标题' });
          const gear = [
            { i: '⚔️', n: '钢剑', s: '攻击 +7 · 射程 1 · 耐久 32/40' },
            { i: '🛡️', n: '钢盾', s: '防御 +3 · 回避 +5' },
            { i: '💍', n: '护身符', s: '魔防 +4 · 每回合回复 5% HP' },
            { i: '🧪', n: '伤药', s: '回复 20 HP · 剩余 3' }
          ];
          gear.forEach((g, i) => {
            const slot = createComponentElement('itemslot', 936, 138 + i * 72, 60, 60);
            slot.icon = g.i; slot.radius = 12; slot.name = `装备 · ${g.n}`;
            els.push(slot);
            srpgText(els, 1012, 138 + i * 72 + 10, 210, 20, g.n, 13, SRPG.text, { weight: '600', name: `装备名 ${g.n}` });
            srpgText(els, 1012, 138 + i * 72 + 32, 210, 18, g.s, 11, SRPG.muted, { name: `装备说明 ${g.n}` });
          });
          srpgText(els, 936, 436, 200, 20, '技能', 13, SRPG.sub, { weight: '600', name: '技能标题' });
          const skills = [
            { n: '✨ 破甲斩', s: '消费 SP 8 · 无视目标 50% 防御' },
            { n: '连斩', s: '消费 SP 5 · 连续攻击 2 次' },
            { n: '见切り', s: '被动 · 回避 +15' }
          ];
          skills.forEach((s, i) => {
            const li = createComponentElement('listitem', 936, 456 + i * 54, 276, 48);
            li.text = s.n; li.subtext = s.s; li.fontSize = 13; li.fill = SRPG.panel; li.stroke = SRPG.line; li.textColor = SRPG.text;
            li.name = `技能 · ${s.n}`;
            els.push(li);
          });
          srpgText(els, 936, 626, 60, 20, '支援', 13, SRPG.sub, { weight: '600', name: '支援标题' });
          [['雷恩 A', 76, 996], ['米拉 B', 76, 1080], ['加雷斯 C', 90, 1164]].forEach(([t, w, x]) => srpgBadge(els, x, 622, w, t, SRPG.dark, '#475569', '#CBD5E1', `支援 ${t}`));
          return els;
        }
      },

      /* ====================================================================
         战棋 / SRPG · 出击准备：章节目标 + 地图预览出击区 + 出击名单 + 阵型槽 + 出击按钮
         ==================================================================== */
      {
        id: 'srpg-deploy', name: '战棋 · 出击准备', desc: '章节目标 · 出击区预览 · 名单 · 阵型槽',
        group: '战棋 / SRPG',
        canvasW: 1280, canvasH: 720, canvasBg: '#0F172A', ratio: '16:9',
        icon: `<svg viewBox="0 0 64 36" class="w-full h-full"><rect width="64" height="36" rx="4" fill="#0F172A"/><rect x="4" y="8" width="26" height="20" rx="2" fill="#0B1220" stroke="#334155" stroke-width="0.7"/><rect x="6" y="12" width="8" height="12" fill="rgba(59,130,246,0.4)" stroke="#60A5FA" stroke-width="0.6"/><rect x="8" y="15" width="4" height="4" rx="1" fill="#2563EB"/><rect x="20" y="14" width="4" height="4" rx="1" fill="#7F1D1D" stroke="#EF4444" stroke-width="0.5"/><rect x="34" y="8" width="26" height="20" rx="2" fill="#0B1220" stroke="#334155" stroke-width="0.7"/><rect x="37" y="11" width="20" height="3" rx="1.5" fill="#1E3A8A" stroke="#3B82F6" stroke-width="0.5"/><rect x="37" y="16" width="20" height="3" rx="1.5" fill="#1E3A8A" stroke="#3B82F6" stroke-width="0.5"/><rect x="37" y="21" width="20" height="3" rx="1.5" fill="#1E293B" stroke="#334155" stroke-width="0.5"/><rect x="44" y="30" width="16" height="4" rx="2" fill="#2563EB"/></svg>`,
        build() {
          const els = [];
          srpgText(els, 48, 24, 600, 40, '第 7 章 · 雾之谷', 26, SRPG.text, { weight: '800', name: '章节标题' });
          srpgText(els, 48, 66, 400, 20, '出击准备 · 推荐 Lv.10 · 可出击 8 人', 13, SRPG.sub, { name: '章节副标题' });
          const diff = createComponentElement('select', 940, 28, 180, 38);
          diff.text = '难度：普通'; diff.fill = SRPG.panel; diff.name = '难度选择';
          els.push(diff);
          els.push(srpgBtn(els, 1152, 28, 80, 38, '返回', { size: 13 }));
          srpgBadge(els, 48, 96, 160, '胜利：击破敌将', '#14532D', '#22C55E', '#BBF7D0', '胜利条件');
          srpgBadge(els, 216, 96, 170, '失败：艾莉娅阵亡', '#7F1D1D', SRPG.enemy, '#FECACA', '失败条件');
          srpgBadge(els, 394, 96, 140, '回合限制 15', SRPG.panel, '#475569', '#CBD5E1', '回合限制');
          srpgBadge(els, 542, 96, 170, '地形：森林 / 河流', SRPG.panel, '#475569', '#CBD5E1', '地形摘要');

          // 地图预览（10×8 格，52px）
          srpgRect(els, 48, 150, 560, 440, SRPG.deep, SRPG.line, 14, '地图预览');
          const PX = 76, PY = 172, S = 52;
          const preview = [
            '....F..W..',
            '..F.F..W.M',
            '.RRRRBBRRR',
            '....F..W.F',
            '...FF..W..',
            '..F....W..',
            '.......W.M',
            '..R.RR.W..'
          ];
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 10; c++) {
              const t = SRPG_TERRAIN[preview[r][c]] || SRPG_TERRAIN['.'];
              srpgRect(els, PX + c * S, PY + r * S, S, S, t.fill, t.stroke, 0, `预览地形 ${t.name} (${c},${r})`, { strokeWidth: 1 });
              if (c <= 1 && r >= 2 && r <= 5) {
                srpgRect(els, PX + c * S + 2, PY + r * S + 2, S - 4, S - 4, 'rgba(59,130,246,0.28)', '#60A5FA', 4, `出击区域 (${c},${r})`, { strokeWidth: 1.5 });
              }
            }
          }
          const mini = (c, r, ch, faction, name) => {
            const a = createComponentElement('avatar', PX + c * S + 6, PY + r * S + 6, S - 12, S - 12);
            a.variant = 'rounded'; a.radius = 8; a.text = ch; a.fill = faction === 'enemy' ? '#451A1A' : '#172554';
            a.stroke = faction === 'enemy' ? SRPG.enemy : '#93C5FD'; a.strokeWidth = 2; a.fontSize = 12; a.name = `预览单位 · ${name}`;
            els.push(a);
          };
          mini(0, 2, '艾', 'ally', '艾莉娅'); mini(1, 3, '雷', 'ally', '雷恩'); mini(0, 4, '米', 'ally', '米拉'); mini(1, 5, '加', 'ally', '加雷斯');
          mini(6, 2, '骷', 'enemy', '骷髅兵'); mini(5, 5, '兽', 'enemy', '兽人'); mini(8, 3, '沃', 'enemy', '敌将沃尔夫');
          srpgBadge(els, PX + 8 * S - 10, PY + 3 * S - 14, 50, '★ 将', '#7F1D1D', SRPG.gold, '#FDE047', '预览敌将标记');
          srpgText(els, 48, 596, 560, 18, '■ 蓝色：出击区域    ■ 红色：敌方单位    ★ 敌将    点击蓝色格调整站位', 11, SRPG.muted, { name: '图例' });

          // 出击名单
          srpgRect(els, 632, 150, 600, 440, SRPG.dark, SRPG.line, 14, '出击名单面板');
          srpgText(els, 660, 166, 300, 24, '出击单位（8 / 10）', 16, SRPG.text, { weight: '700', name: '名单标题' });
          srpgText(els, 932, 170, 276, 18, '点击切换 出击 / 待机', 11, SRPG.muted, { align: 'right', name: '名单提示' });
          const roster = [
            ['艾莉娅', 'Lv.12 剑士 · HP 38 / 42 · 出击位置 (0,2)', true],
            ['雷恩', 'Lv.11 枪骑士 · HP 44 / 46 · 出击位置 (0,3)', true],
            ['米拉', 'Lv.10 弓箭手 · HP 30 / 34 · 出击位置 (0,4)', true],
            ['加雷斯', 'Lv.9 重甲 · HP 52 / 55 · 出击位置 (1,5)', true],
            ['诺亚', 'Lv.8 法师 · HP 22 / 30 · 待机', false],
            ['露娜', 'Lv.7 祭司 · HP 24 / 28 · 待机', false]
          ];
          roster.forEach(([n, s, on], i) => {
            const li = createComponentElement('listitem', 652, 204 + i * 60, 560, 54);
            li.text = n; li.subtext = s; li.fontSize = 15;
            li.fill = on ? '#1E3A8A' : SRPG.panel; li.stroke = on ? SRPG.ally : SRPG.line; li.textColor = SRPG.text;
            li.name = `出击名单 · ${n}`;
            els.push(li);
          });

          // 底栏：阵型槽 + 出击
          srpgRect(els, 0, 620, 1280, 100, SRPG.deep, SRPG.line, 0, '底栏');
          const slots = [
            ['⚔️', '艾莉娅'], ['🗡️', '雷恩'], ['🏹', '米拉'], ['🛡️', '加雷斯'], ['🪄', '诺亚'], ['', '空位']
          ];
          slots.forEach(([ic, n], i) => {
            const slot = createComponentElement('itemslot', 48 + i * 76, 632, 64, 64);
            slot.icon = ic; slot.radius = 12; slot.fill = ic ? '#172554' : SRPG.dark; slot.stroke = ic ? SRPG.ally : '#334155'; slot.name = `阵型槽 ${i + 1} · ${n}`;
            els.push(slot);
            srpgText(els, 48 + i * 76, 700, 64, 16, n, 10, ic ? '#CBD5E1' : SRPG.muted, { align: 'center', name: `阵型槽名 ${n}` });
          });
          srpgText(els, 520, 636, 120, 20, '编队 1', 13, SRPG.text, { weight: '700', name: '编队' });
          srpgBadge(els, 520, 660, 130, '均衡阵型', SRPG.panel, '#475569', '#CBD5E1', '阵型');
          srpgBadge(els, 664, 660, 150, '士气 高 · 补给充足', '#14532D', '#22C55E', '#BBF7D0', '士气');
          els.push(srpgBtn(els, 880, 640, 120, 48, '取消', { size: 14 }));
          els.push(srpgBtn(els, 1016, 636, 200, 56, '出 击', { variant: 'primary', size: 18 }));
          srpgText(els, 1016, 696, 200, 16, 'Enter 确认出击', 11, SRPG.muted, { align: 'center', name: '出击快捷键' });
          return els;
        }
      },

      /* ====================================================================
         战棋 / SRPG · 章节地图：世界地图 + 路线节点（完成/当前/锁定）+ 章节详情卡
         ==================================================================== */
      {
        id: 'srpg-chapter-map', name: '战棋 · 章节地图', desc: '世界地图 · 路线节点 · 章节详情 · 进入战斗',
        group: '战棋 / SRPG',
        canvasW: 1280, canvasH: 720, canvasBg: '#0B1220', ratio: '16:9',
        icon: `<svg viewBox="0 0 64 36" class="w-full h-full"><rect width="64" height="36" rx="4" fill="#0B1220"/><ellipse cx="30" cy="18" rx="24" ry="13" fill="#1E293B" stroke="#334155" stroke-width="0.8"/><ellipse cx="48" cy="9" rx="10" ry="5" fill="#1E293B" stroke="#334155" stroke-width="0.8"/><polyline points="8,26 20,20 30,16 40,12 50,8 58,5" fill="none" stroke="#F59E0B" stroke-width="1.2" stroke-dasharray="2 1.5"/><circle cx="8" cy="26" r="2.2" fill="#1E293B" stroke="#10B981" stroke-width="1"/><circle cx="20" cy="20" r="2.2" fill="#1E293B" stroke="#10B981" stroke-width="1"/><circle cx="30" cy="16" r="2.2" fill="#1E293B" stroke="#10B981" stroke-width="1"/><circle cx="40" cy="12" r="3" fill="#1E3A8A" stroke="#F59E0B" stroke-width="1.2"/><circle cx="50" cy="8" r="2.2" fill="#0F172A" stroke="#475569" stroke-width="1"/><circle cx="58" cy="5" r="2.2" fill="#0F172A" stroke="#475569" stroke-width="1"/><rect x="0" y="30" width="64" height="6" fill="#0F172A"/><rect x="56" y="31" width="7" height="3.5" rx="1" fill="#2563EB"/></svg>`,
        build() {
          const els = [];
          srpgText(els, 48, 24, 400, 40, '世 界 地 图', 26, SRPG.text, { weight: '800', name: '标题' });
          srpgText(els, 48, 66, 400, 20, '第 3 篇 · 雾之谷', 13, SRPG.sub, { name: '副标题' });
          srpgBadge(els, 720, 28, 160, '进度 7 / 20 章', SRPG.panel, '#475569', '#CBD5E1', '进度');
          srpgBadge(els, 892, 28, 160, '💰 2,350', SRPG.panel, SRPG.gold, '#FDE68A', '金币');
          srpgBadge(els, 1064, 28, 160, '⚔️ 难度：普通', SRPG.panel, '#475569', '#CBD5E1', '难度');

          // 大陆 + 装饰
          const land = createShapeElement('ellipse', 150, 110, 1020, 480, { fill: SRPG.panel, stroke: SRPG.line, strokeWidth: 2, name: '大陆' });
          els.push(land);
          els.push(createShapeElement('ellipse', 640, 70, 520, 230, { fill: SRPG.panel, stroke: SRPG.line, strokeWidth: 2, name: '北境高地' }));
          [[330, 210], [352, 226], [760, 190], [782, 206], [980, 300], [1000, 318]].forEach(([x, y], i) => {
            els.push(createShapeElement('triangle', x, y, 36, 32, { fill: '#3F3F46', stroke: '#71717A', strokeWidth: 1.2, name: `山脉装饰 ${i + 1}` }));
          });
          [[240, 420, 90, 54], [470, 330, 110, 60], [700, 440, 100, 56], [860, 140, 80, 46]].forEach(([x, y, w, h], i) => {
            els.push(createShapeElement('ellipse', x, y, w, h, { fill: '#14532D', stroke: '#166534', strokeWidth: 1, name: `森林装饰 ${i + 1}` }));
          });
          els.push(createShapeElement('ellipse', 560, 250, 420, 26, { fill: '#0C4A6E', stroke: '#0E7490', strokeWidth: 1, name: '雾河' }));

          // 路线节点
          const nodes = [
            { x: 170, y: 530, n: '第 1 章 · 边境村庄', st: 'done', star: '★★★' },
            { x: 300, y: 480, n: '第 2 章 · 迷雾森林', st: 'done', star: '★★★' },
            { x: 430, y: 420, n: '第 3 章 · 石桥要塞', st: 'done', star: '★★☆' },
            { x: 560, y: 375, n: '第 4 章 · 风车小镇', st: 'done', star: '★★★' },
            { x: 700, y: 330, n: '第 5 章 · 雾之谷', st: 'current' },
            { x: 850, y: 260, n: '第 6 章 · 北境高地', st: 'locked' },
            { x: 1000, y: 190, n: '第 7 章 · 王都', st: 'locked' }
          ];
          for (let i = 0; i < nodes.length - 1; i++) {
            const a = nodes[i], b = nodes[i + 1];
            const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
            const w = Math.abs(b.x - a.x) || 1, h = Math.abs(b.y - a.y) || 1;
            const cur = b.st === 'current' || a.st === 'current';
            els.push(createShapeElement('line', x, y, w, h, {
              fill: 'transparent', stroke: b.st === 'locked' && !cur ? '#475569' : (cur ? SRPG.gold : '#64748B'),
              strokeWidth: cur ? 4 : 3, x1Rel: (a.x - x) / w, y1Rel: (a.y - y) / h, x2Rel: (b.x - x) / w, y2Rel: (b.y - y) / h,
              name: `路线 ${i + 1}`
            }));
          }
          nodes.forEach((nd, i) => {
            const size = nd.st === 'current' ? 56 : 44;
            const fill = nd.st === 'done' ? SRPG.panel : (nd.st === 'current' ? '#1E3A8A' : SRPG.dark);
            const stroke = nd.st === 'done' ? SRPG.green : (nd.st === 'current' ? SRPG.gold : '#475569');
            els.push(createShapeElement('ellipse', nd.x - size / 2, nd.y - size / 2, size, size, { fill, stroke, strokeWidth: nd.st === 'current' ? 4 : 3, name: `章节节点 · ${nd.n}` }));
            if (nd.st === 'current') {
              els.push(createShapeElement('ellipse', nd.x - 40, nd.y - 40, 80, 80, { fill: 'transparent', stroke: SRPG.gold, strokeWidth: 2, opacity: 0.5, name: '当前章节光环' }));
            }
            srpgText(els, nd.x - size / 2, nd.y - 11, size, 24, nd.st === 'done' ? '✓' : (nd.st === 'locked' ? '🔒' : String(i + 1)),
              nd.st === 'current' ? 22 : 16, nd.st === 'done' ? SRPG.green : (nd.st === 'current' ? '#FDE047' : '#94A3B8'), { align: 'center', weight: '800', name: `节点标记 ${i + 1}` });
            srpgText(els, nd.x - 90, nd.y + size / 2 + 6, 180, 18, nd.n, 12, nd.st === 'current' ? '#FDE047' : '#CBD5E1', { align: 'center', weight: nd.st === 'current' ? '700' : '500', name: `章节名 ${i + 1}` });
            if (nd.star) srpgText(els, nd.x - 90, nd.y + size / 2 + 24, 180, 16, nd.star, 11, SRPG.gold, { align: 'center', name: `章节评价 ${i + 1}` });
            if (nd.st === 'current') srpgBadge(els, nd.x - 28, nd.y - 74, 56, '当前', SRPG.gold, '#FCD34D', '#0F172A', '当前章节标记');
          });

          // 底部：章节详情卡
          srpgRect(els, 48, 600, 1184, 104, SRPG.dark, SRPG.line, 14, '章节详情卡');
          srpgBadge(els, 72, 618, 96, '第 5 章', '#1E3A8A', SRPG.ally, '#BFDBFE', '章节号');
          srpgText(els, 184, 610, 300, 28, '雾之谷', 18, SRPG.text, { weight: '700', name: '章节名' });
          srpgText(els, 184, 642, 560, 50, '山谷被浓雾笼罩，敌将沃尔夫据守桥头。占领桥头可切断敌方增援，第 8 回合敌援军从东侧入场。', 12, SRPG.sub, { name: '章节描述' });
          srpgText(els, 768, 612, 230, 18, '胜利：击破沃尔夫', 11, '#CBD5E1', { name: '胜利条件' });
          srpgText(els, 768, 634, 230, 18, '失败：艾莉娅阵亡', 11, '#FCA5A5', { name: '失败条件' });
          srpgText(els, 768, 656, 230, 18, '回合 15 · 推荐 Lv.10', 11, SRPG.muted, { name: '回合与等级' });
          const rewards = ['🪙', '📜'];
          rewards.forEach((ic, i) => {
            const slot = createComponentElement('itemslot', 1016 + i * 56, 622, 48, 48);
            slot.icon = ic; slot.radius = 10; slot.name = i === 0 ? '奖励 · 金币 1500' : '奖励 · 战术书';
            els.push(slot);
          });
          srpgText(els, 1016, 676, 110, 16, '金币 x1500 · 战术书', 10, SRPG.muted, { align: 'center', name: '奖励说明' });
          els.push(srpgBtn(els, 1140, 628, 92, 48, '进入战斗', { variant: 'primary', size: 14 }));
          return els;
        }
      }
    );
