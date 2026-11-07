// 主题初始化：支持「清爽白色 (light)」与「柔和暗色 (dark)」双主题无缝切换
(function () {
  var saved = 'dark';
  try {
    var stored = localStorage.getItem('ai_manga_theme');
    if (stored === 'light' || stored === 'dark') {
      saved = stored;
    } else {
      localStorage.setItem('ai_manga_theme', 'dark');
    }
  } catch (e) {}
  var isLight = saved === 'light';
  document.documentElement.classList.toggle('light', isLight);
  document.documentElement.classList.toggle('dark', !isLight);
  document.documentElement.setAttribute('data-theme', saved);
})();
