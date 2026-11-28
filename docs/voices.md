# 선생님 인사 음성 기록 (2026-11-28)

## 한눈에 보기
- 8명 전원 hello 1종. 사이트 파일: `public/audio/teachers/<id>-hello.mp3` (모노 44.1kHz 72kbps, 앞뒤 무음 제거, 5.7~8.3초).
- 원본 후보: `assets-src/audio/teachers/<id>-hello-1.mp3`, `-2.mp3` (ElevenLabs가 한 번에 주는 후보 2개, 128kbps). 사이트에는 1번을 넣었다. 2026-11-28 사용자가 비교 페이지에서 들어 보고 8명 모두 1번으로 확정했다.
- 후보 비교 페이지: `assets-src/audio/teachers/index.html` (그 폴더를 정적 서버로 열어 들어 본다).
- 대사는 `public/js/taro/teachers.js` 의 `voice.samples[0]` 그대로.
- 책 화면 듣기(서버 낭독)는 별개: MonoGPT `gpt-4o-mini-tts` + `MONOROUTER_KEY` (`src/tts.js`). 목소리가 인사 음성과 같지는 않다.

## 상업 이용 (배포 전에 사람이 확인)
- ElevenLabs 무료 플랜 결과물은 상업 이용 불가. 유료 구독 기간에 만든 결과물만 상업 이용 가능(무료 기간에 만든 것은 나중에 유료로 바꿔도 안 됨). 자세한 근거는 사주핀다 `PindaAI/docs/revamp/VOICES.md`.
- 이번 파일은 무료 플랜(크레딧 3,339 → 2,938, 401 사용)으로 만들었다. 결제가 있는 사이트에 쓰려면 Starter 이상 구독 중에 같은 목소리·대사로 다시 만들어 덮어써야 한다.

## 설정
- ElevenLabs 웹(Text to Speech), Google 로그인 계정, 모델 Eleven v4, Stability 50 / Similarity 75 (기본값), Language Auto, MP3 128kbps.
- 목소리는 Voice Library 한국어 무료 사용 가능 목소리 중에서, 사주핀다 선생님과 겹치지 않게 골랐다.

| id | 이름 | 목소리 (Voice Library) | voice_id |
|---|---|---|---|
| byeori | 별이 | Hana Lee - Natural and Cheerful | QPFsEL6IBxlT15xfiD6C |
| luna | 루나 | Jiyoung - Warm and Clear | AW5wrnG1jVizOYY7R1Oo |
| harin | 하린 | Rosa Oh - Calm, Polished and Measured | sf8Bpb1IU97NI9BHSMRf |
| soul | 소울 | David - Warm, Measured and Clear | v1jVu1Ky28piIPEJqRrm |
| doyun | 도윤 | Bin - Measured and Serious | jB1Cifc2UQbq1gR3wnb0 |
| seojin | 서진 | Min-joon - Neutral, Measured and Clear | nbrxrAz3eYm9NgojrmFK |
| jia | 지아 | Mina - Clear, Calm & Warm | aiUUgjHa4mpHf6UenZuf |
| seonwol | 선월 | Chungman - Meditative, Clear and Soft | 8MwPLtBplylvbrksiBOC |

## 확인
- 발음 받아쓰기(STT) 확인은 크레딧 절약으로 하지 않았다. 사람이 귀로 들어 확인한다.
- 후보를 2번으로 바꾸려면: `ffmpeg -i assets-src/audio/teachers/<id>-hello-2.mp3 -af "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse" -ac 1 -ar 44100 -b:a 72k -y public/audio/teachers/<id>-hello.mp3`
