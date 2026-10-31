import React, { useEffect, useState } from 'react';
import { apiFetch } from '../../services/storageService';

export default function GenerationCost({jobId, running = false}: {jobId?: string; running?: boolean}) {
  const [prices, setPrices] = useState<{image:number; video:number} | null>(null);
  const [cost, setCost] = useState<{charged:number; refunded:number; net:number} | null>(null);
  useEffect(() => {
    let live = true;
    apiFetch('/credits/prices').then(value => {if(live) setPrices(value);}).catch(() => {if(live) setPrices(null);});
    return () => {live = false;};
  }, [running]);
  useEffect(() => {
    let live = true;
    setCost(null);
    if (!jobId) return;
    const refresh = () => apiFetch(`/credits/jobs/${encodeURIComponent(jobId)}`).then(value => {if(live) setCost(value);}).catch(() => {if(live) setCost(null);});
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    return () => {live=false; window.clearInterval(timer);};
  }, [jobId, running]);
  return <div className="rounded-xl border border-white/10 bg-slate-900 p-4 text-sm text-slate-300 space-y-2" aria-live="polite">
    <div className="flex flex-wrap justify-between gap-2"><span>平台积分预估 / 次</span><span>图片 {prices?.image ?? '未知'} · 视频 {prices?.video ?? '未知'}</span></div>
    <p className="text-xs leading-5">以提交时服务端计价为准；提示词增强等额外调用另计。</p>
    {jobId && <div className="border-t border-white/10 pt-2">本次视频净消耗：<strong className="text-white">{cost ? `${cost.net} 积分` : '未知'}</strong>{cost && <span className="block text-xs mt-1">已扣 {cost.charged} · 已退 {cost.refunded}</span>}</div>}
  </div>;
}
