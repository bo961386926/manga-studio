# 漫剧工场 (MangaStudio) — 20位国内外电影大师美学 Skills 本地资产包

本目录包含为「漫剧工场」(`gcc-printfilm`) 阶段二深度拆解引擎专门提炼的 **20 位国内外殿堂级导演（10 位中国名导 + 10 位外国名导）美学 Skills 规范全集与代码模块**。

## 一、本地文件清单

1. **[domestic-10-directors.md](./domestic-10-directors.md)**：国内 10 大名导（张艺谋、贾樟柯、王家卫、徐克、姜文、陈凯歌、侯孝贤、李安、胡金铨、乌尔善）的完整四件套 `Skill` 规范（`skill.md` + `媒体生成.md` + `提示词写作.md` + `剪辑交付.md`）。
2. **[international-10-directors.md](./international-10-directors.md)**：国外 10 大名导（克里斯托弗·诺兰、丹尼斯·维伦纽瓦、韦斯·安德森、大卫·芬奇、昆汀·塔伦蒂诺、黑泽明、斯坦利·库布里克、新海诚、宫崎骏、今敏）的完整四件套 `Skill` 规范。
3. **[directorSkills.ts](./directorSkills.ts)**：可直接放入 `gcc-printfilm/services/directorSkills.ts` 的 TypeScript 生产引擎模块，内含全部 20 位导演的结构化配置 (`BUILTIN_DIRECTOR_SKILLS`)、**对白—时长矛盾预检器 (`evaluateDialogueDurationConflict`)** 与 **导演美学上下文编译器 (`buildDirectorSkillPromptBlock`)**。

## 二、一键同步至 `gcc-printfilm` 项目目录命令

在终端执行以下命令即可将本目录的 20 位名导 Skills 文档与代码同步进你的本地仓库：

```bash
cp /tmp/manga-studio-director-skills/directorSkills.ts /Users/wuxb/Desktop/QH-Dev/AIProgects/gcc-printfilm/services/directorSkills.ts
cp /tmp/manga-studio-director-skills/domestic-10-directors.md /Users/wuxb/Desktop/QH-Dev/AIProgects/gcc-printfilm/docs/国内10大名导美学Skills规范.md
cp /tmp/manga-studio-director-skills/international-10-directors.md /Users/wuxb/Desktop/QH-Dev/AIProgects/gcc-printfilm/docs/国外10大名导美学Skills规范.md
```
