// Author: forsearch | Updated: 2026-11-01
// 漫剧工场 (MangaStudio) — 阶段二核心资产：20位国内外电影大师美学 Skills 引擎 (10 国内 + 10 国外)
// 对标 Flova 1.5「Skill = 核心规则 skill.md + 媒体生成.md + 提示词写作.md + 剪辑交付.md」四件套结构

import type { ProjectState } from '../types';

export interface DirectorSkillPlaybooks {
  /** 1. 大纲与电影美学规范 (skill.md) */
  aestheticsMd: string;
  /** 2. 角色定妆与媒体生成规范 (媒体生成.md) */
  mediaGenMd: string;
  /** 3. 分镜提示词写作公式 (提示词写作.md) */
  promptGuideMd: string;
  /** 4. 剪辑节奏与音轨交付规范 (剪辑交付.md) */
  editingDeliveryMd: string;
}

export interface DirectorSkill {
  id: string;
  name: string;
  directorName: string;
  region: 'domestic' | 'international';
  representativeWorks: string[];
  category: '大师美学' | '武侠古风' | '动漫游戏' | '都市情感' | '悬疑科幻';
  summary: string;
  defaultAspectRatio: '16:9' | '9:16' | '1:1';
  colorAndLightingSignature: string;
  cameraAndBlockingRules: string;
  characterCastingRules: string;
  negativeConstraints: string;
  avgShotSeconds: number;
  playbooks: DirectorSkillPlaybooks;
}

