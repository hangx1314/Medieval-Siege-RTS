const translations = {
  'Medieval Siege RTS': '中世纪攻城战',
  'MEDIEVAL SIEGE': '中世纪攻城战',
  'Medieval Siege': '中世纪攻城战',
  'REAL-TIME STRATEGY': '即时战略',
  'WOOD': '木材', 'STONE': '石料', 'FOOD': '食物', 'GOLD': '黄金', 'POPULATION': '人口',
  wood: '木材', stone: '石料', food: '食物', gold: '黄金',
  W: '木', S: '石', F: '食', G: '金',
  'Faction resources': '阵营资源',
  'Pause simulation': '暂停战斗', 'Resume simulation': '继续战斗',
  'Cycle game speed': '切换游戏速度',
  'Toggle sound': '切换音效', 'Open game menu': '打开游戏菜单',
  'Open game menu (Esc)': '打开游戏菜单（Esc）',
  'Switch language': '切换语言',
  'Match objective': '对局目标', SKIRMISH: '遭遇战',
  'Break the Iron Pact': '击败钢铁同盟', 'Destroy the enemy Town Hall.': '摧毁敌方主城。',
  'The Crown': '王国', 'Iron Pact': '钢铁同盟', VS: '对阵',
  'Camera controls': '镜头操作', 'Zoom in': '放大', 'Zoom out': '缩小',
  'Rotate camera': '旋转镜头', 'Rotate camera (Q/E)': '旋转镜头（Q/E）',
  'Center on Town Hall': '回到主城', 'Center on Town Hall (Space)': '回到主城（空格）',
  'Interactive 3D battlefield': '交互式 3D 战场',
  'Tactical map': '战术地图', 'TACTICAL MAP': '战术地图', '↑ N': '↑ 北',
  'Click to move camera': '点击移动镜头', Allied: '友军', Enemy: '敌军', Resource: '资源',
  'Command center': '指挥面板', 'Command panels': '指挥选项',
  ORDERS: '命令', CONSTRUCTION: '建造', TRAINING: '训练', UPGRADES: '科技',
  'Current selection': '当前选中对象', SELECTION: '选中对象', FORMATION: '阵型',
  'Battle block': '方阵', 'Battle line': '横队', 'March column': '纵队',
  'Skirmish command': '遭遇战菜单', Difficulty: '难度', Recruit: '新兵', Veteran: '老兵',
  Commander: '指挥官', 'AI personality': 'AI 性格', Balanced: '均衡型', Aggressive: '激进型',
  Defensive: '防御型', Economic: '经济型', 'Map seed': '地图种子', 'Randomize seed': '随机种子',
  'Population ceiling': '人口上限', Standard: '标准', '1,000 per faction': '每方 1,000',
  '2,500 per faction': '每方 2,500', 'Resume battle': '返回战场', 'View battlefield': '查看战场',
  'New skirmish': '新建遭遇战', 'Save match': '保存对局', 'Load match': '读取存档',
  Controls: '操作说明', Fullscreen: '全屏', 'Update log': '更新日志',
  'Kingsford Valley': '王渡谷', 'Alder Crossing': '赤杨渡口', 'Greywater Reach': '灰水河湾',
  Harthfell: '哈斯丘陵', Brambleford: '荆棘渡口', 'Ironwood March': '铁木边境',
  'PERFORMANCE FIELD': '性能测试战场', 'CROWN TERRITORY': '王国领地',
  'IRON PACT TERRITORY': '钢铁同盟领地', 'THE RIVER MARCH': '河谷边境',
  Move: '移动', 'Attack Move': '攻击移动', Hold: '驻守', Retreat: '撤退', Build: '建造',
  Villager: '农民', Villagers: '农民', Swordsman: '剑士', Swordsmen: '剑士',
  Spearman: '长矛兵', Spearmen: '长矛兵', Archer: '弓箭手', Archers: '弓箭手',
  Cavalry: '骑兵', Catapult: '投石车', Catapults: '投石车',
  'Town Hall': '主城', House: '民居', Farm: '农田', 'Lumber Camp': '伐木场',
  Quarry: '采石场', 'Gold Mine': '金矿', Barracks: '兵营', 'Archery Range': '靶场',
  Stable: '马厩', 'Siege Workshop': '攻城工坊', Wall: '城墙', Gate: '城门',
  Watchtower: '箭塔', Outpost: '前哨站',
  Wheelbarrow: '手推车',
  '+25% gather rate, +15% villager speed': '采集速率 +25%，农民移速 +15%',
  Masonry: '石匠工艺',
  '+20% building HP, +35% build & repair speed': '建筑生命值 +20%，建造与修理速度 +35%',
  'Forged Blades': '锻造刀剑',
  '+20% melee attack damage': '近战攻击伤害 +20%',
  'Scale Armor': '鳞甲护具',
  '+2 infantry & cavalry armor': '步兵与骑兵护甲 +2',
  'Bodkin Arrows': '破甲箭簇',
  '+20% arrow damage, +3 range': '箭矢伤害 +20%，射程 +3',
  'Siege Engineers': '攻城技师',
  '+25% catapult siege damage, +4 range': '投石车攻城伤害 +25%，射程 +4',
  'Timber Grove': '林地', 'Stone Deposit': '石料矿床', 'Food Patch': '食物采集点',
  'Gold Deposit': '金矿床', 'Held by the Crown': '由王国控制', 'Held by the Iron Pact': '由钢铁同盟控制',
  'Move troops nearby to capture': '派部队到附近占领', 'Right-click with villagers to gather': '选中农民后右键采集',
  'No selection': '未选中对象', 'Click or drag on the battlefield to select units.': '在战场上单击或拖动框选单位。',
  'Select / drag': '选择／框选', 'Issue order': '下达命令', Pan: '平移', Rotate: '旋转',
  LMB: '左键', RMB: '右键',
  'Click a destination.': '点击目的地。', 'Right-click to cancel.': '右键取消。',
  'Drag to build a wall.': '拖动铺设城墙。', 'Click to place.': '点击放置。',
  'Click to place. R rotates the gate.': '点击放置，按 R 旋转城门。',
  '{count} queued': '排队 {count} 个', '{count} units selected': '已选中 {count} 个单位',
  '{count} SELECTED': '已选 {count}', 'GROUP {count}': '编组 {count}',
  '{count}s': '{count} 秒', '{minutes}m {seconds}s': '{minutes} 分 {seconds} 秒',
  '{current} / {max} HP': '生命值 {current} / {max}', 'Construction · {percent}%': '建造中 · {percent}%',
  'Cancel the last queued unit': '取消队列中的最后一个单位', 'Cancel last': '取消最后一项',
  'Rally point set': '已设置集结点', '{name} completed': '{name}已完工',
  'Strategic resource secured': '已占领战略资源点', '{name} was destroyed': '{name}已被摧毁',
  'Simulation paused': '战斗已暂停', 'Simulation resumed': '战斗已继续',
  Victory: '胜利', Defeat: '失败', '{count} enemy units defeated': '击败 {count} 个敌军单位',
  'Match saved on this device.': '对局已保存到本设备。', 'Could not save the match in this browser.': '此浏览器无法保存对局。',
  'Saved match loaded': '已读取存档', 'The saved match could not be loaded.': '无法读取该存档。',
  'Select units to issue an order': '请先选中单位', 'Hold position': '原地驻守',
  'Training is unavailable': '当前无法训练', 'Training cancelled': '已取消训练',
  'Control group {count} assigned': '已设置编组 {count}', '{count} wall segments ordered': '已下令建造 {count} 段城墙',
  '{name} ordered': '已下令建造{name}', 'Placement blocked or resources too low': '此处无法建造或资源不足',
  'No idle villagers': '当前没有空闲农民',
  '{count} idle villager': '{count} 名空闲农民',
  '{count} idle villagers': '{count} 名空闲农民',
  'Select idle villager (.)': '选中空闲农民（.）',
  '{name} researched': '已完成{name}研究',
  '{name} is under attack!': '{name}正在遭受攻击！',
  'Our forces are under attack!': '我方部队正在遭受攻击！',
  'Upgrade is unavailable': '当前无法研发该科技',
  'Researching {name}': '正在研发{name}',
  'Research cancelled': '已取消科技研发',
  'Villager dispatched to repair': '已派遣农民前往修理',
  Researched: '已研发',
  'Click to cancel': '点击取消',
  '{count}/3 archers garrisoned': '已驻守 {count}/3 名弓箭手',
  'Cancel research': '取消研发',
  'Send villager to build or repair': '派遣农民协助建造或修理',
  Repair: '修理',
  Ungarrison: '卸下驻军',
  'Demolish structure': '拆除该建筑',
  Demolish: '拆除',
  'ATK {damage} · ARM {armor} · RNG {range}': '攻击 {damage} · 护甲 {armor} · 射程 {range}',
  'Click to filter · Shift+click to remove': '点击筛选该兵种 · Shift+点击排除',
  'Units trained': '训练单位',
  'Units defeated': '击败敌军',
  'Buildings built': '建造建筑',
  'Strategic sites': '占领据点',
  Upgrades: '研发科技',
  'Fullscreen is unavailable in this window.': '此窗口无法进入全屏。',
  'The battlefield needs a browser with working WebGL 2.': '战场需要能够运行 WebGL 2 的浏览器。'
}

