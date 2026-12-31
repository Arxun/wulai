package com.arxun.wulai;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

/**
 * 武来原生离线壳主 Activity：
 * - 开启边到边全屏 + 挖孔摄像头区域铺满，消除横屏顶部状态栏灰条、右侧/底部导航栏白条与左侧挖孔 letterbox 白竖条；
 * - 状态栏与手势导航栏透明并沉浸隐藏（用户从屏幕边缘轻扫可临时呼出，数秒自动收回）；
 * - 窗口与 WebView 背景设为墨蓝深色，冷启动与切页间隙绝不露白底。
 */
public class MainActivity extends BridgeActivity {
    private static final int BG_COLOR = Color.parseColor("#141c26");

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applyImmersiveFullscreen();
    }

    @Override
    public void onResume() {
        super.onResume();
        applyImmersiveFullscreen();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersiveFullscreen();
    }

    private void applyImmersiveFullscreen() {
        try {
            Window w = getWindow();
            WindowCompat.setDecorFitsSystemWindows(w, false);
            w.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS | WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
            w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            w.setStatusBarColor(Color.TRANSPARENT);
            w.setNavigationBarColor(Color.TRANSPARENT);
            w.getDecorView().setBackgroundColor(BG_COLOR);

            // 挖孔摄像头区域铺满（Android 9+ shortEdges，Android 11+ always），横屏左侧不再留 letterbox 白竖条
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                WindowManager.LayoutParams lp = w.getAttributes();
                lp.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                        ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                        : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                w.setAttributes(lp);
            }

            WindowInsetsControllerCompat controller = new WindowInsetsControllerCompat(w, w.getDecorView());
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
            controller.hide(WindowInsetsCompat.Type.systemBars());
            controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);

            // WebView 自身底色设深，防 DOM 尚未铺满或页面切换瞬间露白
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().setBackgroundColor(BG_COLOR);
            }
        } catch (Throwable ignored) {
            // 个别 ROM 窗口 API 差异兜底：绝不因沉浸设置抛错影响游戏启动
        }
    }
}
