"""Generate the Aike brand asset family from the supplied source artwork.

Sources (brand-source/):
  - aike-wordmark-source.jpg : italic serif "Aike" wordmark on white
  - aike-icon-source.jpg     : reference for the white special-A-on-black app icon
  - aike-a-source.jpg        : the standalone special geometric A on white

All exported web assets have transparent backgrounds; the white JPEG canvas is
never carried into the website. Run:  python scripts/generate_brand_assets.py
"""
from __future__ import annotations

import base64
import io
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "brand-source"
PUB = ROOT / "public"
BRAND = PUB / "brand"
ICONS = PUB / "icons"
BRAND.mkdir(parents=True, exist_ok=True)
ICONS.mkdir(parents=True, exist_ok=True)

INK = (23, 24, 21)
PAPER = (246, 245, 241)
LIME = (214, 243, 106)
WHITE = (251, 250, 246)


def ink_alpha(image: Image.Image, white_point: float = 247.0, black_point: float = 18.0) -> np.ndarray:
    """Convert dark-ink-on-white artwork into a clean anti-aliased alpha mask."""
    gray = np.asarray(image.convert("RGB"), dtype=np.float32).mean(axis=2)
    alpha = np.clip((white_point - gray) / (white_point - black_point), 0.0, 1.0)
    alpha[alpha < 0.035] = 0.0
    alpha[alpha > 0.965] = 1.0
    return alpha


def crop_alpha(alpha: np.ndarray, threshold: float = 0.06, pad: int = 3) -> np.ndarray:
    ys, xs = np.where(alpha > threshold)
    y0, y1 = max(0, int(ys.min()) - pad), min(alpha.shape[0], int(ys.max()) + 1 + pad)
    x0, x1 = max(0, int(xs.min()) - pad), min(alpha.shape[1], int(xs.max()) + 1 + pad)
    return alpha[y0:y1, x0:x1]


def alpha_image(alpha: np.ndarray, target_height: int | None = None, target_width: int | None = None) -> Image.Image:
    mask = Image.fromarray((np.clip(alpha, 0, 1) * 255).round().astype(np.uint8), mode="L")
    if target_height is not None:
        w = max(1, round(mask.width * target_height / mask.height))
        mask = mask.resize((w, target_height), Image.Resampling.LANCZOS)
    elif target_width is not None:
        h = max(1, round(mask.height * target_width / mask.width))
        mask = mask.resize((target_width, h), Image.Resampling.LANCZOS)
    return mask


def tinted(mask: Image.Image, color: tuple[int, int, int], pad: int = 0) -> Image.Image:
    if pad:
        canvas = Image.new("L", (mask.width + pad * 2, mask.height + pad * 2), 0)
        canvas.paste(mask, (pad, pad))
        mask = canvas
    out = Image.new("RGBA", mask.size, color + (0,))
    out.putalpha(mask)
    return out


def rounded_mask(size: int, radius_ratio: float = 0.224) -> Image.Image:
    """Anti-aliased rounded-square mask rendered at 2x then downsampled."""
    ss = 2
    big = Image.new("L", (size * ss, size * ss), 0)
    d = ImageDraw.Draw(big)
    r = int(round(size * ss * radius_ratio))
    d.rounded_rectangle((0, 0, size * ss - 1, size * ss - 1), radius=r, fill=255)
    return big.resize((size, size), Image.Resampling.LANCZOS)


def make_mark(a_alpha: np.ndarray, bg: tuple[int, int, int], fg: tuple[int, int, int], *,
              size: int = 2048, rounded: bool = True, a_width_ratio: float = 0.68,
              radius_ratio: float = 0.224) -> Image.Image:
    """Compose the special A on a square; returns a transparent-cornered RGBA image."""
    canvas = Image.new("RGBA", (size, size), bg + (0,))
    if rounded:
        bg_mask = rounded_mask(size, radius_ratio)
        base = Image.new("RGBA", (size, size), bg + (255,))
        canvas = Image.composite(base, canvas, bg_mask)
    else:
        canvas = Image.new("RGBA", (size, size), bg + (255,))
    a_mask = alpha_image(a_alpha, target_width=int(round(size * a_width_ratio)))
    x = (size - a_mask.width) // 2
    # The optical centre of the supplied icon sits a touch below the geometric centre.
    y = (size - a_mask.height) // 2 + int(round(size * 0.006))
    layer = Image.new("RGBA", (size, size), fg + (0,))
    alpha_layer = Image.new("L", (size, size), 0)
    alpha_layer.paste(a_mask, (x, y))
    layer.putalpha(alpha_layer)
    return Image.alpha_composite(canvas, layer)


def save_resized(image: Image.Image, path: Path, size: int) -> None:
    out = image.resize((size, size), Image.Resampling.LANCZOS)
    out.save(path, optimize=True)
    print(f"wrote {path.relative_to(ROOT)}  {size}x{size}")


