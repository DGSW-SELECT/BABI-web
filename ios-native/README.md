# iOS 실시간 음성 자막

별도로 관리하는 Capacitor iOS 프로젝트에 `LiveCaptionPlugin.swift`를 `ios/App/App/`에 추가하고 App 타깃의 Sources에 포함한다.

- `SceneDelegate.swift`에서 루트 뷰 컨트롤러를 `BabiBridgeViewController()`로 생성한다.
- `Main.storyboard`의 초기 뷰 컨트롤러 클래스를 App 모듈의 `BabiBridgeViewController`로 변경한다.
- `Info.plist`에 `NSSpeechRecognitionUsageDescription`을 추가한다. 기존 `NSMicrophoneUsageDescription`은 유지한다.

웹 배포본과 새 iOS 앱을 함께 사용하면 녹음 중 기기 내 한국어 음성 인식 결과를 자막으로 표시한다. Capacitor Bridge로 기존 웹 녹음의 PCM을 전달하므로 네이티브 마이크를 별도로 시작하지 않는다. 기기 내 한국어 음성 인식 및 사용자의 음성 인식 권한이 필요하다. 자막 오류가 발생해도 웹 녹음과 녹음 종료 후 서버 분석은 계속 동작한다.