const controls = {
  en: [
    '<kbd>LMB</kbd> selects or box-selects (military first; hold <kbd>Alt</kbd> to include villagers). Double-click a unit to select its type on screen. <kbd>RMB</kbd> moves, attacks, gathers, repairs, deploys archers or sets a rally point.',
    'Tap <kbd>A</kbd>, then click to attack-move. <kbd>H</kbd> holds. <kbd>R</kbd>, then click, to retreat. <kbd>Ctrl</kbd> + <kbd>1–9</kbd> assigns a group; press once to recall or double-tap to center.',
    '<kbd>WASD</kbd> or arrow keys pan. <kbd>Q</kbd> / <kbd>E</kbd> rotate. Scroll to zoom. <kbd>Space</kbd> returns home. <kbd>.</kbd> cycles idle villagers. <kbd>[</kbd> / <kbd>]</kbd> changes speed. <kbd>P</kbd> pauses.',
    '<kbd>B</kbd> opens construction, <kbd>T</kbd> training, <kbd>U</kbd> upgrades. Drag to place a straight wall. <kbd>R</kbd> rotates a gate during placement.'
  ],
  zh: [
    '用<kbd>左键</kbd>单选或拖动框选（默认优先军事单位，按住 <kbd>Alt</kbd> 含农民），双击单位全选屏幕内同类兵种。用<kbd>右键</kbd>移动、攻击、采集、修理、部署弓箭手或设置建筑集结点。',
    '短按 <kbd>A</kbd> 后点击目标地点进行攻击移动。按 <kbd>H</kbd> 驻守，按 <kbd>R</kbd> 后点击目标地点撤退。<kbd>Ctrl</kbd> + <kbd>1–9</kbd> 设置编组，单击召回、双击居中。',
    '用 <kbd>WASD</kbd> 或方向键平移镜头，用 <kbd>Q</kbd> / <kbd>E</kbd> 旋转，用滚轮缩放。<kbd>空格</kbd> 回到主城，<kbd>.</kbd> 定位空闲农民，<kbd>[</kbd> / <kbd>]</kbd> 调节倍速，<kbd>P</kbd> 暂停。',
    '按 <kbd>B</kbd> 打开建造栏，<kbd>T</kbd> 训练，<kbd>U</kbd> 科技研发。拖动可铺设一排城墙，放置城门时按 <kbd>R</kbd> 旋转。'
  ]
}

