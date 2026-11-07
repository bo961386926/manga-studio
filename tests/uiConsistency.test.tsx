import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'fs';
import path from 'path';
import { AlertProvider } from '../components/GlobalAlert';
import Sidebar from '../components/Sidebar';
import ProjectCanvas from '../components/ProjectCanvas';
import WorkspaceInspector from '../components/WorkspaceInspector';
import { DirectorSkillsModal } from '../components/DirectorSkillsModal';
import Dashboard from '../components/Dashboard';
import ModelConfigModal from '../components/ModelConfig';
import Onboarding from '../components/Onboarding';
import StageScript from '../components/StageScript';
import StageAssets from '../components/StageAssets';
import StageDirector from '../components/StageDirector';
import StageExport from '../components/StageExport';
import StagePrompts from '../components/StagePrompts';
import AuthPage from '../components/AuthPage';
import AdminPanel from '../components/admin/AdminPanel';
import MigrationWizard from '../components/MigrationWizard';
import { buildDemoShowcaseProject } from '../services/demoProject';

describe('Full-App Multi-Page UI & Dual Theme Consistency Audit', () => {
  const demoProject = buildDemoShowcaseProject('test_demo_id');

  it('renders Sidebar with dual-theme switcher (清爽白色 / 柔和暗色), project switcher, and 20 Director Skills entry', () => {
    const html = renderToStaticMarkup(
      <Sidebar
        currentStage="canvas"
        setStage={() => {}}
        onExit={() => {}}
        projectName={demoProject.title}
        projectId={demoProject.id}
        directorSkillId={demoProject.directorSkillId}
        projectList={[demoProject]}
        onShowDirectorSkills={() => {}}
        onShowModelConfig={() => {}}
      />
    );

    expect(html).toContain('清爽白色');
    expect(html).toContain('柔和暗色');
    expect(html).toContain('开始创作');
    expect(html).toContain('创作工作台');
    expect(html).toContain('技能 · 导演库');
    expect(html).toContain('当前：张艺谋美学');
    expect(html).toContain('青蛇·断桥夜雨 (示范工程)');
  });

  it('renders ProjectCanvas in default infinite canvas mode with dual-theme button, visual media cards, 4 markdown cards, minimap, and 5-stage Agent tracker', () => {
    const html = renderToStaticMarkup(
      <ProjectCanvas
        project={demoProject}
        updateProject={() => {}}
        onOpen={() => {}}
        onOpenDirectorSkills={() => {}}
        onLoadDemoProject={() => {}}
      />
    );

    expect(html).toContain('画布');
    expect(html).toContain('宫格');
    expect(html).toContain('列表');
    expect(html).toContain('导演美学：张艺谋');
    expect(html).toContain('小地图');
    expect(html).toContain('data:image/svg+xml;utf8,');
    expect(html).toContain('sg_001.mp4');
    expect(html).toContain('sg_005.mp4');
    expect(html).toContain('使用说明.md');
    expect(html).toContain('制作计划.md');
    expect(html).toContain('站位记忆.md');
    expect(html).toContain('分镜列表.md');
    expect(html).toContain('1. 制作计划');
    expect(html).toContain('2. 资产锚点');
    expect(html).toContain('3. 分镜');
    expect(html).toContain('4. 视频生成');
    expect(html).toContain('5. 后期');
    expect(html).toContain('输入想创作的内容。 @ 选择素材或插件 · / 使用技能');
  });

  it('renders Dashboard, DirectorSkillsModal, ModelConfigModal, Onboarding, WorkspaceInspector, StageScript, StageAssets, StageDirector, StageExport, StagePrompts, AdminPanel, and AuthPage without dark-gradient leaks', () => {
    const wrap = (node: React.ReactNode) =>
      renderToStaticMarkup(<AlertProvider>{node}</AlertProvider>);

    const dashboardHtml = wrap(<Dashboard onOpenProject={() => {}} />);
    expect(dashboardHtml).toContain('项目库');
    expect(dashboardHtml).not.toContain('#07111f');
    expect(dashboardHtml).not.toContain('h-[240px]');

    const skillsHtml = wrap(
      <DirectorSkillsModal
        isOpen={true}
        onClose={() => {}}
        project={demoProject}
        onSelectSkill={() => {}}
      />
    );
    expect(skillsHtml).toContain('全球电影大师美学 Skills 库');
    expect(skillsHtml).toContain('全部导演 (20)');

    const modelConfigHtml = wrap(<ModelConfigModal isOpen={true} onClose={() => {}} />);
    expect(modelConfigHtml).toContain('请使用自建网关接入模型');
    expect(modelConfigHtml).not.toContain('服务商 API KEY');
    expect(modelConfigHtml).not.toContain('全局配置');
    expect(modelConfigHtml.length).toBeGreaterThan(100);

    const onboardingHtml = wrap(<Onboarding onComplete={() => {}} onQuickStart={() => {}} />);
    expect(onboardingHtml.length).toBeGreaterThan(100);

    const inspectorHtml = wrap(
      <WorkspaceInspector
        project={demoProject}
        scope={{ kind: 'shot', id: 'shot_001' }}
        updateProject={() => {}}
        onOpen={() => {}}
      />
    );
    expect(inspectorHtml).toContain('当前采用');

    const scriptHtml = wrap(<StageScript project={demoProject} updateProject={() => {}} />);
    expect(scriptHtml.length).toBeGreaterThan(100);

    const assetsHtml = wrap(<StageAssets project={demoProject} updateProject={() => {}} />);
    expect(assetsHtml).toContain('白素贞');

    const directorHtml = wrap(
      <StageDirector
        project={demoProject}
        updateProject={() => {}}
        saveSubmissionSnapshot={async () => {}}
      />
    );
    expect(directorHtml.length).toBeGreaterThan(100);

    const exportHtml = wrap(<StageExport project={demoProject} />);
    expect(exportHtml).toContain('青蛇·断桥夜雨');

    const promptsHtml = wrap(<StagePrompts project={demoProject} updateProject={() => {}} />);
    expect(promptsHtml.length).toBeGreaterThan(100);

    const adminHtml = wrap(<AdminPanel onBack={() => {}} />);
    expect(adminHtml).not.toContain('#07111f');

    const authHtml = wrap(<AuthPage onAuthed={() => {}} />);
    expect(authHtml).not.toContain('#07111f');

    const migrationHtml = wrap(
      <MigrationWizard
        user={{ id: '1', email: 'admin@manga.local', role: 'admin', status: 'active' }}
      />
    );
    expect(migrationHtml).toBe('');
  });

  it('verifies Dashboard, AuthPage, and AdminPanel source files have no unmapped #07111f dark gradients or fixed h-[240px] card overflows', () => {
    const dashCode = fs.readFileSync(
      path.resolve(__dirname, '../components/Dashboard.tsx'),
      'utf8'
    );
    expect(dashCode).not.toContain('#07111f');
    expect(dashCode).not.toContain('h-[240px]');
    expect(dashCode).toContain('min-h-[268px]');

    const authCode = fs.readFileSync(
      path.resolve(__dirname, '../components/AuthPage.tsx'),
      'utf8'
    );
    expect(authCode).not.toContain('#07111f');

    const adminCode = fs.readFileSync(
      path.resolve(__dirname, '../components/admin/AdminPanel.tsx'),
      'utf8'
    );
    expect(adminCode).not.toContain('#07111f');
  });
});
