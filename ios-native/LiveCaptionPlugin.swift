import AVFoundation
import Capacitor
import Speech
import UIKit

@objc(LiveCaptionPlugin)
public final class LiveCaptionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LiveCaptionPlugin"
    public let jsName = "LiveCaption"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private var sessionId: String?
    private var generation = UUID()
    private var recognizer: SFSpeechRecognizer?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var format: AVAudioFormat?

    public override func load() {
        NotificationCenter.default.addObserver(
            self, selector: #selector(didEnterBackground),
            name: UIApplication.didEnterBackgroundNotification, object: nil
        )
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
        task?.cancel()
    }

    @objc private func didEnterBackground() {
        if let id = sessionId {
            notifyListeners("captionError", data: ["sessionId": id, "reason": "background"])
        }
        endSession()
    }

    private func endRecognition() {
        generation = UUID()
        request?.endAudio()
        task?.cancel()
        task = nil
        request = nil
        format = nil
        recognizer = nil
    }

    private func endSession() {
        endRecognition()
        sessionId = nil
    }

    @objc public func start(_ call: CAPPluginCall) {
        guard let id = call.getString("sessionId"), !id.isEmpty,
              let rate = call.getDouble("sampleRate"), rate.isFinite,
              rate >= 8000, rate <= 96000,
              let audioFormat = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1) else {
            call.reject("Invalid speech audio format")
            return
        }

        DispatchQueue.main.async {
            self.endSession()
            self.sessionId = id
            let attempt = self.generation
            let authorize: (SFSpeechRecognizerAuthorizationStatus) -> Void = { status in
                DispatchQueue.main.async {
                    guard self.sessionId == id, self.generation == attempt else {
                        call.reject("Speech recognition was cancelled")
                        return
                    }
                    guard status == .authorized else {
                        self.endSession()
                        call.reject("Speech recognition permission denied")
                        return
                    }
                    guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "ko-KR")),
                          recognizer.supportsOnDeviceRecognition, recognizer.isAvailable else {
                        self.endSession()
                        call.reject("On-device Korean speech recognition unavailable")
                        return
                    }

                    let request = SFSpeechAudioBufferRecognitionRequest()
                    request.requiresOnDeviceRecognition = true
                    request.shouldReportPartialResults = true
                    request.taskHint = .dictation
                    request.contextualStrings = ["분유", "수유", "낮잠", "체온", "기저귀"]
                    self.recognizer = recognizer
                    self.format = audioFormat
                    self.request = request
                    self.task = recognizer.recognitionTask(with: request) { [weak self] result, error in
                        DispatchQueue.main.async {
                            guard let self = self, self.sessionId == id, self.generation == attempt else { return }
                            if let result = result {
                                let text = result.bestTranscription.formattedString
                                if !text.isEmpty {
                                    self.notifyListeners("caption", data: [
                                        "sessionId": id, "text": text, "isFinal": result.isFinal
                                    ])
                                }
                                if result.isFinal {
                                    if text.isEmpty {
                                        self.notifyListeners("captionError", data: ["sessionId": id, "reason": "empty_result"])
                                    }
                                    self.endRecognition()
                                    return
                                }
                            }
                            if error != nil {
                                self.notifyListeners("captionError", data: ["sessionId": id, "reason": "recognition_failed"])
                                self.endRecognition()
                            }
                        }
                    }
                    call.resolve()
                }
            }
            let status = SFSpeechRecognizer.authorizationStatus()
            if status == .notDetermined {
                SFSpeechRecognizer.requestAuthorization(authorize)
            } else {
                authorize(status)
            }
        }
    }

    @objc public func write(_ call: CAPPluginCall) {
        guard let id = call.getString("sessionId"),
              let audio = call.getString("audio"), audio.utf8.count <= 44000,
              let data = Data(base64Encoded: audio), !data.isEmpty,
              data.count <= 32768, data.count.isMultiple(of: 2) else {
            call.reject("Invalid PCM audio")
            return
        }
        DispatchQueue.main.async {
            guard self.sessionId == id, let request = self.request, let format = self.format else {
                call.resolve()
                return
            }
            let frameCount = data.count / 2
            guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(frameCount)),
                  let samples = buffer.floatChannelData?[0] else {
                call.reject("Unable to allocate speech audio buffer")
                return
            }
            buffer.frameLength = AVAudioFrameCount(frameCount)
            data.withUnsafeBytes { (bytes: UnsafeRawBufferPointer) in
                for index in 0..<frameCount {
                    let littleEndian = UInt16(bytes[index * 2]) | (UInt16(bytes[index * 2 + 1]) << 8)
                    samples[index] = Float(Int16(bitPattern: littleEndian)) / 32768
                }
            }
            request.append(buffer)
            call.resolve()
        }
    }

    @objc public func stop(_ call: CAPPluginCall) {
        let id = call.getString("sessionId")
        DispatchQueue.main.async {
            if id == self.sessionId {
                self.endSession()
            }
            call.resolve()
        }
    }
}

@objc(BabiBridgeViewController)
final class BabiBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(LiveCaptionPlugin())
    }
}