const storageKey = 'medieval-siege-language'
function initialLanguage() {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved === 'zh' || saved === 'en') return saved
  } catch {
    // The language remains available when storage is disabled.
  }
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

export let language = initialLanguage()

export function t(message, values = {}) {
  const text = language === 'zh' && Object.hasOwn(translations, message) ? translations[message] : message
  return text.replace(/\{(\w+)\}/g, (placeholder, name) => values[name] ?? placeholder)
}

export function translateDocument() {
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'
  document.title = t('Medieval Siege RTS')
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = t(element.dataset.i18n)
  }
  for (const [key, attribute] of [['i18nTitle', 'title'], ['i18nLabel', 'aria-label']]) {
    const selector = key === 'i18nTitle' ? '[data-i18n-title]' : '[data-i18n-label]'
    for (const element of document.querySelectorAll(selector)) {
      element.setAttribute(attribute, t(element.dataset[key]))
    }
  }
  for (const button of document.querySelectorAll('[data-language-toggle]')) {
    const other = language === 'zh' ? 'en' : 'zh'
    button.textContent = other === 'en' ? 'EN' : '中文'
    button.lang = other === 'zh' ? 'zh-CN' : other
    const label = t('Switch language') + (other === 'en' ? ' · English' : ' · 中文')
    button.title = label
    button.setAttribute('aria-label', label)
  }
}

export function toggleLanguage() {
  language = language === 'zh' ? 'en' : 'zh'
  try {
    localStorage.setItem(storageKey, language)
  } catch {
    // Keep the current selection even if the browser blocks persistence.
  }
  translateDocument()
}

export function controlsMarkup() {
  return controls[language].map(paragraph => '<p>' + paragraph + '</p>').join('')
}
