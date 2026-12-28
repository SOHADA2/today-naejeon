# 큐매치(옛 이름 투데이 매치·투데이 내전) — 이 공개 리포는 배포 전용입니다

2026-12-08부터 프로그램 원본은 비공개 리포 **`SOHADA2/today-naejeon-src`**에 있습니다. 이 리포에는 설치 파일(Releases)·홈페이지(docs)·빌드 작업만 남아 있습니다.

예전처럼 이 리포를 받아 개발하던 PC라면(코드 파일이 사라졌다면 이 리포를 pull한 것):
```
git remote set-url origin https://github.com/SOHADA2/today-naejeon-src.git
git fetch origin
git reset --hard origin/main      # 이 PC에 커밋 안 한 작업이 있으면 먼저 따로 보관
git -C notes pull
```
그 뒤로는 `notes/CLAUDE.md`가 기준입니다. 이 리포에 직접 커밋하지 마세요(원본 리포의 publish 작업이 덮어씀).
