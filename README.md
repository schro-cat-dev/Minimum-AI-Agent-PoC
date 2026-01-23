# 🤖 Task Agent (AI Task Manager)

<div style="display: flex; gap: 10px;">
  <img src="./docs/screenshot-demo-above.png" alt="Light Mode Above" width="48%">
  <img src="./docs/screenshot-demo-under.png" alt="Light Mode Under" width="48%">
</div>

音声や自然言語でタスクを入力すると、AIが自動で解析・構造化し、GoogleカレンダーやGmailと同期するAIエージェントアプリです。

開発速度を最優先し(0から完成まで2時間)、意図的にエンジニアリングプラクティスを簡略化しています。

最近のAIの性能の確認をするとともに、公開用として超簡易版の作成をしました。

## ✨ 主な機能

- **🧠 AI解析 (Gemini 2.0)**
  - 「明日の14時にミーティング」のような曖昧な指示から、「タスク名」「期限」「所要時間」「優先度」を自動推論。
  - 現在時刻を認識し、相対日時（例：来週の金曜日）を絶対日時に変換。
- **🎙️ 音声入力 (Voice Recognition)**
  - Web Speech APIを使用したリアルタイム音声入力。
- **🔗 Google連携 (Action)**
  - **Calendar:** 解析されたタスクをGoogleカレンダーに自動登録（公開設定・通知付き）。
  - **Gmail:** 登録結果をメールで自分宛てに通知。
- **🎨 モダンUI**
  - ドラッグ＆ドロップでの並べ替え。
  - ダークモード対応。
  - レスポンシブデザイン。

## 🛠️ 技術スタック

- **Framework:** Next.js 14+ (App Router)
- **Language:** TypeScript
- **AI Model:** Google Gemini 2.0 Flash (via Gemini API)
- **Auth:** NextAuth.js (Google OAuth)
- **External APIs:** Google Calendar API, Gmail API
- **Styling:** Tailwind CSS
- **UI Libraries:** `@hello-pangea/dnd` (Drag & Drop), `react-icons`

---

## 🚀 セットアップ手順

### 1. リポジトリのクローン & 依存関係インストール

```bash
npx create-next-app@latest task-agent --typescript --tailwind --eslint
cd task-agent

# 必要なパッケージのインストール
npm install next-auth @google/generative-ai googleapis @hello-pangea/dnd react-icons

```

### 2. 環境変数 (.env) の設定

プロジェクトルートに `.env.local` (または `.env`) ファイルを作成し、以下の値を設定してください。

```env
# --- Google Cloud Platform (OAuth & APIs) ---
GOOGLE_CLIENT_ID="あなたのクライアントID"
GOOGLE_CLIENT_SECRET="あなたのクライアントシークレット"

# --- NextAuth.js 設定 ---
# 以下のコマンドで生成可能: openssl rand -base64 32
NEXTAUTH_SECRET="ランダムな文字列（何でもOK）"
NEXTAUTH_URL="http://localhost:3000"

# --- Google Gemini API ---
# [https://aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) から取得
GEMINI_API_KEY="あなたのGemini APIキー"

```

### 3. Google Cloud Platform (GCP) の設定

このアプリを動かすには、GCPでプロジェクトを作成し、APIを有効化する必要があります。

