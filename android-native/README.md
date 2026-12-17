# 안드로이드 실시간 자막 통합

이 저장소는 웹 프로젝트이며, APK용 Capacitor 안드로이드 프로젝트는 별도로 관리한다. `kr/prot/babi/demo`의 Java 파일을 해당 안드로이드 프로젝트의 `android/app/src/main/java/kr/prot/babi/demo/`에 함께 반영한다. `MainActivity`는 플러그인을 등록한다.

AndroidManifest.xml의 `<manifest>` 내부에 다음 음성 인식 서비스 조회 항목이 필요하다. 기존 `RECORD_AUDIO` 권한도 유지한다.

```xml
<queries>
    <intent>
        <action android:name="android.speech.RecognitionService" />
    </intent>
</queries>
```

웹 변경사항 배포와 함께 네이티브 코드가 포함된 APK를 새로 빌드해야 안드로이드 자막이 동작한다. 자막은 Android 13(API 33) 이상에서 기기 내 한국어 음성 모델을 사용할 수 있을 때 제공된다. 기기나 인식 서비스가 외부 오디오 입력을 지원하지 않는 경우 동작이 달라질 수 있다. 자막 사용이 불가능해도 녹음과 녹음 후 서버 분석은 별도로 진행한다.