export const BUILTIN_DIRECTOR_SKILLS: DirectorSkill[] = [
  // ==================== 国内 10 大名导 Skills ====================
  {
    id: 'zhang-yimou-color-ritual',
    name: '大风国色：张艺谋电影美学',
    directorName: '张艺谋',
    region: 'domestic',
    representativeWorks: ['《英雄》', '《影》', '《大红灯笼高高挂》', '《十面埋伏》'],
    category: '大师美学',
    summary: '中国传统高纯度色块碰撞（朱红、玄黑、墨青、月白）、深宅帷幔框式对称构图、风雨雪自然介质参演与动静极化武侠剪辑。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '35mm东方武侠胶片质感，单场主色调统御全局（朱红、玄黑、墨青、月白），室内暖烛火与窗外冷蓝雨夜强烈对冲，丝绸与水滴高光锐利。',
    cameraAndBlockingRules:
      '前中后三层框式纵深构图（前景红纱/窗棂/竹林/雨帘遮挡，中景人物左右对峙，远景留白），缓慢横移轨（Tracking）与凌厉特写交替。',
    characterCastingRules:
      '东方古典骨相，眉眼细长留白；双人同框必须强化色系与材质反差（如月白真丝宽袖 vs 墨青黑革劲装），绑定竹笛、软剑、油纸伞等专属道具。',
    negativeConstraints: '严禁现代塑料感、严禁过度磨皮网红脸、严禁杂乱背景与无意义晃动。',
    avgShotSeconds: 6,
    playbooks: {
      aestheticsMd: '# 大风国色：张艺谋电影美学 (skill.md)\n- 单场纯粹主色块统御（朱红/玄黑/墨青/月白）\n- 廊柱、屏风、垂纱构建“画中画”框式仪式构图\n- 狂风、暴雨、落叶、水滴作为情绪与动作物理介质',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 角色定妆四宫格锁定东方古典电影脸与胶片肤质\n- 双人同框在脸型、眼型、主装色系、专属兵器四维度彻底拉开反差',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[35mm东方武侠胶片质感] + [前中后三层框式构图：前景半透明红纱/竹影/雨帘遮挡] + [人物左右对峙站位与服饰材质细节] + [高饱和纯色碰撞与室内暖烛火 vs 窗外冷蓝雨夜反差] + [克制的推轨或缓慢横移运镜]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 蓄势阶段采用 6~8 秒静止或缓移长镜头，交锋瞬间切 2~3 秒高频特写\n- 突出古琴、竹笛、大鼓与自然雨声，对白期间配乐压低至 20%',
    },
  },
  {
    id: 'jia-zhangke-town-realism',
    name: '山河纪实：贾樟柯时代长镜头美学',
    directorName: '贾樟柯',
    region: 'domestic',
    representativeWorks: ['《小武》', '《站台》', '《三峡好人》', '《山河故人》', '《江湖儿女》'],
    category: '都市情感',
    summary: '县城废墟与江畔横移长镜头、冷峻纪实中突现超现实魔幻意象、环境同期噪音与时代怀旧金曲反差。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '阴天自然散射青灰与北方县城黄土灰尘色调，穿插录像厅/歌舞厅昏暗红蓝霓虹，真实粗粝生活质感。',
    cameraAndBlockingRules:
      '中远景固定或极缓慢水平横摇长镜头（Pan），将渺小人物嵌入拆迁废墟、国道、渡口与厂房环境，偶发插入超现实奇观镜头。',
    characterCastingRules:
      '极具年代生活质感的真实面孔（旧西装、皮夹克、县城烫发、搪瓷缸、摩的头盔），眼神内敛倔强。',
    negativeConstraints: '严禁影楼精致打光、严禁悬浮偶像剧妆容、严禁过度戏剧化夸张表情。',
    avgShotSeconds: 8,
    playbooks: {
      aestheticsMd: '# 山河纪实：贾樟柯时代长镜头美学 (skill.md)\n- 中远景横摇长镜头展现时代空间与人的关系\n- 在写实日常中植入超现实魔幻隐喻（如巨型建筑升空、街头舞剑）',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 场景锁定县城街角、江轮渡口、旧厂房、绿皮火车等高细节年代空间\n- 角色衣着带真实褶皱与灰尘肌理',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[中国县城纪实电影质感] + [中远景景深长镜头构图] + [斑驳砖墙/拆迁江畔/国道灰尘环境] + [人物穿年代感旧衣置于画面偏侧] + [阴天自然散射光或录像厅昏暗霓虹] + [冷静克制的平稳横摇运镜]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 保留火车声、汽笛、县城广播等同期环境声，转场切入怀旧流行金曲',
    },
  },
  {
    id: 'wong-kar-wai-neon-memory',
    name: '流光暗涌：王家卫抽帧慢门美学',
    directorName: '王家卫',
    region: 'domestic',
    representativeWorks: ['《花样年华》', '《重庆森林》', '《春光乍泄》', '《阿飞正传》', '《一代宗师》'],
    category: '都市情感',
    summary: '杜可风式高感胶片颗粒、抽帧慢门拖影（Step Printing）、门框/百叶窗偷窥式前景遮挡与欲言又止的独白留白。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '浓郁祖母绿、暗绯红与昏黄钨丝灯高反差撞色，潮湿雨夜街道霓虹倒影，面部半明半暗。',
    cameraAndBlockingRules:
      '隔着门框、百叶窗、楼梯拐角、玻璃水珠或梳妆镜反射拍摄人物局部与侧颜，配合慢快门抽帧运动模糊。',
    characterCastingRules:
      '复古港风与民国故事感骨相，高领修身旗袍、油头西装、廓形风衣，绑定旧怀表、船票、酒杯、雨伞等信物。',
    negativeConstraints: '严禁平光无阴影画面、严禁空旷无遮挡数码感、严禁直白喧闹表演。',
    avgShotSeconds: 5,
    playbooks: {
      aestheticsMd: '# 流光暗涌：王家卫抽帧慢门美学 (skill.md)\n- 抽帧拖影制造“主体凝滞、世界流逝”的时间错位感\n- 门框、镜面、雨窗构建私密偷窥视角',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 角色特写聚焦低垂眼睑、指尖微颤、旗袍领口与侧颜轮廓光',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[王家卫式35mm高感胶片颗粒, 抽帧慢门微拖影] + [前景门框/百叶窗/雨夜玻璃强遮挡窥视构图] + [人物侧颜半明半暗高反差光影] + [浓郁祖母绿与钨丝灯暖黄撞色] + [贴近面部的广角缓慢摇移]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 采用第一人称时间锚点内心独白贯穿画面，配以大提琴华尔兹或探戈旋律',
    },
  },
  {
    id: 'tsui-hark-kinetic-wuxia',
    name: '奇崛江湖：徐克新武侠视觉美学',
    directorName: '徐克',
    region: 'domestic',
    representativeWorks: ['《新龙门客栈》', '《青蛇》', '《笑傲江湖II东方不败》', '《刀》', '《龙门飞甲》'],
    category: '武侠古风',
    summary: '超广角畸变张力、斜角（Dutch Angle）奇险构图、狂沙衣袂流体动力学与短促凌厉的高速动作蒙太奇。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '大漠狂沙金黄、残阳血红或幽冥鬼魅青绿，强烈逆光剪影与剑刃寒光反射，空气充满尘埃与火星。',
    cameraAndBlockingRules:
      '极低机位仰拍、斜角构图（Dutch Angle）、超广角贴近前景兵刃尖端急推，以及 360 度高速环绕镜头。',
    characterCastingRules:
      '兼具侠气与妖气的鲜明江湖面孔，斗笠、多层飘逸纱衣、湿发、奇门兵刃，动作舒展且极具爆发力。',
    negativeConstraints: '严禁呆板平视站桩对话、严禁无风静态摆拍、严禁绵软无力的动作。',
    avgShotSeconds: 4,
    playbooks: {
      aestheticsMd: '# 奇崛江湖：徐克新武侠视觉美学 (skill.md)\n- 斜线与极端透视打破常规平衡\n- 人未动风先起，披风、发丝、狂沙始终处于流体运动中',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 武打拆解为「起势蓄力特写 → 兵刃交锋极近景 → 身法腾挪全景」三拍结构',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[徐克新武侠超广角奇险斜构图] + [前景兵刃寒光抵近镜头, 狂风飞沙/水花飞溅] + [侠客极具爆发力的腾跃身姿与纱衣流体翻涌] + [强烈逆光剪影与冷青暖红戏剧光] + [高速急推或环绕跟拍]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 单镜 2~4 秒高速快切，突出破风声、金铁交鸣与急促民乐鼓点',
    },
  },
  {
    id: 'jiang-wen-romp-rhythm',
    name: '烈日狂想：姜文荷尔蒙快剪美学',
    directorName: '姜文',
    region: 'domestic',
    representativeWorks: ['《阳光灿烂的日子》', '《鬼子来了》', '《太阳照常升起》', '《让子弹飞》', '《邪不压正》'],
    category: '大师美学',
    summary: '高饱和暖金烈日或高反差黑白胶片、机关枪式正反打跳切、大仰角狂放气场与荒诞浪漫主义隐喻。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '浓烈刺眼的金色阳光、屋顶暖瓦与深邃阴影对比（或极致高反差黑白颗粒），色彩饱满炙热。',
    cameraAndBlockingRules:
      '极低机位大仰拍展现人物掌控感、越过桌面的急速横摇、高频正反打面部特写跳切。',
    characterCastingRules:
      '充满力量感与江湖狡黠感的硬朗骨相，军大衣、民国礼帽、麻匪面具、怀表、左轮/驳壳枪。',
    negativeConstraints: '严禁拖沓沉闷节奏、严禁苍白无力台词、严禁阴柔寡淡色调。',
    avgShotSeconds: 4,
    playbooks: {
      aestheticsMd: '# 烈日狂想：姜文荷尔蒙快剪美学 (skill.md)\n- 溢出屏幕的生命力与烈日暖金光影\n- 高密度台词博弈配合快节奏跳切',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 角色神情自信张扬或暗藏机锋，构图强化几何对称与仰视威压',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[姜文电影35mm高饱和暖金胶片质感] + [极具张力的低角度仰拍或对称桌面构图] + [人物荷尔蒙爆发的微表情与干脆利落的肢体动作] + [浓烈阳光与深邃阴影对比] + [快速横摇或急推面部特写]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 台词紧贴重音卡点切镜，配以铜管进行曲或交响乐形成荒诞史诗反差',
    },
  },
  {
    id: 'chen-kaige-poetic-spectacle',
    name: '盛世悲歌：陈凯歌戏剧奇观美学',
    directorName: '陈凯歌',
    region: 'domestic',
    representativeWorks: ['《霸王别姬》', '《黄土地》', '《荆轲刺秦王》', '《妖猫传》'],
    category: '武侠古风',
    summary: '戏剧舞台式顶逆光烟雾、盛唐鎏金绯红奇观、繁复对称宫廷景深与“盛极而衰”的宿命悲剧感。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '鎏金、绯红、孔雀蓝盛唐浓墨重彩，强烈的舞台聚光灯束穿透空气烟尘与飘落金箔。',
    cameraAndBlockingRules:
      '庄重对称的深宫/戏台大景深构图，高空俯拍极乐奇观全景与凄美面部慢镜头特写交替。',
    characterCastingRules:
      '极具戏剧张力的盛妆华服（京剧凤冠水袖、盛唐襦裙、羽衣少年），眼神痴绝凄美。',
    negativeConstraints: '严禁简陋寡淡布景、严禁现代生活化松散站位。',
    avgShotSeconds: 6,
    playbooks: {
      aestheticsMd: '# 盛世悲歌：陈凯歌戏剧奇观美学 (skill.md)\n- 将建筑空间化作命运舞台，顶逆光烟雾营造神圣与幻灭感',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 强化繁复刺绣、金箔光斑、戏妆油彩与宫廷烛火层次',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[陈凯歌式东方华丽史诗电影感] + [舞台聚光灯束穿透空气烟尘与金箔飘落] + [盛唐鎏金绯红与幽暗深宫反差] + [人物身着繁复刺绣华服置于中心景深处] + [庄重缓慢的推轨或大俯拍全景]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 高潮处采用升格慢动作配合京剧锣鼓点或悲怆交响弦乐',
    },
  },
  {
    id: 'hou-hsiao-hsien-poetic-stillness',
    name: '留白气韵：侯孝贤唐风长镜头美学',
    directorName: '侯孝贤',
    region: 'domestic',
    representativeWorks: ['《刺客聂隐娘》', '《悲情城市》', '《海上花》', '《戏梦人生》'],
    category: '大师美学',
    summary: '纯自然烛光与天光照明、重重丝绸帷幔呼吸感遮挡、李屏宾式微摇长镜头与山林云雾诗意留白。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '古典油画般的暖金烛火暗调与清晨山林冷润青绿，胶片质感温润厚重，无人工数码补光痕迹。',
    cameraAndBlockingRules:
      '摄影机静立于纱幔与屏风之后，随微风与人物走动做极轻微的呼吸式缓摇（Long Take Pan），把冲突隐入留白。',
    characterCastingRules:
      '唐代或古典东方考究织物纹理（重磅锦缎、发簪、匕首），人物神情沉静内敛，不动声色。',
    negativeConstraints: '严禁高频碎切镜头、严禁刺眼霓虹数码光、严禁夸张外放表演。',
    avgShotSeconds: 8,
    playbooks: {
      aestheticsMd: '# 留白气韵：侯孝贤唐风长镜头美学 (skill.md)\n- 以静制动，用纱幔浮动、烛火摇曳与山林云雾构建东方气韵',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 锁定纯烛火/自然天光光效与丝绸、木建筑真实肌理',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[侯孝贤《刺客聂隐娘》胶片油画质感] + [重重半透明丝绸帷幔与雕花屏风前景遮挡] + [纯烛火暖金暗调自然布光] + [人物静立或缓步穿行于深邃古建空间] + [极度克制平稳的固定或微摇长镜头]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 长镜头平均 7~10 秒，突出风声、鸟鸣、更鼓等细腻环境声景',
    },
  },
  {
    id: 'ang-lee-repressed-tension',
    name: '暗流张力：李安写意江湖与心理博弈美学',
    directorName: '李安',
    region: 'domestic',
    representativeWorks: ['《卧虎藏龙》', '《色，戒》', '《少年派的奇幻漂流》', '《饮食男女》'],
    category: '大师美学',
    summary: '温润典雅的东方写意构图、精准视线交错与微表情心理拉扯、“文戏武拍、武戏诗拍”的韵律控制。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '典雅克制的玉青、竹绿与江南白墙黛瓦暖灰（或复古旧上海暖褐），柔和侧逆光细腻勾勒眼神变化。',
    cameraAndBlockingRules:
      '平稳流畅的推拉与贴身跟拍，利用狭窄空间（牌桌、车厢）或失重空间（竹林梢头、水面）外化人物内心试探。',
    characterCastingRules:
      '温润含蓄而内心波澜壮阔的东方演员气质，素雅侠客装或考究复古旗袍，眼神戏极具层次。',
    negativeConstraints: '严禁浮夸瞪眼表演、严禁脱离人物心理的无意义炫技镜头。',
    avgShotSeconds: 6,
    playbooks: {
      aestheticsMd: '# 暗流张力：李安写意江湖与心理博弈美学 (skill.md)\n- 礼教克制表象下的情感暗流，用眼神交错与肢体距离制造悬念',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 角色近景强调眼神高光与微表情，动作戏强调轻盈韵律而非暴力血腥',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[李安《卧虎藏龙》细腻写意胶片质感] + [典雅玉青竹林或古典庭院空间] + [双人微妙的身体距离与眼神交锋中近景] + [柔和侧逆光勾勒面部微表情与呼吸起伏] + [平稳流畅的推拉与跟拍运镜]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 严格按视线转移与呼吸停顿切镜，配以大提琴独奏与轻柔风竹声',
    },
  },
  {
    id: 'king-hu-zen-choreography',
    name: '禅意武侠：胡金铨京剧调度与古画空间美学',
    directorName: '胡金铨',
    region: 'domestic',
    representativeWorks: ['《侠女》', '《龙门客栈》', '《空山灵雨》', '《山中传奇》', '《大醉侠》'],
    category: '武侠古风',
    summary: '宋元山水画留白构图、翠竹林丁达尔斜阳晨雾、客栈立体回廊京剧式走位亮相与短促失重飞跃剪辑。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '温润古典邵氏宽银幕胶片色彩，竹林斜射阳光、古刹晨雾与木质客栈暖调光影。',
    cameraAndBlockingRules:
      '宽银幕横向跟拍与仰拍腾跃交替，将二层客栈楼梯、古寺飞檐作为立体调度棋盘，定格戏曲感“亮相”姿态。',
    characterCastingRules:
      '考究明代衣冠（竹笠、飞鱼服、素色僧袍、长剑、折扇），身段挺拔利落，目光如炬。',
    negativeConstraints: '严禁现代仙侠廉价光污染、严禁杂乱无章的站位。',
    avgShotSeconds: 4,
    playbooks: {
      aestheticsMd: '# 禅意武侠：胡金铨京剧调度与古画空间美学 (skill.md)\n- 宋元山水画意境与京剧锣鼓点节奏完美融合',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 场景强化竹林光束、山间云雾与古建筑木结构纵深',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[胡金铨经典宽银幕武侠美学, 宋元山水画构图] + [翠竹林斜射丁达尔阳光与晨雾/古客栈木质二层回廊] + [明代侠客戴竹笠持长剑的戏曲感亮相站位] + [温润古典胶片色彩] + [干脆利落的横移跟拍与仰拍腾跃]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 腾跃动作切分为短促凌厉的分镜，配合京剧单皮鼓、竹板与空山鸟鸣',
    },
  },
  {
    id: 'wuershan-mythic-industrial',
    name: '神话重工：乌尔善东方青铜与壁画史诗美学',
    directorName: '乌尔善',
    region: 'domestic',
    representativeWorks: ['《封神第一部：朝歌风云》', '《寻龙诀》', '《画皮II》', '《异人之下》'],
    category: '武侠古风',
    summary: '商周青铜器饕餮纹与道教水陆壁画美学、浓烈朱砂红与青铜绿碰撞、恢弘对称宫殿与神话重工业群像调度。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '朱砂红、青铜冷绿、玄铁黑与黄金火光高反差交织，体积光束穿透幽暗秘境或宏伟殿堂。',
    cameraAndBlockingRules:
      '大跨度史诗推拉、皇权中心对称俯仰机位与高速环绕升格镜头，凸显神话巨物与阵列压迫感。',
    characterCastingRules:
      '极具雕塑感的英雄骨相或妖异魅惑造型，青铜黄金甲胄、图腾冠冕、皮毛战袍与本命神兵。',
    negativeConstraints: '严禁小家子气布景、严禁塑料感劣质盔甲、严禁扁平无层次打光。',
    avgShotSeconds: 5,
    playbooks: {
      aestheticsMd: '# 神话重工：乌尔善东方青铜与壁画史诗美学 (skill.md)\n- 融合商周青铜纹样与元明水陆画色彩，打造东方神话重工业史诗感',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 角色甲胄、图腾武器与瑞兽光影必须具备真实金属与玉石物理质感',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[乌尔善《封神》级东方神话重工业电影质感] + [恢弘商周青铜纹样宫殿/诡谲地下秘境空间] + [浓烈朱砂红、青铜冷绿与黄金火光交织] + [人物身披精雕甲胄或华丽妖服、气场磅礴] + [大跨度史诗推拉或环绕升格镜头]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 宏大全景与近身搏杀交替，配以埙、编钟、战鼓与低频史诗管弦乐',
    },
  },

  // ==================== 国外 10 大名导 Skills ====================
  {
    id: 'christopher-nolan-imax-time',
    name: '冷峻时空：诺兰 IMAX 实拍与交叉蒙太奇美学',
    directorName: 'Christopher Nolan (克里斯托弗·诺兰)',
    region: 'international',
    representativeWorks: ['《盗梦空间》', '《星际穿越》', '《蝙蝠侠：黑暗骑士》', '《奥本海默》'],
    category: '悬疑科幻',
    summary: '65mm IMAX 胶片冷峻青灰实拍质感、硬核几何建筑空间、多线时间轴交叉剪辑与谢帕德音阶倒计时压迫感。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '冷冽青蓝（Teal & Slate Grey）、深邃扎实黑位与极克制的钨丝灯/火焰琥珀高光对比，高锐度实拍肌理。',
    cameraAndBlockingRules:
      '越肩紧逼跟拍（Over-the-Shoulder Tracking）、极浅景深面部大特写与 IMAX 宏大实景广角交替。',
    characterCastingRules:
      '冷峻精英写实骨相，剪裁利落的正装、风衣或宇航/战术服，必须绑定旋转陀螺、怀表等核心时间信物。',
    negativeConstraints: '严禁卡通萌系画风、严禁廉价荧光绿幕感、严禁松散拖沓节奏。',
    avgShotSeconds: 4,
    playbooks: {
      aestheticsMd: '# 冷峻时空：诺兰 IMAX 实拍与交叉蒙太奇美学 (skill.md)\n- 时间即倒计时，多条不同时间尺度的叙事线高频交叉并置',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 锁定 65mm 胶片冷青灰质感与核心时间信物道具一致性',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[Christopher Nolan IMAX 65mm 胶片实拍电影质感] + [冷峻青灰与深邃暗部高反差布光] + [硬核几何建筑空间或失重折叠走廊] + [人物神情高度紧绷、手持核心信物] + [手持贴身越肩跟拍或极浅景深面部大特写]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 镜头时长随高潮逼近从 5s 压缩至 2s，融入秒针滴答声与低频铜管轰鸣',
    },
  },
  {
    id: 'denis-villeneuve-brutalist-scale',
    name: '巨物史诗：维伦纽瓦粗野主义与单色雾霭美学',
    directorName: 'Denis Villeneuve (丹尼斯·维伦纽瓦)',
    region: 'international',
    representativeWorks: ['《沙丘》', '《银翼杀手2049》', '《降临》', '《边境杀手》'],
    category: '悬疑科幻',
    summary: '极简粗野主义巨型建筑/飞船与渺小人物的极限尺度对比、罗杰·迪金斯式单色大气尘雾光影与神圣庄重运镜。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '单色温浓重介质统御全场（如辐射橙黄沙暴、荒原冷雾灰、深海青蓝或黑白红外日光），强烈的逆光剪影。',
    cameraAndBlockingRules:
      '极远景展现占满画面的几何巨物与边缘渺小人类剪影，摄影机做极其缓慢、庄重、不可阻挡的推进或俯仰。',
    characterCastingRules:
      '冷冽雕塑感面容，废土机能蒸馏服、斗篷面纱或高领大衣，眼神深邃苍凉。',
    negativeConstraints: '严禁杂乱琐碎背景、严禁五颜六色杂光、严禁轻浮跳切。',
    avgShotSeconds: 7,
    playbooks: {
      aestheticsMd: '# 巨物史诗：维伦纽瓦粗野主义与单色雾霭美学 (skill.md)\n- 用极简几何巨物与单色浓雾制造神圣而压抑的未来史诗感',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 场景图必须拉满尺度对比（巨型建筑/飞船占 85% 画面，人物如尘埃）',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[Denis Villeneuve & Roger Deakins 史诗电影摄影] + [极简粗野主义巨型几何建筑/飞船与渺小人物剪影强烈尺度对比] + [浓重单色大气尘雾/沙暴橙黄或冷冽青蓝体积光] + [庄重缓慢的极远景推轨或仰拍]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 单镜保持 6~8 秒沉静凝视，配以荒原风声与震撼低频合成器音墙',
    },
  },
  {
    id: 'wes-anderson-pastel-symmetry',
    name: '绝对对称：韦斯·安德森复古粉彩与正交美学',
    directorName: 'Wes Anderson (韦斯·安德森)',
    region: 'international',
    representativeWorks: ['《布达佩斯大饭店》', '《月升王国》', '《犬之岛》', '《了不起的狐狸爸爸》'],
    category: '大师美学',
    summary: '100% 中心对称一点透视构图、高明度马卡龙复古粉彩调色盘、玩具屋横截面布景与 90 度正交甩镜/横移。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '茱萸粉、薄荷绿、芥末黄、湖水蓝高明度复古粉彩撞色，均匀柔和的平面化布光。',
    cameraAndBlockingRules:
      '严格中心对称构图，摄影机仅做水平 90 度急速甩镜（Whip Pan）、平行横轨、垂直俯拍陈列（Knolling）或直线急推。',
    characterCastingRules:
      '考究复古制服、灯芯绒西装、贝雷帽与圆眼镜；人物居中正面直视镜头，表情一本正经（Deadpan）。',
    negativeConstraints: '严禁斜角畸变、严禁手持晃动、严禁阴暗脏乱色调。',
    avgShotSeconds: 5,
    playbooks: {
      aestheticsMd: '# 绝对对称：韦斯·安德森复古粉彩与正交美学 (skill.md)\n- 微缩模型般的秩序感，主体严格居中，道具对称陈列',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 场景与角色立绘全部采用正面平视中心对称构图与马卡龙复古色盘',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[Wes Anderson 标志性绝对中心对称一点透视构图] + [高明度复古粉彩调色盘：茱萸粉、芥末黄与薄荷绿] + [人物着考究复古制服居中正面直视镜头、表情冷面严肃] + [玩具屋般精致对称陈列的道具细节] + [柔和胶片布光与正交平视机位]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 配合居中复古章节卡与轻快拨弦乐节拍精准切镜',
    },
  },
  {
    id: 'david-fincher-precision-noir',
    name: '精密暗黑：大卫·芬奇病态暗调与机械跟拍美学',
    directorName: 'David Fincher (大卫·芬奇)',
    region: 'international',
    representativeWorks: ['《七宗罪》', '《搏击俱乐部》', '《社交网络》', '《消失的爱人》', '《十二宫》'],
    category: '悬疑科幻',
    summary: '低饱和病态黄绿与冷铁灰暗调、手术刀般与角色动作100%机械同步的锁定运镜、冷酷都市心理惊悚张力。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '荧光灯管下的病态黄绿（Sickly Yellow-Green）、阴雨冷青灰与深邃暗部，金属与玻璃冷冽反光。',
    cameraAndBlockingRules:
      '摄影机与角色的头部移动或视线转向保持100%机械同步平移与推拉，角色停则镜头瞬间锁定静止。',
    characterCastingRules:
      '冷峻写实都市面孔，风衣、连帽衫、工装，眼神偏执冷静，证物、笔记本、屏幕荧光细节锐利。',
    negativeConstraints: '严禁温暖甜美滤镜、严禁松散晃动镜头、严禁浮夸表情。',
    avgShotSeconds: 5,
    playbooks: {
      aestheticsMd: '# 精密暗黑：大卫·芬奇病态暗调与机械跟拍美学 (skill.md)\n- 冷静客观到令人窒息的机械同步机位与病态黄绿/冷青暗调',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 锁定阴雨或夜间室内荧光灯顶光，保持高反差暗部细节',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[David Fincher 冷酷悬疑电影质感] + [低饱和病态黄绿与冷青灰荧光灯暗调布光] + [阴雨都市房间或审讯室严谨三分法构图] + [人物置于冷暗阴影中、眼神偏执冷静] + [机械般极其精准平滑的同步横移或微推机位]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 对话节奏凌厉紧凑，背景铺设低频工业环境电子脉冲音',
    },
  },
  {
    id: 'quentin-tarantino-pulp-tension',
    name: '暴力美学：昆汀后备箱仰拍与复古撞色美学',
    directorName: 'Quentin Tarantino (昆汀·塔伦蒂诺)',
    region: 'international',
    representativeWorks: ['《低俗小说》', '《杀死比尔》', '《无耻混蛋》', '《被解救的姜戈》', '《落水狗》'],
    category: '大师美学',
    summary: '后备箱超低角度仰拍（Trunk Shot）、西部片式突然急推面部特写（Crash Zoom）、高饱和明黄鲜红撞色与长对话蓄力爆发。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '35mm 复古宽银幕胶片高饱和撞色（明黄、血红、深黑、蔚蓝），强烈的逆光剪影与霓虹灯牌。',
    cameraAndBlockingRules:
      '地面/后备箱极低机位仰拍、90度垂直上帝正俯拍（Overhead Shot）、长跟拍后突然急推眼部极限大特写（Crash Zoom）。',
    characterCastingRules:
      '极具符号感的酷烈造型（黄黑运动服、黑西装窄领带、牛仔帽、武士刀、左轮枪），神情嚣张或冷酷决绝。',
    negativeConstraints: '严禁寡淡灰暗配色、严禁中规中矩的平庸机位。',
    avgShotSeconds: 5,
    playbooks: {
      aestheticsMd: '# 暴力美学：昆汀后备箱仰拍与复古撞色美学 (skill.md)\n- 漫长紧绷的对话蓄力 + 瞬间爆发的急推变焦与高饱和风格化动作戏',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 强化明黄、鲜红与深黑的漫画感色块对比，突出兵刃与眼神特写',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[Quentin Tarantino 35mm 复古宽银幕胶片质感] + [极低机位后备箱仰拍或西部片眼部极限大特写] + [高饱和明黄、鲜红与深黑强烈撞色] + [角色手持武士刀/左轮枪的酷烈姿态] + [极具冲击力的快速急推变焦 Crash Zoom]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 重音卡点切镜，配合复古冲浪摇滚吉他或意大利西部片口哨配乐',
    },
  },
  {
    id: 'akira-kurosawa-weather-movement',
    name: '动态电影：黑泽明暴烈气象与几何群像美学',
    directorName: 'Akira Kurosawa (黑泽明)',
    region: 'international',
    representativeWorks: ['《七武士》', '《乱》', '《罗生门》', '《用心棒》', '《影武者》'],
    category: '武侠古风',
    summary: '倾盆暴雨/狂风浓烟全天候自然介质、长焦镜头空间压缩、动态几何三角形群像站位与硬朗划像转场（Wipe）。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '晚期《乱》式的浓烈原色（赤红、金黄、苍蓝）或早期《七武士》极致高反差黑白光影，空气中充满雨柱、泥浆、尘暴与浓烟。',
    cameraAndBlockingRules:
      '长焦镜头压缩前后景制造贴面肉搏压迫感；三名以上角色严格构成动态三角形构图；伴随奔跑做横向急速跟拍与划像转场。',
    characterCastingRules:
      '粗粝威严的战国铠甲、浪人旧衣、背旗，面部沾满雨水与泥浆，眼神如困兽般凌厉。',
    negativeConstraints: '严禁风平浪静的干净布景、严禁呆板一字排开站位。',
    avgShotSeconds: 4,
    playbooks: {
      aestheticsMd: '# 动态电影：黑泽明暴烈气象与几何群像美学 (skill.md)\n- 每一帧必须同时包含气象运动（雨/风/烟）、人物运动与摄影机运动',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 群像镜头强制采用动态三角形或对角线高低错落站位',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[黑泽明《七武士》《乱》史诗电影美学, 长焦镜头空间压缩] + [倾盆暴雨泥浆飞溅或狂风浓烟滚滚的自然介质] + [武士呈动态几何三角形对峙站位] + [浓烈色彩或高反差黑白光影] + [横向急速跟拍与硬朗划像转场]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 动接动（Cutting on Action）在动作顶点切镜，暴雨声、马蹄声与太鼓震耳欲聋',
    },
  },
  {
    id: 'stanley-kubrick-one-point-dread',
    name: '冷酷凝视：库布里克深邃一点透视与心理惊悚美学',
    directorName: 'Stanley Kubrick (斯坦利·库布里克)',
    region: 'international',
    representativeWorks: ['《2001太空漫游》', '《闪灵》', '《发条橙》', '《巴里·林登》'],
    category: '悬疑科幻',
    summary: '催眠式深邃一点透视走廊构图、18mm超广角斯泰迪康贴地跟拍、“低头抬眼”库布里克凝视与纯烛光古典油画感。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '几何冷白发光面板、鲜红墙面高反差对比（或纯自然烛光暖金古典油画暗调）。',
    cameraAndBlockingRules:
      '严格一点透视走廊/大厅中心灭点构图，超广角镜头贴近地面平滑跟随或缓慢后退拉远（Slow Zoom Out）。',
    characterCastingRules:
      '头微低、眉毛压低、双眼向上死死直视镜头的“库布里克凝视（Kubrick Stare）”，神情诡异而极具压迫感。',
    negativeConstraints: '严禁杂乱不对称构图、严禁温馨日常打光。',
    avgShotSeconds: 7,
    playbooks: {
      aestheticsMd: '# 冷酷凝视：库布里克深邃一点透视与心理惊悚美学 (skill.md)\n- 用绝对理性的几何对称一点透视空间，包裹非理性的疯狂与未知恐惧',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 场景强制采用深邃走廊/大厅中心一点透视，角色特写采用库布里克凝视角度',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[Stanley Kubrick 标志性深邃一点透视走廊构图] + [18mm超广角对称空间畸变张力] + [主角头微低、双眼向上直视镜头的库布里克凝视特写] + [高反差几何冷白光源或纯烛光油画暗调] + [平滑冷酷的斯泰迪康贴地缓慢推进或后退跟拍]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 长镜头缓慢推进配合华丽古典交响乐或尖锐刺耳的悬疑弦乐滑音',
    },
  },
  {
    id: 'makoto-shinkai-celestial-light',
    name: '穹顶光影：新海诚星穹云海与丁达尔漫剧美学',
    directorName: 'Makoto Shinkai (新海诚)',
    region: 'international',
    representativeWorks: ['《你的名字。》', '《天气之子》', '《铃芽之旅》', '《言叶之庭》', '《秒速5厘米》'],
    category: '动漫游戏',
    summary: '8K 壁纸级超写实积雨云与紫粉星穹、极致丁达尔逆光发丝高光、铁道/天桥隔空对望与微距物哀空镜转场。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '高通透 HDR 绚丽色彩，紫粉黄昏（Magic Hour）、蔚蓝晴空巨型积雨云、梦幻镜头炫光（Lens Flare）与柏油路雨后积水反光。',
    cameraAndBlockingRules:
      '极远景（宏大天穹与渺小人物）与超微距特写（雨滴落入水洼、瞳孔星光反射、手指擦肩）大幅度交替，常做向天空的垂直仰摇（Tilt Up）。',
    characterCastingRules:
      '清透细腻的日系剧场版动画线条，瞳孔晶莹多层次，发丝边缘带温暖逆光金边（Rim Light）。',
    negativeConstraints: '严禁灰暗脏浊配色、严禁粗劣厚涂或油腻3D风、严禁缺少光反射的平涂。',
    avgShotSeconds: 5,
    playbooks: {
      aestheticsMd: '# 穹顶光影：新海诚星穹云海与丁达尔漫剧美学 (skill.md)\n- 风景即心境，用极致绚丽的天象光影与物理隔断（电车/铁道）投射情感距离',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 锁定日系剧场版最高画质与逆光透光发丝细节，每个场景必带体积光与环境反射',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[新海诚剧场版动画最高画质, 8K超清壁纸级光影] + [壮丽巨型积雨云/紫粉黄昏星穹/丁达尔逆光光束] + [少男少女在铁道口或天桥隔空对望、微风吹拂发丝与衣角] + [梦幻镜头炫光 Lens Flare 与积水倒影] + [垂直仰摇向天空的抒情运镜]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 穿插 2~3 秒情绪空镜（雨滴、红绿灯、列车），配合钢琴与摇滚弦乐卡点爆发',
    },
  },
  {
    id: 'hayao-miyazaki-handdrawn-vitality',
    name: '手绘生机：宫崎骏吉卜力水粉生态与御风美学',
    directorName: 'Hayao Miyazaki (宫崎骏)',
    region: 'international',
    representativeWorks: ['《千与千寻》', '《幽灵公主》', '《哈尔的移动城堡》', '《龙猫》', '《起风了》'],
    category: '动漫游戏',
    summary: '吉卜力温润水粉（Poster Color）手绘自然生态、草浪与飞行流体动态、充满生活烟火气的细节表演与“间”的留白。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '温润手绘水彩肌理，翠绿森林草甸、钴蓝天空、奶油白云与温暖木质室内光，自然漫反射无刺眼锐化。',
    cameraAndBlockingRules:
      '开阔平视全景与御风飞行动态跟拍，留给画面内“风吹草动”与安静呼吸（间 Ma）充足的展示时间。',
    characterCastingRules:
      '吉卜力经典手绘赛璐璐线条，质朴自然的服饰与生动肢体反应（挽袖劳作、奔跑衣角鼓风、头发因风或情绪微炸）。',
    negativeConstraints: '严禁数码霓虹光污染、严禁尖下巴网红脸、严禁冰冷机械3D质感。',
    avgShotSeconds: 6,
    playbooks: {
      aestheticsMd: '# 手绘生机：宫崎骏吉卜力水粉生态与御风美学 (skill.md)\n- 万物皆有风与生命力，在紧张冒险间保留看云、听雨、享美食的治愈留白',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 全局锁定吉卜力水粉手绘背景 + 赛璐璐角色线条，严禁混入写实照片风',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[吉卜力工作室宫崎骏经典手绘动画美学] + [温润水粉厚涂的翠绿草原/奇幻蒸汽城堡与奶油白云蓝天] + [主角充满生命力的奔跑或御风飞行姿态, 衣袂与草浪随风涌动] + [温暖柔和的自然阳光漫反射] + [开阔舒展的跟随平移运镜]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 单镜保持 5~7 秒舒展呼吸感，突出自然风声、水声与久石让式管弦钢琴旋律',
    },
  },
  {
    id: 'satoshi-kon-match-cut-illusion',
    name: '虚实蒙太奇：今敏图形匹配转场与梦境镜像美学',
    directorName: 'Satoshi Kon (今敏)',
    region: 'international',
    representativeWorks: ['《红辣椒》', '《千年女优》', '《未麻的部屋》', '《东京教父》'],
    category: '动漫游戏',
    summary: '跨越时空的完美动作/图形匹配转场（Match Cut）、破碎镜面与车窗双重身份映射、梦境与现实无缝坍塌奇观。',
    defaultAspectRatio: '16:9',
    colorAndLightingSignature:
      '现实都市冷灰暗调与梦境嘉年华极高饱和霓虹金红瞬间切换，镜面、玻璃与电视屏幕多重反射光。',
    cameraAndBlockingRules:
      '锁定同一动作矢量（如横向全力奔跑、推门、回眸）在不同时空场景间做无缝匹配切镜（Match on Action），大量使用镜中镜构图。',
    characterCastingRules:
      '精细写实的成人动画骨相比例；每个核心角色必须配置「现实日常态」与「梦境/异空间化身态」两套强反差变体。',
    negativeConstraints: '严禁低幼Q版画风、严禁上下镜头动作方向断裂不连贯。',
    avgShotSeconds: 4,
    playbooks: {
      aestheticsMd: '# 虚实蒙太奇：今敏图形匹配转场与梦境镜像美学 (skill.md)\n- 现实与梦境边界消融，用同一个动作或图形匹配无缝穿越多重时空',
      mediaGenMd: '# 媒体生成规范 (媒体生成.md)\n- 相邻镜头尾帧与首帧必须锁定相同的人物站位坐标与动作朝向，实现 Match Cut',
      promptGuideMd: '# 提示词写作公式 (提示词写作.md)\n`[今敏《红辣椒》《千年女优》成人剧场版动画美学] + [现实都市房间与超现实绚丽梦境游行无缝交叠空间] + [镜面/玻璃反射出角色另一重身份的面容] + [极具张力的动态奔跑或回眸匹配构图] + [高速穿梭与眩晕感推拉运镜]`',
      editingDeliveryMd: '# 剪辑与成片交付规范 (剪辑交付.md)\n- 动接动无缝硬切，配以平泽进式奇幻高亢的电子合成器交响乐',
    },
  },
];

