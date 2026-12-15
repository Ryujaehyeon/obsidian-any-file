# Any File (Obsidian plugin)

옵시디언에서 **확장자가 없는 파일**(`LICENSE`, `Makefile`)과 **옵시디언이 모르는 텍스트 파일**(`README.rst`, `.sty`, `.log`, `.sh` …)을 외부 앱으로 넘기지 않고 **옵시디언 안의 일반 텍스트 편집기**로 엽니다.

[Custom File Extensions and Types](https://github.com/MeepTech/obsidian-custom-file-extensions-plugin)(MIT, 마지막 커밋 2023-12)를 참고해 구조를 처음부터 새로 짠 플러그인입니다. 원본 코드는 가져오지 않았습니다.

## 원본과 달라진 점

| 원본                                                                                              | 이 플러그인                                                                                                                       |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 텍스트 파일을 `markdown` 뷰로 엶 → `#` 줄이 제목이 되는 등 코드가 마크다운으로 해석됨             | 전용 **코드 편집기**(CodeMirror 6, 확장자별 문법 강조, 줄 번호, 탭 문자 유지, Ctrl+F 찾기)                                        |
| 목록에 없는 확장자(예: `.rst`)는 묻지 않고 운영체제 기본 앱으로 열림                              | 처음 보는 확장자는 **물어봄**: "추가하고 여기서 열기" 또는 "기본 앱으로 열기" (zip, docx, 글꼴 같은 바이너리는 묻지 않고 외부 앱) |
| 설정이 JSON 문자열 한 칸 → 입력 도중 오류 팝업                                                    | 확장자마다 한 줄씩 **표 형태 설정**, 줄마다 상태(적용됨 / 다른 뷰가 이미 사용 중 / 뷰 없음) 표시                                  |
| `.md` 덮어쓰기 옵션을 켰다 끄면 `.md`가 뷰를 잃을 수 있음(언로드 시 `".md"`로 다시 등록하는 버그) | `.md`는 절대 건드리지 않음                                                                                                        |
| 다른 플러그인이 등록한 확장자도 언로드 때 해제할 수 있음                                          | 이 플러그인이 등록한 것만 기록해 두고 그것만 해제                                                                                 |
| 오류를 OS 알림(Notification)으로 띄우고 설정 파일에 저장                                          | 오류는 설정 화면에 상태로만 표시                                                                                                  |

## 기능

- **확장자 표**: 확장자 → 뷰 종류. 기본값은 확장자 없음, txt, log, rst, csv, ini, yaml, json, sh, py, js, c, tex, sty 등 40개를 일반 텍스트 편집기로 연결. 드롭다운으로 `markdown` 등 다른 뷰도 고를 수 있습니다.
- **처음 보는 확장자**(설정에서 선택): _Ask each time_(기본, 창을 띄워 물어봄) / _Open as text_(묻지 않고 안에서 열기) / _Open in default app_(옵시디언 기본 동작). "추가하고 여기서 열기"를 고르면 표에 추가되어 다음부터는 바로 열립니다. 파일 메뉴의 "기본 앱으로 열기"는 항상 그대로 동작합니다.
- **문법 강조**: Python, JS/TS, JSON, Shell, PowerShell, Batch, YAML, TOML, INI, XML/HTML, CSS, C/C++/C#/Java, Go, Rust, SQL, LaTeX(.tex/.sty/.cls), CMake, Dockerfile, Diff, Lua, Ruby, Perl, reStructuredText, Makefile, gettext(.po/.pot) 등 32개. 확장자나 파일 이름(Makefile, Dockerfile)으로 자동 선택하고, 파일 위쪽 `</>` 버튼으로 다른 언어를 고를 수 있습니다. 색은 옵시디언 코드 블록 색(`--code-*` 변수)을 따라서 테마가 그대로 적용됩니다.
- **읽기 화면(rst, html)**: md 노트처럼 위쪽 책/연필 버튼이나 _Toggle reading view_ 명령으로 편집 화면과 읽기 화면을 오갑니다. 읽기 화면은 옵시디언 노트 스타일로 보여 줍니다. rst는 Markdown으로 바꿔서 보여 주는데 제목, 강조, 링크, 목록, 코드 블록, `note::`/`warning::` 같은 지시문(콜아웃으로), 이미지, `|치환|`, 각주를 지원하고 모르는 지시문은 내용이 보이는 상자로 남깁니다. html은 본문을 노트처럼 보여 주며 스크립트는 실행하지 않습니다. 처음 열 때의 화면은 옵시디언 설정 "새 탭 기본 보기"를 따릅니다.
- **rst 실시간 미리보기(편집 화면)**: md의 Live Preview처럼 제목은 제목 크기로, `**굵게**`·`*기울임*`·` ``코드`` `·링크는 기호를 숨기고 꾸며서, `note::` 같은 지시문은 콜아웃처럼, 코드 블록은 코드 상자로 보여 줍니다. 커서가 있는 줄(제목은 밑줄까지)만 원문이 드러납니다. 링크는 클릭하면 열립니다. _Toggle live preview and source mode_ 명령, 파일 위쪽 `</>` 메뉴, 설정으로 원문+문법 강조 화면으로 바꿀 수 있습니다. html은 원문+문법 강조로 편집합니다.
- **파일 메뉴**: _Open as text_(아무 파일이나 텍스트로 열기), _Change extension_(확장자만 바꾸기/없애기).
- **명령**: Open current file as text, Toggle reading view, Toggle live preview and source mode, Find in file, Change extension of current file.
- 편집하면 옵시디언이 평소처럼 자동 저장하고, 밖에서 파일이 바뀌면 다시 읽습니다.

## 설치 (수동)

1. [Releases](../../releases)에서 `main.js`, `manifest.json`, `styles.css`를 받습니다. (`main.js`는 빌드 결과물이라 저장소에는 없고, 직접 만들려면 `npm run build`)
2. `<볼트>/.obsidian/plugins/any-file/` 폴더에 세 파일을 넣습니다.
3. 옵시디언 → 설정 → 커뮤니티 플러그인에서 **Any File**을 켭니다. 옵시디언 1.13 이상이 필요합니다.

**Custom File Extensions and Types와 함께 켜지 마세요.** 같은 확장자를 서로 잡으려 해서, 먼저 켜진 쪽이 이깁니다(설정 화면에 `already opened by "markdown"`으로 표시됨).

## 알아둘 점

- 옵시디언은 `.gitignore`처럼 **점으로 시작하는 파일은 볼트에 아예 올리지 않으므로** 이 플러그인으로도 열 수 없습니다.
- 처음 보는 확장자 처리는 옵시디언 내부 함수(`viewRegistry.getTypeByExtension`, `app.openWithDefaultApp`)를 감싸는 방식입니다. 공개 API가 아니라서 옵시디언이 크게 바뀌면 동작이 달라질 수 있습니다. 플러그인을 끄면 원래 함수로 되돌립니다.
- 옵시디언 1.15.1(Linux)에서 확인했습니다: `README.rst`, `LICENSE`, `Makefile`, `.sty`는 안에서 열림(묻지 않고 열기 모드), `.woff`는 외부 앱, `.md`는 그대로 마크다운, 처음 보는 `.xyz`는 선택 창이 뜨고 "추가" 시 표에 들어가 안에서 열림, 파일 메뉴의 "기본 앱으로 열기"는 그대로 동작, 플러그인을 끄면 등록과 함수가 원상복구.

## 개발

```bash
npm ci
npm run dev      # 변경 감시 빌드
npm run verify   # 포맷 검사 → ESLint(eslint-plugin-obsidianmd) → 타입 검사 + 빌드
```

## License

MIT
