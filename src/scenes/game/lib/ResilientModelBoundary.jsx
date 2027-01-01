import React from 'react';
import { useGLTF, useTexture } from '@react-three/drei';

/**
 * 模型/贴图网络偶发失败自动重试边界（专治 Windows Chrome 并发拉资源时 net::ERR_HTTP2_PROTOCOL_ERROR / Failed to fetch）。
 * - Suspense 加载中照常显示占位；只有请求真正 reject 时才捕获错误；
 * - 捕获后先清空 useGLTF/useTexture 的失败 Promise 缓存，按递增退避延迟重新挂载触发重新下载；
 * - 全程只替换局部模型子树，绝不抛出到外层卸载整个 WebGL Canvas（避免 Context Lost 黑屏）；
 * - 多次重试仍失败时先展示兜底模型（如占位车），并在后台每 20s 慢速继续重试，网络恢复后自动出现。
 */
export const MODEL_RETRY_DELAYS_MS = [800, 1800, 3500, 6000, 10000];

export function nextModelRetryDelayMs(attemptIndex) {
  const i = Math.max(0, Math.min(MODEL_RETRY_DELAYS_MS.length - 1, Number(attemptIndex) || 0));
  return MODEL_RETRY_DELAYS_MS[i];
}

export function clearModelLoaderCaches(urls = []) {
  for (const u of urls || []) {
    if (!u || typeof u !== 'string') continue;
    try { useGLTF.clear(u); } catch (_) { /* 非模型 URL 忽略 */ }
    try { useTexture.clear(u); } catch (_) { /* 非贴图 URL 忽略 */ }
  }
}

export class ResilientModelBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, attempt: 0, key: 0 };
    this.timer = null;
    this.slowTimer = null;
    this.unmounted = false;
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    try { console.warn('[model-retry] 模型/贴图加载失败，准备自动重试：', error?.message || String(error)); } catch (_) { /* ignore */ }
    this.scheduleRetry();
  }

  componentWillUnmount() {
    this.unmounted = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.slowTimer) clearTimeout(this.slowTimer);
  }

  scheduleRetry() {
    if (this.timer) clearTimeout(this.timer);
    if (this.slowTimer) clearTimeout(this.slowTimer);
    const maxFast = this.props.maxRetries ?? 5;
    if (this.state.attempt >= maxFast) {
      // 快重试多次仍失败：保持兜底显示，后台每 20s 慢速再试一次直到成功
      this.slowTimer = setTimeout(() => this.doRetry(), 20000);
      return;
    }
    const delay = nextModelRetryDelayMs(this.state.attempt);
    this.timer = setTimeout(() => this.doRetry(), delay);
  }

  doRetry() {
    if (this.unmounted) return;
    clearModelLoaderCaches(this.props.urls || (this.props.url ? [this.props.url] : []));
    this.setState((s) => ({ hasError: false, attempt: s.attempt + 1, key: s.key + 1 }));
  }

  render() {
    if (this.state.hasError) return this.props.fallback ?? null;
    return <React.Fragment key={this.state.key}>{this.props.children}</React.Fragment>;
  }
}

export default ResilientModelBoundary;

/**
 * Canvas 级自愈边界：万一还有漏网异常逃出场景组件，不让页面死黑一片——
 * 延迟 1.2s 自动重建整个 R3F Canvas（最多 3 次）；仍不行则给出可点击「恢复 3D 画面」按钮一键恢复。
 */
export class CanvasSelfHealBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { crashed: false, key: 0, heals: 0 };
    this.timer = null;
    this.unmounted = false;
  }

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  componentDidCatch(error) {
    try { console.warn('[canvas-heal] 3D 画布异常已拦截，准备自动恢复：', error?.message || String(error)); } catch (_) { /* ignore */ }
    if (this.state.heals < 3) {
      this.timer = setTimeout(() => {
        if (this.unmounted) return;
        this.setState((s) => ({ crashed: false, heals: s.heals + 1, key: s.key + 1 }));
      }, 1200);
    }
  }

  componentWillUnmount() {
    this.unmounted = true;
    if (this.timer) clearTimeout(this.timer);
  }

  manualHeal = () => {
    if (this.timer) clearTimeout(this.timer);
    this.setState((s) => ({ crashed: false, heals: 0, key: s.key + 1 }));
  };

  render() {
    if (this.state.crashed) {
      return (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#141c26', color: '#f0d69b', zIndex: 20, fontFamily: '"Songti SC", serif' }}>
          <button type="button" onClick={this.manualHeal} style={{ padding: '10px 22px', fontSize: 16, borderRadius: 8, border: '1px solid #d2b37a', background: '#1e2836', color: '#f0d69b', cursor: 'pointer' }}>
            3D 画面正在恢复，若未自动恢复请点击重载画面
          </button>
        </div>
      );
    }
    return <React.Fragment key={this.state.key}>{this.props.children}</React.Fragment>;
  }
}