def compose_lockup(mark: Image.Image, wordmark_mask: Image.Image, word_color: tuple[int, int, int], *,
                   mark_size: int = 360, gap: int = 44, pad: int = 8) -> Image.Image:
    wm = tinted(alpha_image(np.asarray(wordmark_mask, dtype=np.float32) / 255.0, target_height=int(round(mark_size * 0.43))), word_color)
    mark_img = mark.resize((mark_size, mark_size), Image.Resampling.LANCZOS)
    width = pad * 2 + mark_size + gap + wm.width
    height = pad * 2 + mark_size
    out = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    out.alpha_composite(mark_img, (pad, pad))
    out.alpha_composite(wm, (pad + mark_size + gap, (height - wm.height) // 2))
    return out


def main() -> None:
    word_img = Image.open(SRC / "aike-wordmark-source.jpg")
    a_img = Image.open(SRC / "aike-a-source.jpg")
    word_alpha = crop_alpha(ink_alpha(word_img), pad=2)
    a_alpha = crop_alpha(ink_alpha(a_img), pad=2)

    # 1. Transparent wordmarks (font shapes only, no white canvas).
    word_mask = alpha_image(word_alpha, target_height=256)
    tinted(word_mask, INK).save(BRAND / "aike-wordmark.png", optimize=True)
    tinted(word_mask, PAPER).save(BRAND / "aike-wordmark-light.png", optimize=True)
    print("wrote aike-wordmark.png / aike-wordmark-light.png", word_mask.size)
    # Larger master version for print / brand board use.
    word_large = alpha_image(word_alpha, target_height=640)
    tinted(word_large, INK).save(BRAND / "aike-wordmark-print.png", optimize=True)

    # 2. Standalone special A (transparent), ink + light versions.
    a_mask = alpha_image(a_alpha, target_height=256)
    tinted(a_mask, INK).save(BRAND / "aike-symbol.png", optimize=True)
    tinted(a_mask, PAPER).save(BRAND / "aike-symbol-light.png", optimize=True)
    print("wrote aike-symbol.png / aike-symbol-light.png", a_mask.size)

    # 3. Icon masters, composed from the supplied special A.
    mark_dark = make_mark(a_alpha, INK, WHITE)       # ink tile + ivory A (matches supplied icon)
    mark_light = make_mark(a_alpha, LIME, INK)       # lime tile + ink A for dark surfaces
    save_resized(mark_dark, BRAND / "aike-mark.png", 512)
    save_resized(mark_light, BRAND / "aike-mark-light.png", 512)
    # Apple touch: opaque full-bleed square; iOS applies its own mask.
    apple = make_mark(a_alpha, INK, WHITE, size=1024, rounded=False, a_width_ratio=0.60)
    save_resized(apple, ICONS / "apple-touch-icon.png", 180)
    # PWA "any": rounded tile with transparency; "maskable": full-bleed ink square, A inside safe zone.
    save_resized(mark_dark, ICONS / "icon-192.png", 192)
    save_resized(mark_dark, ICONS / "icon-512.png", 512)
    maskable = make_mark(a_alpha, INK, WHITE, size=1024, rounded=False, a_width_ratio=0.46)
    save_resized(maskable, ICONS / "icon-maskable-512.png", 512)
    save_resized(mark_dark, ICONS / "favicon-32.png", 32)
    # 4. A high-res brand lockup for docs / open graph / brand usage (transparent).
    dm = make_mark(a_alpha, INK, WHITE, size=1024, rounded=True, a_width_ratio=0.68)
    lm = make_mark(a_alpha, LIME, INK, size=1024, rounded=True, a_width_ratio=0.68)
    compose_lockup(dm, word_mask, INK).save(BRAND / "aike-lockup.png", optimize=True)
    compose_lockup(lm, word_mask, PAPER).save(BRAND / "aike-lockup-light.png", optimize=True)
    print("wrote aike-lockup.png / aike-lockup-light.png")

    # 5. SVG favicon that embeds the exact high-res A tile (transparent outside the tile).
    fav64 = mark_dark.resize((64, 64), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    fav64.save(buf, format="PNG", optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    favicon_svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
        f'<image width="64" height="64" href="data:image/png;base64,{b64}"/>'
        "</svg>\n"
    )
    (PUB / "favicon.svg").write_text(favicon_svg, encoding="utf-8")
    print("wrote public/favicon.svg")

    # 6. Brand board (also documents the transparent wordmark on light + dark surfaces).
    make_brand_board(word_alpha, a_alpha, dm, lm)


def make_brand_board(word_alpha: np.ndarray, a_alpha: np.ndarray, mark_dark: Image.Image, mark_light: Image.Image) -> None:
    from PIL import ImageFont

    W, H = 1800, 1180
    board = Image.new("RGBA", (W, H), PAPER + (255,))
    d = ImageDraw.Draw(board)
    font_dir = Path("C:/Windows/Fonts")
    def font(name: str, size: int) -> ImageFont.FreeTypeFont:
        for cand in ([font_dir / name, font_dir / "msyh.ttc", font_dir / "segoeui.ttf"]):
            try:
                return ImageFont.truetype(str(cand), size=size)
            except Exception:
                continue
        return ImageFont.load_default()
    sans = "msyh.ttc"
    bold = "msyhbd.ttc"
    f_eyebrow = font(sans, 19)
    f_meta = font(sans, 18)
    f_tag = font(sans, 36)
    f_section = font(bold, 22)
    f_small = font(sans, 17)
    space = lambda s: s
    # Header
    d.text((88, 62), "A I K E   /   B R A N D   I D E N T I T Y", font=f_eyebrow, fill=(108, 112, 102))
    d.text((1712, 62), "01 — 2026", font=f_eyebrow, fill=(145, 148, 138), anchor="ra")
    d.line((88, 108, 1712, 108), fill=(222, 218, 208), width=2)
    # Dark panel on right
    px, py, pw, ph = 1060, 150, 652, 768
    panel = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    pd = ImageDraw.Draw(panel)
    pd.rounded_rectangle((0, 0, pw - 1, ph - 1), radius=46, fill=(19, 21, 17, 255))
    # subtle grid / arc
    for cx, cy, r in [(pw - 70, 40, 330), (pw - 70, 40, 250), (pw - 70, 40, 170)]:
        pd.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(255, 255, 255, 16), width=2)
    board.alpha_composite(panel, (px, py))
    # dark panel lockup
    m = mark_light.resize((238, 238), Image.Resampling.LANCZOS)
    board.alpha_composite(m, (px + (pw - 238) // 2, py + 154))
    wmask = alpha_image(word_alpha, target_height=106)
    wlight = tinted(wmask, PAPER)
    board.alpha_composite(wlight, (px + (pw - wlight.width) // 2, py + 428))
    d.text((px + pw // 2, py + 594), "把想成为的自己，过成日常。", font=f_tag, fill=(247, 246, 241), anchor="ma")
    d.text((px + pw // 2, py + 668), "DARK SURFACE  ·  LIME MARK  +  IVORY WORDMARK", font=f_meta, fill=(150, 155, 141), anchor="ma")
    # Light hero lockup
    md = mark_dark.resize((206, 206), Image.Resampling.LANCZOS)
    board.alpha_composite(md, (88, 180))
    wdark = tinted(alpha_image(word_alpha, target_height=104), INK)
    board.alpha_composite(wdark, (88 + 206 + 34, 180 + (206 - 104) // 2 - 2))
    d.text((88, 446), "把想成为的自己，过成日常。", font=f_tag, fill=INK)
    d.text((88, 512), "Aike 是一套属于你的角色养成系统。", font=f_small, fill=(108, 112, 102))
    d.line((88, 586, 980, 586), fill=(222, 218, 208), width=2)
    # Logo anatomy
    d.text((88, 624), "01   特殊 A · 图形标识", font=f_section, fill=INK)
    d.text((88, 666), "几何切面的 A，向上收拢的斜边与弧形横画。", font=f_small, fill=(108, 112, 102))
    a_small = tinted(alpha_image(a_alpha, target_height=96), INK)
    board.alpha_composite(a_small, (106, 722))
    d.text((252, 742), "结构 / 向上 / 辨识度", font=f_small, fill=INK)
    d.text((252, 776), "作为 App 图标、头像与空间印记，", font=f_small, fill=(108, 112, 102))
    d.text((252, 804), "小至 16px 仍保有清晰的 A 轮廓。", font=f_small, fill=(108, 112, 102))
    # Wordmark anatomy
    d.text((88, 892), "02   Aike 字标 · 透明字体", font=f_section, fill=INK)
    d.text((88, 934), "斜体衬线字标，为理性的几何 A 添上人的温度。", font=f_small, fill=(108, 112, 102))
    # Palette swatches on bottom left
    swatches = [(INK, "INK  #171815"), (PAPER, "PAPER  #F6F5F1"), (LIME, "LIME  #D6F36A"), ((217, 87, 48), "CORAL"), ((63, 99, 224), "COBALT"), ((34, 122, 91), "MOSS")]
    sx = 88
    for i, (col, label) in enumerate(swatches):
        d.rounded_rectangle((sx, 1018, sx + 92, 1078), radius=22, fill=col + (255,), outline=(214, 210, 200), width=2 if col == PAPER else 0)
        d.text((sx, 1092), label, font=font(sans, 14), fill=(108, 112, 102))
        sx += 132 if i < 3 else 122
    # Footer note
    d.text((1712, 1088), "AIKE  ·  GROW INTO YOURSELF", font=f_eyebrow, fill=(145, 148, 138), anchor="ra")
    (ROOT / "docs" / "brand").mkdir(parents=True, exist_ok=True)
    board.convert("RGB").save(ROOT / "docs" / "brand" / "aike-brand-board.png", optimize=True)
    print("wrote docs/brand/aike-brand-board.png")


if __name__ == "__main__":
    main()
