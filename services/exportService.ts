import { ProjectState } from '../types';

async function downloadFile(urlOrBase64: string): Promise<Blob> {
  if (urlOrBase64.startsWith('data:video/')) {
    const base64Data = urlOrBase64.split(',')[1];
    const binaryString = atob(base64Data);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return new Blob([bytes], { type: 'video/mp4' });
  }
  
  const response = await fetch(urlOrBase64);
  if (!response.ok) {
    throw new Error(`下载失败: ${response.statusText}`);
  }
  return await response.blob();
}

export async function downloadMasterVideo(
  project: ProjectState,
  onProgress?: (phase: string, progress: number) => void
): Promise<void> {
  try {
    const completedShots = project.shots.filter(shot => shot.interval?.videoUrl);
    
    if (completedShots.length === 0) {
      throw new Error('没有可导出的视频片段');
    }

    onProgress?.('正在加载 ZIP 库...', 0);
    
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();

    onProgress?.('下载视频片段...', 10);

    const failedFiles: string[] = [];
    for (let i = 0; i < completedShots.length; i++) {
      const shot = completedShots[i];
      const videoUrl = shot.interval!.videoUrl!;
      const shotNum = String(i + 1).padStart(3, '0');
      const fileName = `shot_${shotNum}.mp4`;
      
      try {
        const videoBlob = await downloadFile(videoUrl);
        zip.file(fileName, videoBlob);
        
        const progress = 10 + Math.round((i + 1) / completedShots.length * 75);
        onProgress?.(`下载中 (${i + 1}/${completedShots.length})...`, progress);
      } catch (err) {
        console.error(`下载视频片段 ${i + 1} 失败:`, err);
        failedFiles.push(fileName);
      }
    }

    if (failedFiles.length > 0) {
      throw new Error(`未能下载 ${failedFiles.length} 个视频片段（${failedFiles.slice(0, 3).join('、')}${failedFiles.length > 3 ? '等' : ''}），未生成不完整 ZIP`);
    }

    onProgress?.('正在生成 ZIP 文件...', 85);

    const zipBlob = await zip.generateAsync(
      { type: 'blob' },
      (metadata) => {
        const progress = 85 + Math.round(metadata.percent / 10);
        onProgress?.('正在压缩...', progress);
      }
    );

    onProgress?.('准备下载...', 95);

    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.scriptData?.title || project.title || 'master'}_videos.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    onProgress?.('完成！', 100);
  } catch (error) {
    console.error('视频导出失败:', error);
    throw error;
  }
}

export function estimateTotalDuration(project: ProjectState): number {
  return project.shots.reduce((acc, shot) => {
    return acc + (shot.interval?.duration || 10);
  }, 0);
}

export async function downloadSourceAssets(
  project: ProjectState,
  onProgress?: (phase: string, progress: number) => void
): Promise<void> {
  try {
    onProgress?.('正在加载 ZIP 库...', 0);
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();

    const assets: { url: string; path: string }[] = [];

    if (project.scriptData?.characters) {
      for (const char of project.scriptData.characters) {
        if (char.referenceImage) {
          assets.push({
            url: char.referenceImage,
            path: `characters/${char.name.replace(/[\/\\?%*:|"<>]/g, '_')}_base.jpg`
          });
        }
        if (char.variations) {
          for (const variation of char.variations) {
            if (variation.referenceImage) {
              assets.push({
                url: variation.referenceImage,
                path: `characters/${char.name.replace(/[\/\\?%*:|"<>]/g, '_')}_${variation.name.replace(/[\/\\?%*:|"<>]/g, '_')}.jpg`
              });
            }
          }
        }
      }
    }

    if (project.scriptData?.scenes) {
      for (const scene of project.scriptData.scenes) {
        if (scene.referenceImage) {
          assets.push({
            url: scene.referenceImage,
            path: `scenes/${scene.location.replace(/[\/\\?%*:|"<>]/g, '_')}.jpg`
          });
        }
      }
    }

    if (project.shots) {
      for (let i = 0; i < project.shots.length; i++) {
        const shot = project.shots[i];
        const shotNum = String(i + 1).padStart(3, '0');
        
        if (shot.keyframes) {
          for (const keyframe of shot.keyframes) {
            if (keyframe.imageUrl) {
              assets.push({
                url: keyframe.imageUrl,
                path: `shots/shot_${shotNum}_${keyframe.type}_frame.jpg`
              });
            }
          }
        }

        if (shot.interval?.videoUrl) {
          assets.push({
            url: shot.interval.videoUrl,
            path: `videos/shot_${shotNum}.mp4`
          });
        }
      }
    }

    if (assets.length === 0) {
      throw new Error('没有可下载的资源');
    }

    onProgress?.('正在下载资源...', 5);

    const failedAssets: string[] = [];
    for (let i = 0; i < assets.length; i++) {
      const asset = assets[i];
      try {
        const blob = await downloadFile(asset.url);
        zip.file(asset.path, blob);
        
        const progress = 5 + Math.round((i + 1) / assets.length * 80);
        onProgress?.(`下载中 (${i + 1}/${assets.length})...`, progress);
      } catch (error) {
        console.error(`下载资源失败: ${asset.path}`, error);
        failedAssets.push(asset.path);
      }
    }

    if (failedAssets.length > 0) {
      throw new Error(`未能下载 ${failedAssets.length} 个资源（${failedAssets.slice(0, 3).join('、')}${failedAssets.length > 3 ? '等' : ''}），未生成不完整 ZIP`);
    }

    onProgress?.('正在生成 ZIP 文件...', 90);

    const zipBlob = await zip.generateAsync(
      { type: 'blob' },
      (metadata) => {
        const progress = 90 + Math.round(metadata.percent / 10);
        onProgress?.('正在压缩...', progress);
      }
    );

    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.scriptData?.title || project.title || 'project'}_source_assets.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    onProgress?.('完成！', 100);
  } catch (error) {
    console.error('下载源资源失败:', error);
    throw error;
  }
}
