import { useRef, useState } from 'react';
import { FiMic, FiStopCircle } from 'react-icons/fi';

declare global {
  interface Window {
    SpeechRecognition?: typeof SpeechRecognition;
    webkitSpeechRecognition?: typeof SpeechRecognition;
  }
}

export type VoiceRecorderProps = {
  onRecordingComplete: (blob: Blob, transcript: string) => void;
  onRecordingStateChange?: (isRecording: boolean) => void;
  disabled?: boolean;
};

export default function VoiceRecorder({
  onRecordingComplete,
  onRecordingStateChange,
  disabled,
}: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const transcriptRef = useRef(''); // 確定したテキストを保持
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  function getSpeechRecognition(): SpeechRecognition | null {
    if (typeof window === 'undefined') return null;
    if (window.SpeechRecognition) {
      return new window.SpeechRecognition();
    }
    if (window.webkitSpeechRecognition) {
      return new window.webkitSpeechRecognition();
    }
    return null;
  }

  const startRecording = async () => {
    if (disabled) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });
      mediaRecorderRef.current = new MediaRecorder(stream);
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (e) => {
        audioChunksRef.current.push(e.data);
      };

      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(audioChunksRef.current, {
          type: 'audio/webm',
        });
        onRecordingComplete(blob, transcriptRef.current);
        audioChunksRef.current = [];
        setTranscript('');
        transcriptRef.current = '';
        stream.getTracks().forEach((track) => track.stop());
      };

      const recognition = getSpeechRecognition();
      if (!recognition) {
        alert('このブラウザは音声認識に対応していません');
        return;
      }

      recognitionRef.current = recognition;

      // --- 修正点1: 言語を日本語に設定 ---
      recognition.lang = 'ja-JP';

      recognition.interimResults = true;
      recognition.continuous = false;

      // --- 修正点2: [認識中]タグを削除し、ロジックを簡素化 ---
      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let interimTranscript = '';
        let newFinalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) {
            newFinalTranscript += result[0].transcript;
          } else {
            interimTranscript += result[0].transcript;
          }
        }

        // 今回確定した分をrefに追記
        if (newFinalTranscript) {
          transcriptRef.current += newFinalTranscript;
        }

        // 表示用stateを更新（これまでの確定分 + 現在の認識中テキスト）
        // 余計なタグを入れずそのまま表示します
        setTranscript(transcriptRef.current + interimTranscript);
      };

      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
      };

      recognition.start();
      mediaRecorderRef.current.start();
      setIsRecording(true);
      onRecordingStateChange?.(true);
    } catch (error) {
      console.error('録音開始エラー:', error);
    }
  };

  const stopRecording = () => {
    if (disabled) return;
    recognitionRef.current?.stop();
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
    onRecordingStateChange?.(false);
  };

  return (
    <div className="flex flex-col items-center mt-4">
      <button
        onClick={isRecording ? stopRecording : startRecording}
        disabled={disabled}
        className={`
                    flex items-center justify-center w-14 h-14 rounded-full shadow
                    text-3xl transition-colors
                    ${
                      isRecording
                        ? 'bg-red-500 hover:bg-red-500 text-white'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }
                    disabled:opacity-50
                `}
        aria-label={isRecording ? '録音停止' : '録音開始'}
      >
        {isRecording ? <FiStopCircle /> : <FiMic />}
      </button>
      {/* テキストがある場合のみ表示 */}
      {transcript && <p className="mt-2 text-gray-700 text-sm">{transcript}</p>}
    </div>
  );
}
