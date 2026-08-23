# DESK DOWN

업무 중 60초 동안 즐기는 Canvas 기반 미니 쿼터백 게임입니다. 리시버를 움직여 수비를 피하고 패스를 완성하면 연속 캐치에 따라 점수 배수가 올라갑니다.

## 실행

```bash
npm start
```

브라우저에서 <http://localhost:4173>을 엽니다.

## 조작

- `↑` / `↓` 또는 `W` / `S`: 리시버 이동
- `Space`: 패스, 게임 시작 또는 재개
- `Esc`: 일시정지 / 재개
- `M`: 사운드 켜기 / 끄기

## 검증

```bash
npm test
npm run check
```

공이 한 프레임 사이에 선수를 통과하더라도 충돌을 놓치지 않도록 swept-circle 판정을 사용합니다. Canvas backing store는 화면 배율과 실제 표시 크기에 맞춰 조정됩니다.
