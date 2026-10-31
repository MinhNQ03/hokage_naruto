#!/usr/bin/env python3
"""Quét TĨNH các mẫu code đã gây ra lỗi T3q8/T3q9 (nút bấm không phản ứng, chữ sai/đè nhãn).

Vì sao quét tĩnh: bộ quét động (work/tools/t3q8_button_sweep.js, t3q9_text_scan.js) cần Chrome +
tài khoản đã qua tutorial nên không hợp làm bước regress tự động. Bốn mẫu dưới đây là ĐÚNG các
tầng đã sinh ra lỗi thật trong task này, nên chặn được loại lỗi quay lại ở file mới.

  1. getChildByTag(...) rồi dùng ngay (không kiểm null) -> listener ném lỗi, nút bấm "không phản ứng".
  2. Config.level[...] đọc thẳng .init_sp/.upg_exp -> ném lỗi khi cấp chưa có (popup lên cấp).
  3. initImage(-10, ..., resPlist.lock, <khung tên>) -> huy hiệu khoá đè lên tên toà nhà.
  4. _lanternSys.push(...) -> khoá mảng lệch tag node, LanternInfo xoá node null -> ném lỗi.

ĐỐI CHỨNG ÂM: --self-test sinh một file chứa đủ 4 mẫu sai trong thư mục tạm và bắt buộc công cụ
phải báo >=4 vi phạm; nếu không, công cụ hỏng (PASS giả).
"""
import argparse
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # work/
SRC = os.path.join(ROOT, "client", "src")

RULES = [
    ("getChildByTag-khong-kiem-null",
     re.compile(r"=\s*[\w\.]+\.getChildByTag\("),
     "gán kết quả getChildByTag() mà không kiểm null/không có 'if' ở dòng sau"),
    ("Config-level-truc-tiep",
     re.compile(r"Config\.level\[[^\]]+\]\.(init_sp|upg_exp)"),
     "đọc Config.level[x].init_sp/.upg_exp trực tiếp — dùng gamePlayer.levelCfg(x)"),
    ("huy-hieu-lock-trong-khung-ten",
     re.compile(r"initImage\(\s*-\s*10\s*,\s*\w+\.height\s*/\s*2[^,]*,\s*resPlist\.lock"),
     "huy hiệu khoá đặt trong khung tên (initNameLock để ra ngoài khung)"),
    ("lanternSys-push",
     re.compile(r"_lanternSys\.push\("),
     "_lanternSys phải khoá theo id (LanternInfo xoá node theo getChildByTag(id))"),
]

ALLOW = [
    # Nơi ĐỊNH NGHĨA hàm cấp đội dự phòng: chính là chỗ được phép đọc Config.level.
    (r"baseModel/Player\.js", "levelCfg"),
    # Nạp bảng cấu hình cấp.
    (r"mainCtrl/Config\.js", ""),
]


def scan_file(path):
    out = []
    try:
        lines = open(path, encoding="utf-8", errors="replace").read().split("\n")
    except OSError:
        return out
    rel = os.path.relpath(path, ROOT)
    for i, line in enumerate(lines):
        stripped = line.strip()
        if stripped.startswith("//") or stripped.startswith("*") or stripped.startswith("/*"):
            continue  # dòng chú thích: chính là chỗ ghi lại lỗi cũ, không phải code
        for name, rx, why in RULES:
            if not rx.search(line):
                continue
            ctx = line.strip()
            nxt = lines[i + 1].strip() if i + 1 < len(lines) else ""
            if name == "getChildByTag-khong-kiem-null":
                # chỉ báo khi biến ĐƯỢC DÙNG ngay sau đó mà không kiểm null (gán rồi bỏ thì vô hại)
                var = ctx.split("=")[0].replace("var", "").strip()
                if not var:
                    continue
                window = lines[i + 1:i + 4]
                guarded = re.search(r"if\s*\(\s*" + re.escape(var) + r"\b", "\n".join(window)) or \
                    re.search(r"\b" + re.escape(var) + r"\s*&&", "\n".join(window))
                used = re.search(r"\b" + re.escape(var) + r"\s*[.\[]", "\n".join(window))
                if guarded or not used:
                    continue
            if name == "Config-level-truc-tiep" and any(re.search(a, rel) and (not b or b in ctx) for a, b in ALLOW):
                continue
            if name == "lanternSys-push" and re.search(r"_lanternSys\[[^\]]+\]\s*=", line):
                continue
            out.append({"file": rel, "line": i + 1, "rule": name, "why": why, "code": ctx[:110]})
    return out


def scan_dir(root):
    hits = []
    for base, _dirs, files in os.walk(root):
        for f in files:
            if f.endswith(".js"):
                hits.extend(scan_file(os.path.join(base, f)))
    return hits


def self_test():
    """Đối chứng âm: 4 mẫu sai trong thư mục tạm PHẢI bị bắt."""
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        os.makedirs(os.path.join(d, "src"), exist_ok=True)
        bad = "\n".join([
            "var item = this.getChildByTag(j);",
            "item.removeFromParent(true);",
            "var sp = Config.level[gamePlayer.team_lv].init_sp;",
            "this.lock = NumUnit.initImage(-10, name_floor.height / 2, resPlist.lock, name_floor);",
            "this._lanternSys.push(lantern);",
        ])
        open(os.path.join(d, "src", "bad_sample.js"), "w").write(bad)
        hits = scan_dir(d)
        rules = {h["rule"] for h in hits}
        print("đối chứng âm: %d vi phạm, %d/%d luật bắt được" % (len(hits), len(rules), len(RULES)))
        for h in hits:
            print("  %s:%d %s" % (h["file"], h["line"], h["rule"]))
        return 0 if len(rules) >= len(RULES) else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--dir", default=SRC)
    a = ap.parse_args()
    if a.self_test:
        sys.exit(self_test())
    hits = scan_dir(a.dir)
    for h in hits:
        print("VI PHẠM %s:%d [%s] %s\n  %s" % (h["file"], h["line"], h["rule"], h["why"], h["code"]))
    print("%d vi phạm trên %d luật (%s)" % (len(hits), len(RULES), os.path.relpath(a.dir, ROOT)))
    sys.exit(1 if hits else 0)


if __name__ == "__main__":
    main()