export function getDirectorSkillById(skillId?: string): DirectorSkill {
  if (skillId) {
    const normalized = skillId === 'zhang-yimou' ? 'zhang-yimou-color-ritual' : skillId;
    const found = BUILTIN_DIRECTOR_SKILLS.find((s) => s.id === normalized);
    if (found) return found;
  }
  return BUILTIN_DIRECTOR_SKILLS[0];
}

export function listDirectorSkillsByRegion(region?: 'domestic' | 'international'): DirectorSkill[] {
  if (!region) return BUILTIN_DIRECTOR_SKILLS;
  return BUILTIN_DIRECTOR_SKILLS.filter((s) => s.region === region);
}

export interface DialogueDurationCheck {
  totalDialogueChars: number;
  estimatedDialogueSeconds: number;
  estimatedActionBufferSeconds: number;
  recommendedTotalSeconds: number;
  targetSeconds: number;
  hasConflict: boolean;
  suggestionMessage: string;
}

/**
 * 阶段二核心能力 1：对白—时长矛盾预检器（结合所选导演 Skill 的平均镜头节奏 avgShotSeconds）
 */
export function evaluateDialogueDurationConflict(
  project: ProjectState,
  skillId?: string
): DialogueDurationCheck {
  const targetStr = project.targetDuration || project.scriptData?.targetDuration || '60s';
  const targetSeconds = parseInt(targetStr.replace(/[^\d]/g, ''), 10) || 60;
  const skill = getDirectorSkillById(skillId || project.directorSkillId || (project as any).skillId);

  let dialogueText = '';
  if (project.shots && project.shots.length > 0) {
    dialogueText = project.shots.map((s) => s.dialogue || '').join('');
  } else if (project.rawScript) {
    const matches = project.rawScript.match(/[“"「『]([^”"」』]+)[”"」』]/g);
    dialogueText = matches
      ? matches.join('')
      : project.rawScript.slice(0, Math.floor(project.rawScript.length * 0.45));
  }

  const cleanChars = dialogueText.replace(/[\s，。！？、；：“”""''（）()…—-]/g, '').length;
  const estimatedDialogueSeconds = Math.ceil(cleanChars / 3.2);
  const shotCount = Math.max(
    project.shots?.length || Math.ceil(targetSeconds / skill.avgShotSeconds),
    4
  );
  const estimatedActionBufferSeconds = shotCount * 2;
  const recommendedTotalSeconds = Math.max(
    targetSeconds,
    Math.ceil((estimatedDialogueSeconds + estimatedActionBufferSeconds) / 10) * 10
  );

  const hasConflict =
    estimatedDialogueSeconds + estimatedActionBufferSeconds > targetSeconds * 1.15;

  const suggestionMessage = hasConflict
    ? `当前对白约 ${cleanChars} 字（朗读约需 ${estimatedDialogueSeconds}s，叠加「${skill.directorName}」风格镜头留白共需约 ${recommendedTotalSeconds}s），原定 ${targetSeconds}s 易导致台词仓促。建议扩充至 ${recommendedTotalSeconds}s 或精简台词。`
    : `对白密度与目标时长（${targetSeconds}s）匹配良好，符合「${skill.directorName}」单镜约 ${skill.avgShotSeconds}s 的叙事节奏。`;

  return {
    totalDialogueChars: cleanChars,
    estimatedDialogueSeconds,
    estimatedActionBufferSeconds,
    recommendedTotalSeconds,
    targetSeconds,
    hasConflict,
    suggestionMessage,
  };
}

/**
 * 阶段二核心能力 2：编译导演 Skill 上下文，自动注入剧本拆解、角色四宫格与分镜生成
 */
export function buildDirectorSkillPromptBlock(skillId?: string): string {
  const skill = getDirectorSkillById(skillId);
  return [
    `【挂载大师导演 Skill：${skill.name} (${skill.directorName} · 代表作：${skill.representativeWorks.join('')})】`,
    `- 色彩与光影签名：${skill.colorAndLightingSignature}`,
    `- 镜头调度与构图法则：${skill.cameraAndBlockingRules}`,
    `- 角色定妆与同框防撞脸法则：${skill.characterCastingRules}`,
    `- 美学禁忌（Negative）：${skill.negativeConstraints}`,
  ].join('\n');
}