1. [Google Cloud Console](https://console.cloud.google.com/) にアクセスし、新しいプロジェクトを作成。
2. **「APIとサービス」>「ライブラリ」** から以下を検索して有効化する。

- Google Calendar API
- Gmail API

3. **「OAuth同意画面」** を設定する。

- **User Type:** External (外部)
- **Scope (スコープ):** `.../auth/calendar`, `.../auth/gmail.send` を追加。
- **Test Users (テストユーザー):** 開発中は**必ず自分のGmailアドレスを追加**すること。（これを忘れると403エラーになります）

4. **「認証情報」** から **OAuth 2.0 クライアントID** を作成する。

- **種類:** Web application
- **承認済みのリダイレクトURI:** `http://localhost:3000/api/auth/callback/google`
- 発行された `ID` と `Secret` を `.env` にコピーする。

### 4. アプリの起動

```bash
npm run dev

```

ブラウザで `http://localhost:3000` にアクセスしてください。

---

## 🌐 本番デプロイ時の注意点（注：ごく一部のみ） (Security & Production)

VercelやAWSなどのホスティング環境へデプロイする際は、以下のセキュリティ設定および環境変数の変更を必ず行ってください。

1. **環境変数の更新 (`NEXTAUTH_URL`)**

- `.env` の `NEXTAUTH_URL` を本番のドメインに変更してください。
- 例: `https://your-app-name.vercel.app`

2. **Google Cloud Consoleの設定変更**

- 「認証情報」の **承認済みのリダイレクトURI** に、本番環境のURIを追加してください。
- 例: `https://your-app-name.vercel.app/api/auth/callback/google`

3. **HTTPSの強制**

- NextAuth.js (Google OAuth) は、本番環境ではセキュアなCookie (`Secure` 属性) を使用するため、必ず **HTTPS** 通信下で動作させてください。

4. **Google OAuth 同意画面の公開ステータス**

- 現在の設定は「テストモード (Test Users)」です。このままでは登録したメールアドレス以外はログインできません。
- 一般公開する場合は、Googleの審査（Verification）プロセスを経る必要があります。
- 自分専用として使う場合は、テストモードのままで問題ありません。

5. **シークレットキーの強度**

- `NEXTAUTH_SECRET` は推測不可能な長くランダムな文字列を使用してください。

---

## 📖 使い方

1. **ログイン:**

- 画面右上の「Googleでログイン」ボタンを押し、権限を許可してログインします。

2. **タスク入力:**

- テキストエリアに入力するか、マイクボタン🎤を押して話しかけます。
- 例：「明日10時から1時間、企画書の作成。優先度は高めで。」

3. **AI解析:**

- 「✨ AI解析」ボタン（または `Ctrl` + `Enter`）を押すと、AIが内容を理解してカードを作成します。

4. **編集・整理:**

- 必要であればカードを編集したり、ドラッグ＆ドロップで順番を入れ替えます。

5. **実行（同期）:**

- 「📅✉️ Gmail + Calendarに登録」ボタンを押します。
- タスクがカレンダーに登録され、完了メールが届きます。
- 画面上のタスクは自動的にクリアされます。

---

## ⚠️ トラブルシューティング

- **カレンダーに表示されない？**
- カレンダーの表示設定を確認してください。アプリ側では `Visibility: Public` で登録していますが、Googleカレンダー側で「自分の予定」が非表示になっている場合があります。

- **403 エラー (Access Denied)？**
- Google Cloud Consoleの「OAuth同意画面」>「テストユーザー」に、ログインしようとしているメールアドレスが登録されているか確認してください。

- **ドラッグ＆ドロップが動かない？**
- React 18のStrict Modeの影響を受けやすいため、`useEffect` を使用してマウント後にレンダリングする対策を施しています（実装済み）。

- **デバッグログの残存**: 開発速度優先のため、一部 console.log が残っています。必要に応じて削除またはロガーライブラリへの置き換えを検討してください。

## License

[MIT License]

Copyright (c) 2026 schro-cat


## 補足

Voice Recorderについては、数百以上のモジュールを含む個人ライブラリ（非公開 / 正確な数は把握できていません）内で管理しているモジュールの1つを利用し、動作確認を優先してAIに再生成させたものであり、元実装との差分が残っている可能性がございます。

参考として、類似構成の実装例を以下に添付します。

```typescript

/* eslint-disable no-unused-vars */
import { useRef, useState } from "react";
import { FiMic, FiStopCircle } from "react-icons/fi";
// ファイル先頭でグローバル型拡張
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
    const [transcript, setTranscript] = useState("");
    const transcriptRef = useRef("");
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const recognitionRef = useRef<SpeechRecognition | null>(null);

    function getSpeechRecognition(): SpeechRecognition | null {
        if (typeof window === "undefined") return null;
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
                    type: "audio/webm",
                });
                onRecordingComplete(blob, transcriptRef.current);
                audioChunksRef.current = [];
                setTranscript("");
                transcriptRef.current = "";
                stream.getTracks().forEach((track) => track.stop());
            };

            const recognition = getSpeechRecognition();
            if (!recognition) {
                alert("このブラウザは音声認識に対応していません");
                return;
            }

            recognitionRef.current = recognition;
            recognition.lang = "en-US";
            recognition.interimResults = true;
            recognition.continuous = false;

            recognition.onresult = (event: SpeechRecognitionEvent) => {
                let finalTranscript = "";
                let interimTranscript = "";

                for (let i = event.resultIndex; i < event.results.length; i++) {
                    const result = event.results[i];
                    if (result.isFinal) {
                        finalTranscript += result[0].transcript;
                    } else {
                        interimTranscript += result[0].transcript;
                    }
                }

                if (finalTranscript) {
                    setTranscript((prev) => {
                        const newTranscript =
                            prev.replace(/.+$/, "") + finalTranscript;
                        transcriptRef.current = newTranscript;
                        return newTranscript;
                    });
                } else {
                    setTranscript((prev) => {
                        const base = prev.replace(/\s*\[認識中\]$/, "");
                        const newTranscript =
                            base +
                            (interimTranscript
                                ? ` [認識中] ${interimTranscript}`
                                : "");
                        transcriptRef.current = newTranscript;
                        return newTranscript;
                    });
                }
            };

            recognition.onerror = (event) => {
                console.error("Speech recognition error:", event.error);
            };

            recognition.start();
            mediaRecorderRef.current.start();
            setIsRecording(true);
            onRecordingStateChange?.(true);
        } catch (error) {
            console.error("録音開始エラー:", error);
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
                            ? "bg-red-500 hover:bg-red-500 text-white"
                            : "bg-blue-600 hover:bg-blue-700 text-white"
                    }
                    disabled:opacity-50
                `}
                aria-label={isRecording ? "録音停止" : "録音開始"}
            >
                {isRecording ? <FiStopCircle /> : <FiMic />}
            </button>
            {transcript && (
                <p className="mt-2 text-gray-700 text-sm">
                    認識中: {transcript}
                </p>
            )}
        </div>
    );
}

```
