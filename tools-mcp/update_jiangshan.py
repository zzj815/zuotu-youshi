#!/usr/bin/env python3
"""
一键增量更新上游「江山时序」(DeanChensj/jiangshan-map) 并自动重新导出：
1. 若本地 jiangshan-map-main/ 尚无 .git（旧版手动解压），自动替换为浅克隆 Git 仓库；
2. 若已是 Git 仓库，执行 `git pull --ff-only` 秒级增量拉取最新勘误与快照；
3. 自动执行：
   - `node jiangshan-map-main/scripts/export_geojson.js --with-prefectures`
   - `node tools-mcp/export_landmarks.js`（自动保留 10 处精校关隘要塞坐标）

用法：
    python tools-mcp/update_jiangshan.py
"""
import os
import pathlib
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
REPO_URL = "https://github.com/DeanChensj/jiangshan-map.git"
TARGET_DIR = ROOT / "jiangshan-map-main"
BACKUP_DIR = ROOT / "jiangshan-map-main.bak"


def run(cmd, cwd=ROOT):
    print(f"[run] {' '.join(cmd)}")
    res = subprocess.run(cmd, cwd=str(cwd))
    if res.returncode != 0:
        raise SystemExit(f"Command failed (exit {res.returncode}): {' '.join(cmd)}")


def sync_repo():
    git_dir = TARGET_DIR / ".git"
    if git_dir.exists():
        print("检测到 jiangshan-map-main 已是 Git 仓库，正在增量拉取上游更新...")
        run(["git", "fetch", "--depth", "1", "origin", "main"], cwd=TARGET_DIR)
        # 检查远程默认分支或直接 fast-forward / reset 到最新只读上游
        res = subprocess.run(["git", "pull", "--ff-only"], cwd=str(TARGET_DIR))
        if res.returncode != 0:
            print("尝试重置至上游 origin/main（保持上游副本纯净）...")
            run(["git", "reset", "--hard", "origin/main"], cwd=TARGET_DIR)
    else:
        print("检测到旧版无 .git 解压目录，正在切换为可一键增量更新的 Git 浅克隆...")
        tmp_dir = ROOT / "jiangshan-map-main.tmp"
        if tmp_dir.exists():
            shutil.rmtree(tmp_dir)
        run(["git", "clone", "--depth", "1", REPO_URL, str(tmp_dir)])
        if BACKUP_DIR.exists():
            shutil.rmtree(BACKUP_DIR)
        if TARGET_DIR.exists():
            TARGET_DIR.rename(BACKUP_DIR)
        try:
            tmp_dir.rename(TARGET_DIR)
        except Exception:
            if BACKUP_DIR.exists() and not TARGET_DIR.exists():
                BACKUP_DIR.rename(TARGET_DIR)
            raise
        if BACKUP_DIR.exists():
            shutil.rmtree(BACKUP_DIR, ignore_errors=True)

    # 输出当前上游最新提交记录
    subprocess.run(["git", "log", "-1", "--oneline"], cwd=str(TARGET_DIR))


def export_all():
    print("\n正在重新导出全部历代疆域与郡县 GeoJSON...")
    run(["node", str(TARGET_DIR / "scripts" / "export_geojson.js"), "--with-prefectures"])
    print("\n正在重新导出雄关与古迹并合并本地精校坐标...")
    run(["node", str(ROOT / "tools-mcp" / "export_landmarks.js")])


def main():
    sync_repo()
    export_all()
    print("\n✅ 江山时序上游已更新至最新版并完成全部 GeoJSON 与地标重导出！")


if __name__ == "__main__":
    main()
