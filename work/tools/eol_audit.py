#!/usr/bin/env python3
"""Bắt lỗi "đổi kiểu xuống dòng cả file" (review T3q89 điểm 1).

Một file đã có trong git (CRLF chẳng hạn) mà công cụ sửa ghi lại bằng LF thì `git diff` biến 1 dòng
sửa thành 1146 dòng: review không đọc được thay đổi thật, và lịch sử mất dấu "chỉ sửa một chỗ".

Cách kiểm: so `git diff --numstat <base>..HEAD` với bản thêm `--ignore-cr-at-eol`. File nào có số
dòng thêm/xoá KHÁC nhau giữa hai cách đếm ⇒ kiểu xuống dòng của file đó đã bị đổi.

    python3 work/tools/eol_audit.py                 # kiểm nhánh hiện tại so với tag deployed-server-* mới nhất
    python3 work/tools/eol_audit.py --base origin/master
    python3 work/tools/eol_audit.py --self-test      # đối chứng âm: tự dựng repo tạm, phải bắt được
"""
import argparse
import os
import shutil
import subprocess
import sys
import tempfile


def git(repo, *args):
    return subprocess.run(["git", "-C", repo] + list(args), capture_output=True, text=True)


def default_base(repo):
    # Ưu tiên mốc PHÁT HÀNH gần nhất: tag `deployed-server-*` đặt tên theo ngày (…20261107, 20261107b,
    # …e) nên sắp xếp từ điển = thứ tự thời gian. Đây là bản người dùng đang chạy và tag có sẵn trong
    # mọi clone; `origin/master` của clone khác có thể CŨ (J119 gặp 7b4ba0cf) ⇒ khoảng cách đó báo oan
    # file chỉ đổi kiểu xuống dòng trong commit của người khác (regress_baseline.json).
    tags = git(repo, "tag", "--list", "deployed-server-*").stdout.split()
    if tags:
        return sorted(tags)[-1]
    for ref in ("main/master", "origin/master", "master", "main"):
        if git(repo, "rev-parse", "--verify", "--quiet", ref).returncode == 0:
            return ref
    return None


def numstat(repo, base, ignore_cr=False):
    args = ["diff", "--numstat"]
    if ignore_cr:
        args.append("--ignore-cr-at-eol")
    args.append(base + "..HEAD")
    out = git(repo, *args).stdout
    rows = {}
    for line in out.splitlines():
        parts = line.split("\t")
        if len(parts) != 3:
            continue
        a, d, path = parts
        rows[path] = (a, d)  # "-" với file nhị phân, giữ nguyên để so
    return rows


def audit(repo, base):
    raw = numstat(repo, base, False)
    ign = numstat(repo, base, True)
    bad = []
    for path, cnt in raw.items():
        if ign.get(path) != cnt:
            bad.append((path, cnt, ign.get(path)))
    return bad


def self_test():
    """Đối chứng âm: repo tạm, 1 file CRLF, đổi 1 dòng nhưng ghi lại bằng LF -> phải bị bắt."""
    d = tempfile.mkdtemp(prefix="eol-audit-")
    try:
        git(d, "init", "-q")
        git(d, "config", "user.email", "t@t")
        git(d, "config", "user.name", "t")
        body = "".join("var x%d = %d;\r\n" % (i, i) for i in range(50))
        open(os.path.join(d, "crlf.js"), "wb").write(body.encode())
        open(os.path.join(d, "lf.js"), "wb").write(body.replace("\r\n", "\n").encode())
        git(d, "add", ".")
        git(d, "commit", "-qm", "base")
        git(d, "checkout", "-q", "-b", "feat")
        # ca SAI: đổi 1 dòng nhưng ghi cả file bằng LF
        open(os.path.join(d, "crlf.js"), "wb").write(body.replace("var x3 = 3;", "var x3 = 99;").replace("\r\n", "\n").encode())
        # ca ĐÚNG: file LF sửa 1 dòng, giữ LF
        open(os.path.join(d, "lf.js"), "wb").write(body.replace("var x5 = 5;", "var x5 = 55;").replace("\r\n", "\n").encode())
        git(d, "commit", "-qam", "sửa")
        bad = audit(d, "master")
        paths = [b[0] for b in bad]
        print("đối chứng âm: bắt %d file, %s" % (len(bad), paths))
        ok = paths == ["crlf.js"]
        print("  crlf.js (đổi EOL) -> %s" % ("BẮT" if "crlf.js" in paths else "BỎ SÓT"))
        print("  lf.js (giữ EOL)  -> %s" % ("bỏ qua (đúng)" if "lf.js" not in paths else "BÁO OAN"))
        return 0 if ok else 1
    finally:
        shutil.rmtree(d, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    ap.add_argument("--base", default="")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        sys.exit(self_test())
    repo = os.path.abspath(a.repo)
    base = a.base or default_base(repo)
    if not base:
        print("eol_audit: SKIP (không tìm thấy nhánh gốc main/master để so)")
        sys.exit(0)
    bad = audit(repo, base)
    for path, cnt, icnt in bad:
        print("FAIL %s: %s+%s dòng theo kiểu thật, %s+%s dòng khi bỏ qua CR — kiểu xuống dòng đã bị đổi"
              % (path, cnt[0], cnt[1], icnt[0] if icnt else "?", icnt[1] if icnt else "?"))
    print("eol_audit: %d file đổi kiểu xuống dòng (so với %s)" % (len(bad), base))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
