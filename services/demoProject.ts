import type { ProjectState } from '../types';
import { DEFAULT_CHAT_MODEL } from '../types/model';

/**
 * Generates an inline SVG data URI poster with cinematic lighting, framing guides,
 * and typography so every character, scene, and shot card on the canvas looks like
 * a real film frame out of the box without requiring external network image URLs.
 */
export function makeCinemaSvgPoster(opts: {
  title: string;
  subtitle: string;
  tag: string;
  bgStart: string;
  bgMid: string;
  bgEnd: string;
  accent: string;
  aspect?: '16:9' | '1:1';
  silhouette?: 'heroine' | 'warrior' | 'bridge' | 'tower' | 'duel' | 'closeup' | 'wide';
}): string {
  const w = opts.aspect === '1:1' ? 600 : 800;
  const h = opts.aspect === '1:1' ? 600 : 450;

  let centerArt = '';
  if (opts.silhouette === 'heroine') {
    centerArt = `
      <circle cx="${w * 0.5}" cy="${h * 0.36}" r="${h * 0.22}" fill="url(#glow)" opacity="0.55"/>
      <path d="M${w * 0.34},${h * 0.28} Q${w * 0.5},${h * 0.14} ${w * 0.66},${h * 0.28} L${w * 0.5},${h * 0.24} Z" fill="${opts.accent}" opacity="0.45"/>
      <line x1="${w * 0.5}" y1="${h * 0.22}" x2="${w * 0.5}" y2="${h * 0.62}" stroke="${opts.accent}" stroke-width="2.5" opacity="0.6"/>
      <circle cx="${w * 0.5}" cy="${h * 0.38}" r="36" fill="#e2e8f0" opacity="0.85"/>
      <path d="M${w * 0.41},${h * 0.85} C${w * 0.42},${h * 0.54} ${w * 0.58},${h * 0.54} ${w * 0.59},${h * 0.85} Z" fill="#f8fafc" opacity="0.78"/>
    `;
  } else if (opts.silhouette === 'warrior') {
    centerArt = `
      <circle cx="${w * 0.52}" cy="${h * 0.38}" r="${h * 0.2}" fill="url(#glow)" opacity="0.5"/>
      <path d="M${w * 0.28},${h * 0.65} L${w * 0.74},${h * 0.22}" stroke="${opts.accent}" stroke-width="4" stroke-linecap="round" opacity="0.85"/>
      <circle cx="${w * 0.48}" cy="${h * 0.39}" r="34" fill="#cbd5e1" opacity="0.85"/>
      <path d="M${w * 0.38},${h * 0.85} C${w * 0.4},${h * 0.54} ${w * 0.57},${h * 0.52} ${w * 0.62},${h * 0.85} Z" fill="#34d399" opacity="0.55"/>
    `;
  } else if (opts.silhouette === 'bridge') {
    centerArt = `
      <circle cx="${w * 0.72}" cy="${h * 0.26}" r="48" fill="${opts.accent}" opacity="0.35"/>
      <path d="M0,${h * 0.72} Q${w * 0.5},${h * 0.46} ${w},${h * 0.72} L${w},${h} L0,${h} Z" fill="#0f172a" opacity="0.9"/>
      <path d="M${w * 0.15},${h * 0.7} Q${w * 0.5},${h * 0.5} ${w * 0.85},${h * 0.7}" fill="none" stroke="${opts.accent}" stroke-width="3" opacity="0.65"/>
      <circle cx="${w * 0.46}" cy="${h * 0.53}" r="10" fill="#f8fafc" opacity="0.9"/>
      <circle cx="${w * 0.53}" cy="${h * 0.54}" r="9" fill="#34d399" opacity="0.85"/>
    `;
  } else if (opts.silhouette === 'tower') {
    centerArt = `
      <circle cx="${w * 0.5}" cy="${h * 0.28}" r="72" fill="url(#glow)" opacity="0.6"/>
      <polygon points="${w * 0.5},${h * 0.14} ${w * 0.38},${h * 0.78} ${w * 0.62},${h * 0.78}" fill="#1b2538" stroke="${opts.accent}" stroke-width="2" opacity="0.9"/>
      <line x1="${w * 0.34}" y1="${h * 0.36}" x2="${w * 0.66}" y2="${h * 0.36}" stroke="${opts.accent}" stroke-width="3" opacity="0.7"/>
      <line x1="${w * 0.31}" y1="${h * 0.54}" x2="${w * 0.69}" y2="${h * 0.54}" stroke="${opts.accent}" stroke-width="3" opacity="0.7"/>
    `;
  } else if (opts.silhouette === 'closeup') {
    centerArt = `
      <circle cx="${w * 0.5}" cy="${h * 0.44}" r="${h * 0.28}" fill="url(#glow)" opacity="0.55"/>
      <ellipse cx="${w * 0.5}" cy="${h * 0.46}" rx="68" ry="86" fill="#1e293b" stroke="${opts.accent}" stroke-width="2.5" opacity="0.9"/>
      <line x1="${w * 0.2}" y1="${h * 0.42}" x2="${w * 0.8}" y2="${h * 0.42}" stroke="${opts.accent}" stroke-width="1.5" stroke-dasharray="6 4" opacity="0.65"/>
      <circle cx="${w * 0.43}" cy="${h * 0.42}" r="6" fill="#f8fafc"/>
      <circle cx="${w * 0.57}" cy="${h * 0.42}" r="6" fill="#f8fafc"/>
    `;
  } else {
    centerArt = `
      <circle cx="${w * 0.35}" cy="${h * 0.35}" r="${h * 0.25}" fill="url(#glow)" opacity="0.5"/>
      <path d="M0,${h * 0.76} L${w},${h * 0.64} L${w},${h} L0,${h} Z" fill="#090a10" opacity="0.88"/>
      <path d="M${w * 0.24},${h * 0.68} L${w * 0.76},${h * 0.28}" stroke="${opts.accent}" stroke-width="3" opacity="0.75"/>
      <circle cx="${w * 0.38}" cy="${h * 0.52}" r="18" fill="#f8fafc" opacity="0.88"/>
      <circle cx="${w * 0.64}" cy="${h * 0.46}" r="16" fill="${opts.accent}" opacity="0.85"/>
    `;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${opts.bgStart}"/>
        <stop offset="52%" stop-color="${opts.bgMid}"/>
        <stop offset="100%" stop-color="${opts.bgEnd}"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${opts.accent}" stop-opacity="0.75"/>
        <stop offset="100%" stop-color="${opts.accent}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    <g stroke="#ffffff" stroke-opacity="0.08" stroke-width="1">
      <line x1="${w * 0.15}" y1="0" x2="${w * 0.08}" y2="${h}"/>
      <line x1="${w * 0.35}" y1="0" x2="${w * 0.28}" y2="${h}"/>
      <line x1="${w * 0.58}" y1="0" x2="${w * 0.51}" y2="${h}"/>
      <line x1="${w * 0.78}" y1="0" x2="${w * 0.71}" y2="${h}"/>
      <line x1="${w * 0.92}" y1="0" x2="${w * 0.85}" y2="${h}"/>
    </g>
    ${centerArt}
    <rect x="20" y="20" width="${w - 40}" height="${h - 40}" fill="none" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1" rx="8"/>
    <rect x="32" y="32" width="160" height="28" rx="6" fill="#09090d" fill-opacity="0.72" stroke="${opts.accent}" stroke-opacity="0.45"/>
    <text x="44" y="50" fill="${opts.accent}" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="700">${opts.tag}</text>
    <rect x="0" y="${h - 110}" width="${w}" height="110" fill="#151924" fill-opacity="0.78"/>
    <text x="34" y="${h - 58}" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="700">${opts.title}</text>
    <text x="34" y="${h - 28}" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="14">${opts.subtitle}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function buildDemoShowcaseProject(existingId?: string): ProjectState {
  const now = Date.now();
  const id = existingId || 'proj_demo_showcase';

  const imgBaiBase = makeCinemaSvgPoster({
    title: '白素贞 · 素白执伞',
    subtitle: '清冷温婉 · 宋代极简素纱长衫 · 手执青竹油纸伞',
    tag: 'CHAR 01 · 主定妆',
    bgStart: '#0f172a',
    bgMid: '#1e1b4b',
    bgEnd: '#1b2538',
    accent: '#38bdf8',
    aspect: '1:1',
    silhouette: 'heroine',
  });

  const imgBaiWet = makeCinemaSvgPoster({
    title: '白素贞 · 雨夜战损',
    subtitle: '白衣染墨微湿 · 冷蓝雨夜高反差逆光 · 剑意凛然',
    tag: 'LOOK 02 · 湿衣战损',
    bgStart: '#1b2538',
    bgMid: '#172554',
    bgEnd: '#162032',
    accent: '#60a5fa',
    aspect: '1:1',
    silhouette: 'closeup',
  });

  const imgBaiGold = makeCinemaSvgPoster({
    title: '白素贞 · 水漫金山',
    subtitle: '玄黑金纹披风 · 狂风巨浪压境 · 东方浓烈块面',
    tag: 'LOOK 03 · 法相庄严',
    bgStart: '#1c1917',
    bgMid: '#451a03',
    bgEnd: '#1e2230',
    accent: '#f59e0b',
    aspect: '1:1',
    silhouette: 'heroine',
  });

  const imgQingBase = makeCinemaSvgPoster({
    title: '小青 · 青霜执刃',
    subtitle: '灵动果决 · 苍翠劲装短打 · 佩青霜双短刀',
    tag: 'CHAR 02 · 主定妆',
    bgStart: '#052e16',
    bgMid: '#064e3b',
    bgEnd: '#1b2538',
    accent: '#34d399',
    aspect: '1:1',
    silhouette: 'warrior',
  });

  const imgQingNight = makeCinemaSvgPoster({
    title: '小青 · 屋脊夜行',
    subtitle: '暗青斗篷 · 雨雾冷光侧逆轮廓 · 蓄势待发',
    tag: 'LOOK 02 · 夜行潜伏',
    bgStart: '#042f2e',
    bgMid: '#115e59',
    bgEnd: '#162032',
    accent: '#2dd4bf',
    aspect: '1:1',
    silhouette: 'warrior',
  });

  const imgSceneBridge = makeCinemaSvgPoster({
    title: '西湖断桥 · 冷雨夜',
    subtitle: '青石拱桥映寒波 · 远山墨色如盖 · 满幅斜雨与灯笼暖点',
    tag: 'SCENE 01 · 空间锚点',
    bgStart: '#1b2538',
    bgMid: '#1e293b',
    bgEnd: '#162032',
    accent: '#38bdf8',
    aspect: '16:9',
    silhouette: 'bridge',
  });

  const imgSceneTower = makeCinemaSvgPoster({
    title: '雷峰塔下 · 暮色水雾',
    subtitle: '古塔矗立苍穹 · 金红残阳破开冷青云层 · 压迫感对称构图',
    tag: 'SCENE 02 · 空间锚点',
    bgStart: '#1e1b4b',
    bgMid: '#31102f',
    bgEnd: '#1e2230',
    accent: '#f43f5e',
    aspect: '16:9',
    silhouette: 'tower',
  });

  const shot1Start = makeCinemaSvgPoster({
    title: 'sg_001 · 极远景俯拍断桥',
    subtitle: '暴雨如注，青石断桥横跨墨色水面，两道身影一白一青执伞缓步',
    tag: 'SHOT 01 · 0:06 · WS',
    bgStart: '#1b2538',
    bgMid: '#0f172a',
    bgEnd: '#162032',
    accent: '#38bdf8',
    aspect: '16:9',
    silhouette: 'bridge',
  });

  const shot1End = makeCinemaSvgPoster({
    title: 'sg_001_end · 桥心驻足回眸',
    subtitle: '油纸伞微微抬起，冷雨顺伞骨滑落，白素贞定格于桥心轴线左侧',
    tag: 'SHOT 01 END · 尾帧',
    bgStart: '#0c1322',
    bgMid: '#1e293b',
    bgEnd: '#1b2538',
    accent: '#38bdf8',
    aspect: '16:9',
    silhouette: 'heroine',
  });

  const shot2Start = makeCinemaSvgPoster({
    title: 'sg_002 · 白素贞特写推镜',
    subtitle: '缓慢推镜至眼部大特写，冷蓝雨夜逆光勾勒清冷侧颜',
    tag: 'SHOT 02 · 0:05 · CU',
    bgStart: '#0f172a',
    bgMid: '#1e1b4b',
    bgEnd: '#162032',
    accent: '#60a5fa',
    aspect: '16:9',
    silhouette: 'closeup',
  });

  const shot3Start = makeCinemaSvgPoster({
    title: 'sg_003 · 小青按刀警觉横移',
    subtitle: '小青居画面右侧三分位，右手按住青霜短刀，雨珠自刀锷震落',
    tag: 'SHOT 03 · 0:06 · MS',
    bgStart: '#052e16',
    bgMid: '#064e3b',
    bgEnd: '#162032',
    accent: '#34d399',
    aspect: '16:9',
    silhouette: 'warrior',
  });

  const shot4Start = makeCinemaSvgPoster({
    title: 'sg_004 · 雷峰塔暮色仰拍',
    subtitle: '低角度对称仰拍古塔剪影，金红闪电撕裂冷青天幕，大块面色彩对撞',
    tag: 'SHOT 04 · 0:08 · LOW',
    bgStart: '#1e1b4b',
    bgMid: '#4c0519',
    bgEnd: '#1e2230',
    accent: '#f43f5e',
    aspect: '16:9',
    silhouette: 'tower',
  });

  const shot5Start = makeCinemaSvgPoster({
    title: 'sg_005 · 双姝并肩破阵跟拍',
    subtitle: '白素贞与小青一左一右破浪疾行，衣袂与雨幕交织成水墨韵律',
    tag: 'SHOT 05 · 0:05 · TRACK',
    bgStart: '#1b2538',
    bgMid: '#1e1b4b',
    bgEnd: '#042f2e',
    accent: '#a855f7',
    aspect: '16:9',
    silhouette: 'duel',
  });

  const rawScript = `标题：《青蛇·断桥夜雨》东方电影美学示范漫剧

第一场：外景 · 西湖断桥 · 暴雨夜
墨色云层压低，暴雨倾盆落在青石拱桥上。
白素贞（27岁，素白纱衫，手执青竹油纸伞）立于断桥左侧，神色清冷从容。
小青（22岁，苍翠短打，腰佩青霜双短刀）紧随其右，目光警觉地扫视雨幕。

白素贞
千年烟雨，不过是这一场因果。

小青
姐姐，雷峰塔的钟声又响了，我们破阵吧！`;

  return {
    id,
    title: '青蛇·断桥夜雨 (示范工程)',
    createdAt: now - 3600_000,
    lastModified: now,
    stage: 'canvas',
    directorSkillId: 'zhang-yimou-color-ritual',
    canvasLayout: {
      script: { x: 36, y: 44 },
      'character:char_bai': { x: 290, y: 44 },
      'character:char_qing': { x: 290, y: 224 },
      'scene:scene_bridge': { x: 544, y: 44 },
      'scene:scene_tower': { x: 544, y: 224 },
      'shot:shot_001': { x: 798, y: 44 },
      'shot:shot_002': { x: 1052, y: 44 },
      'shot:shot_003': { x: 798, y: 224 },
      'shot:shot_004': { x: 1052, y: 224 },
      'shot:shot_005': { x: 1306, y: 134 },
    },
    targetDuration: '60s',
    language: '中文',
    visualStyle: '张艺谋 · 东方浓烈块面美学',
    shotGenerationModel: DEFAULT_CHAT_MODEL,
    rawScript,
    scriptData: {
      title: '青蛇·断桥夜雨',
      genre: '东方奇幻 / 电影感武侠',
      logline: '暴雨夜西湖断桥，白素贞与小青在雷峰塔钟声压境下并肩破阵，以东方极简高饱和色彩块面演绎宿命对决。',
      storyParagraphs: [
        {
          id: 1,
          text: '暴雨如注的西湖断桥上，白素贞执青竹油纸伞驻足回眸，小青按住青霜双短刀警惕四周。',
          sceneRefId: 'scene_bridge',

        },
        {
          id: 2,
          text: '远处雷峰塔在暮色金红闪电中矗立，双姝一白一青并肩迎向漫天风雨。',
          sceneRefId: 'scene_tower',

        },
      ],
      characters: [
        {
          id: 'char_bai',
          name: '白素贞 | 白蛇',
          gender: '女',
          age: '27',
          personality: '清冷温婉、沉静果决、极具东方古典气韵',
          visualPrompt: 'Oriental cinema heroine, flowing pure white silk hanfu, holding bamboo oil-paper umbrella in heavy rain, high contrast rim light, Zhang Yimou color blocking',
          referenceImage: imgBaiBase,
          primaryVariationId: 'var_bai_wet',
          props: ['青竹油纸伞', '白玉竹笛'],
          voiceProfile: {
            name: '清冷御姐音',
            tone: '沉静从容、尾音微凉',
            sampleUrl: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=',
          },
          variations: [
            {
              id: 'var_bai_wet',
              name: '湿衣战损',
              visualPrompt: 'White silk robe stained with ink and rain, cold blue backlight, resolute gaze',
              referenceImage: imgBaiWet,
            },
            {
              id: 'var_bai_gold',
              name: '水漫金山',
              visualPrompt: 'Black and gold ceremonial cloak over white silk, giant waves and storm',
              referenceImage: imgBaiGold,
            },
          ],
        },
        {
          id: 'char_qing',
          name: '小青 | 青蛇',
          gender: '女',
          age: '22',
          personality: '灵动飒爽、快意恩仇、锋芒毕露',
          visualPrompt: 'Emerald green martial arts attire, twin short blades at waist, rain droplets on sharp bangs, cinematic wuxia lighting',
          referenceImage: imgQingBase,
          props: ['青霜双短刀'],
          voiceProfile: {
            name: '飒爽少女音',
            tone: '清脆利落、爆发力强',
            sampleUrl: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=',
          },
          variations: [
            {
              id: 'var_qing_night',
              name: '夜行潜伏',
              visualPrompt: 'Dark teal cloak in heavy rain mist, hand on twin blades, low key lighting',
              referenceImage: imgQingNight,
            },
          ],
        },
      ],
      scenes: [
        {
          id: 'scene_bridge',
          location: '西湖断桥',
          time: '暴雨夜',
          atmosphere: '墨色冷雨交加、青石桥面反光、极简东方留白与高反差冷暖点缀',
          visualPrompt: 'Ancient Chinese stone arch bridge in torrential rain at night, ink-wash mountains in mist, symmetrical composition, Zhang Yimou aesthetic',
          referenceImage: imgSceneBridge,
        },
        {
          id: 'scene_tower',
          location: '雷峰塔下',
          time: '暮色雷雨',
          atmosphere: '古塔剪影压迫、金红残阳与冷青雷云大块面对撞',
          visualPrompt: 'Towering ancient pagoda silhouetted against crimson lightning and dark cyan storm clouds, monumental symmetry',
          referenceImage: imgSceneTower,
        },
      ],
    },
    shots: [
      {
        id: 'shot_001',
        sceneId: 'scene_bridge',
        actionSummary: '极远景俯拍西湖断桥，暴雨如注，白素贞与小青一白一青执伞缓步走上桥心。',
        dialogue: '',
        cameraMovement: '俯拍缓慢横移 (WS)',
        shotSize: '极远景 (EWS)',

        characters: ['char_bai', 'char_qing'],
        characterVariations: { char_bai: 'var_bai_wet' },
        continuity: {
          staging: '白素贞居左（轴线左侧），小青居右半步跟随',
          propsInUse: ['青竹油纸伞'],
          startState: '两人刚踏上断桥石阶',
          endState: '驻足于断桥最高处中心',
        },
        keyframes: [
          {
            id: 'kf_001_start',
            type: 'start',
            visualPrompt: 'Extreme wide shot overhead of stone bridge in rain, white and green silhouettes with umbrella',
            imageUrl: shot1Start,
            status: 'completed',
          },
          {
            id: 'kf_001_end',
            type: 'end',
            visualPrompt: 'Medium wide shot at bridge center, white snake heroine raising oil-paper umbrella',
            imageUrl: shot1End,
            status: 'completed',
          },
        ],
      },
      {
        id: 'shot_002',
        sceneId: 'scene_bridge',
        actionSummary: '镜头缓慢推向白素贞面部特写，伞沿抬起，雨水顺着竹骨滑落，眼神清冷而坚定。',
        dialogue: '白素贞：“千年烟雨，不过是这一场因果。”',
        cameraMovement: '缓慢推镜 (Push-in)',
        shotSize: '大特写 (ECU)',

        characters: ['char_bai'],
        characterVariations: { char_bai: 'var_bai_wet' },
        continuity: {
          staging: '白素贞保持画面左侧三分位，视线朝右前方',
          propsInUse: ['青竹油纸伞'],
          constraints: '保持湿衣战损定妆与冷蓝侧逆光一致',
          startState: '伞沿半遮面庞',
          endState: '伞沿抬起露出完整双眸',
        },
        keyframes: [
          {
            id: 'kf_002_start',
            type: 'start',
            visualPrompt: 'Extreme close up of Bai Suzhen under bamboo umbrella in rain, cold blue rim light',
            imageUrl: shot2Start,
            status: 'completed',
          },
        ],
      },
      {
        id: 'shot_003',
        sceneId: 'scene_bridge',
        actionSummary: '小青立于右侧，右手猛然按住腰间青霜双短刀，刀锷震落细碎雨珠，侧首望向远方。',
        dialogue: '小青：“姐姐，雷峰塔的钟声又响了，我们破阵吧！”',
        cameraMovement: '定机位微摇 (Static)',
        shotSize: '中近景 (MCU)',

        characters: ['char_qing'],
        characterVariations: { char_qing: 'var_qing_night' },
        continuity: {
          staging: '小青居画面右侧三分位，与镜头 2 白素贞形成正反打视线呼应',
          propsInUse: ['青霜双短刀'],
          startState: '右手搭上刀柄',
          endState: '青霜短刀出鞘半寸寒光闪烁',
        },
        keyframes: [
          {
            id: 'kf_003_start',
            type: 'start',
            visualPrompt: 'Medium close up of Xiaoqing in emerald attire gripping twin short blades in heavy rain',
            imageUrl: shot3Start,
            status: 'completed',
          },
        ],
      },
      {
        id: 'shot_004',
        sceneId: 'scene_tower',
        actionSummary: '低角度对称仰拍雷峰塔巨型剪影，金红色闪电划破深青色夜空，钟声激起层层水雾。',
        dialogue: '',
        cameraMovement: '低角度仰拍固定 (Low Angle)',
        shotSize: '大远景 (ELS)',

        characters: [],
        continuity: {
          staging: '雷峰塔严格居于画面正中央对称轴线',
          constraints: '遵循张艺谋导演美学：仪式感对称构图 + 黑青金红大色块碰撞',
        },
        keyframes: [
          {
            id: 'kf_004_start',
            type: 'start',
            visualPrompt: 'Low angle symmetrical wide shot of Leifeng Pagoda silhouetted against crimson lightning',
            imageUrl: shot4Start,
            status: 'completed',
          },
        ],
      },
      {
        id: 'shot_005',
        sceneId: 'scene_tower',
        actionSummary: '高速横移跟拍，白素贞与小青一白一青并肩踏浪疾驰，衣袂与漫天暴雨交织成极具张力的水墨长卷。',
        dialogue: '',
        cameraMovement: '高速侧面跟拍 (Tracking)',
        shotSize: '全景 (FS)',

        characters: ['char_bai', 'char_qing'],
        characterVariations: { char_bai: 'var_bai_gold', char_qing: 'var_qing_night' },
        continuity: {
          staging: '白素贞在左、小青在右，两人向画面右前方雷峰塔方向突进',
          propsInUse: ['青竹油纸伞', '青霜双短刀'],
          startState: '双姝同时腾空跃起',
          endState: '定格于剑光与伞影交汇瞬间',
        },
        keyframes: [
          {
            id: 'kf_005_start',
            type: 'start',
            visualPrompt: 'Dynamic tracking shot of white and green heroines charging through storm waves',
            imageUrl: shot5Start,
            status: 'completed',
          },
        ],
      },
    ],
    agentPlan: {
      id: 'plan_demo_001',
      projectId: id,
      createdAt: now - 1800_000,
      status: 'approved',
      model: 'Director-Agent-Pro',
      sourceSnapshot: 'demo',
      summary: '已挂载【张艺谋 · 东方浓烈块面美学】Skill，按 5 阶段工业化流程完成《青蛇·断桥夜雨》角色锚定、空间轴线规划与 5 组高张力分镜拆解。',
      steps: [
        {
          title: '制作计划与导演美学挂载',
          description: '确立《青蛇·断桥夜雨》60s 叙事弧线，挂载张艺谋大色块高反差仪式感镜头规范。',
          writeScope: '全项目规范 (已就绪)',
        },
        {
          title: '核心角色与场景资产锚点',
          description: '锁定白素贞（素白/湿衣战损/水漫金山）与小青（青霜双刀）主定妆，建立西湖断桥与雷峰塔空间基准。',
          writeScope: '2 个角色 · 2 个场景',
        },
        {
          title: '分镜列表与站位连续性记忆',
          description: '严格遵守左白右青 180° 轴线规则，拆解 5 个核心镜头并校验对白与时长冲突。',
          writeScope: '镜头 1 ~ 镜头 5',
        },
        {
          title: '关键帧与动态视频生成',
          description: '为每个镜头合成首尾关键帧定妆画幅，注入导演运镜与色彩约束词。',
          writeScope: '5 组关键帧与视频区间',
        },
        {
          title: '后期配音、混音与成片交付',
          description: '完成角色音色匹配、环境雨声/古钟压限与 EDL 交付清单校验。',
          writeScope: '成片导出序列',
        },
      ],
    },
    workspaceActivities: [
      {
        id: 'act_demo_1',
        instruction: '使用 @张艺谋 · 东方浓烈块面美学 拆解《青蛇·断桥夜雨》前 5 个核心分镜，保持白素贞在左、小青在右的轴线连续性。',
        scope: { kind: 'shot', id: 'shot_001' },
        createdAt: now - 900_000,
        status: 'applied',
        model: 'Director-Agent-Pro',
        message: '已按照【张艺谋 · 东方浓烈块面美学】完成 5 组镜头排布、站位记忆与首尾帧电影感画幅设定。你可以直接在左侧画布点击任意镜头卡片或底部 .md 规范卡进行微调。',
      },
    ],
    isParsingScript: false,
    renderLogs: [],
  };
}
