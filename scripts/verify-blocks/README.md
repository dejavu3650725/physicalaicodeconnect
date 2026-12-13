# 블록 목록 대조

`src/blocks/` 의 블록 목록(문구 · 고르는 칸의 보기)을 엔트리 공개 소스와 기계로 견준다.
엔트리가 업데이트되어 블록 문구가 바뀌면 다시 돌려서 다른 곳을 찾는다.

```bash
cd scripts/verify-blocks
git clone --depth 1 --filter=blob:none --sparse https://github.com/entrylabs/entryjs.git
(cd entryjs && git sparse-checkout set extern/lang src/playground/blocks)
node dump.mjs          # 우리 목록 → out/mine.json
node real.cjs          # 엔트리 소스 → out/real.json
python3 cmp.py         # 견주기 (엔트리 공통 · 햄스터 · 햄스터 S · 토리 드론)
```

읽는 법
- `문구 다름` 가운데 `변수 ▽`, `□ 키`, `▽ 신호`는 표시 방식의 차이일 뿐 오류가 아니다
  (엔트리는 목록에서 고르고, 우리는 이름을 그대로 적는다).
- `ai_recognition_*`, `ai_is_recognized`, `ai_recognized_count` 는 엔트리에서 손·사람·얼굴·사물이 따로따로인 블록 네 개를
  우리 목록에서는 하나로 묶은 것이라 견주기에서 늘 `다름`으로 나온다. 화면에 보이는 글은 같다.
- 토리 드론은 엔트리 공식 소스의 '바이로봇 드론' 블록과 견준다. 잇플 설치판(Entry_Alux)에만 있는 블록은 견줄 수 없다.

메이크코드(마이크로비트)와 스파이크는 한국어 문구의 공개 원본이 없어 이 방법으로 견줄 수 없다 — `확인_필요.md` 참고.
