"""图像相关的通用工具：读图、清理遮罩。"""
from __future__ import annotations

import numpy as np
from PIL import Image
from scipy import ndimage as ndi


def load_rgb(path: str) -> np.ndarray:
    """读 RGB 图，返回 float32 [H, W, 3]，范围 0~1。"""
    return np.asarray(Image.open(path).convert("RGB"), dtype=np.float32) / 255.0


def load_gray(path: str) -> np.ndarray:
    """读灰度图，返回 float32 [H, W]，范围 0~1。"""
    return np.asarray(Image.open(path).convert("L"), dtype=np.float32) / 255.0


def clean_mask(mask: np.ndarray, threshold: float = 0.5, open_radius: int = 2) -> np.ndarray:
    """
    清理二值遮罩：阈值化 → 开运算去毛刺 → 只保留最大连通域 → 填洞。
    返回 bool [H, W]。
    """
    m = mask > threshold
    if open_radius > 0:
        st = ndi.generate_binary_structure(2, 1)
        m = ndi.binary_opening(m, structure=st, iterations=open_radius)
    labels, n = ndi.label(m)
    if n > 1:
        sizes = ndi.sum(m, labels, index=range(1, n + 1))
        m = labels == (int(np.argmax(sizes)) + 1)
    return ndi.binary_fill_holes(m)
