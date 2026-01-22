import { google } from 'googleapis';
import { getServerSession } from 'next-auth';
import { NextRequest, NextResponse } from 'next/server';
import type { Session } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/route';

interface Task {
  name: string;
  priority: number;
  deadline?: string; // フロントエンドから渡される期限
  estimatedTime?: number;
  category?: string;
}

interface SyncRequest {
  tasks: Task[];
}

interface CalendarEventResult {
  summary: string;
  link: string;
  start: string;
}

// Gmail用MIMEメッセージ作成: 日本語の件名の文字化け回避
const makeBody = (
  to: string,
  from: string,
  subject: string,
  message: string
) => {
  // 件名をBase64エンコードしてMIME形式に (=?UTF-8?B?xxxxx?=)
  const encodedSubject = `=?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`;

  const str = [
    `To: ${to}`,
    `From: ${from}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 7bit',
    '',
    message,
  ].join('\n');

  // 全体をURLセーフなBase64に変換
  return Buffer.from(str)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
};

export async function POST(req: NextRequest) {
  try {
    // 1. セッションとトークン検証
    const session = (await getServerSession(authOptions)) as Session | null;
    console.log('🧪 セッション確認:', session?.user?.email);

    if (!session || !session.accessToken) {
      console.warn('❌ accessTokenなし: 再ログインが必要です');
      return NextResponse.json(
        { error: 'Unauthorized: Google連携が切れています' },
        { status: 401 }
      );
    }

    // 2. リクエストデータ取得
    const body = (await req.json()) as SyncRequest;
    const { tasks } = body;

    if (!tasks || tasks.length === 0) {
      return NextResponse.json({ error: 'No tasks provided' }, { status: 400 });
    }

    // 3. Googleクライアント初期化
    const auth = new google.auth.OAuth2();
    auth.setCredentials({ access_token: session.accessToken });

    const calendar = google.calendar({ version: 'v3', auth });
    const gmail = google.gmail({ version: 'v1', auth });

    const createdEvents: CalendarEventResult[] = [];

    // 4. カレンダー登録処理（並列実行）
    // Promise.allを使うことで、1件ずつ待つよりも高速に処理できます
    await Promise.all(
      tasks.map(async (task) => {
        try {
          // 期限があればそれを使い、なければ「明日」に設定
          let startTime: Date;
          if (task.deadline) {
            startTime = new Date(task.deadline);
          } else {
            startTime = new Date(Date.now() + 24 * 60 * 60 * 1000); // 明日
          }

          // 所要時間（デフォルト60分）
          const durationMinutes = task.estimatedTime || 60;
          const endTime = new Date(
            startTime.getTime() + durationMinutes * 60 * 1000
          );

          // イベントオブジェクト作成
          const event = {
            summary: `📝 ${task.name}`, // アイコンを付けて視認性アップ
            description: `優先度: P${task.priority}\nカテゴリ: ${task.category || '未分類'}\nTask Agentから自動同期`,
            start: {
              dateTime: startTime.toISOString(),
              timeZone: 'Asia/Tokyo',
            },
            end: {
              dateTime: endTime.toISOString(),
              timeZone: 'Asia/Tokyo',
            },
            visibility: 'public', // 強制的に「公開」にする
            transparency: 'opaque', // 強制的に「予定あり（時間をブロック）」にする
            // 通知設定: 10分前にポップアップ
            reminders: {
              useDefault: false,
              overrides: [
                { method: 'popup', minutes: 10 }, // 10分前
                { method: 'popup', minutes: 30 }, // 30分前
                { method: 'popup', minutes: 3 * 60 }, // 3時間前 (180分)
                { method: 'popup', minutes: 24 * 60 }, // 1日前 (1440分)
              ],
            },
          };

          const calRes = await calendar.events.insert({
            calendarId: 'primary',
            requestBody: event,
          });

          // 成功リストに追加
          if (calRes.data.htmlLink) {
            createdEvents.push({
              summary: task.name,
              link: calRes.data.htmlLink,
              start: startTime.toLocaleString('ja-JP', {
                timeZone: 'Asia/Tokyo',
              }),
            });
          }
        } catch (err) {
          console.error(`⚠️ タスク「${task.name}」の登録失敗:`, err);
          // 1つの失敗で全体を止めないため、ここはエラーを投げずにログのみ
        }
      })
    );

    // 5. Gmail通知処理（1通のまとめメールとして送信）
    if (session.user?.email && createdEvents.length > 0) {
      const emailSubject = `【Task Agent】${createdEvents.length}件のタスクを同期しました`;

      // メール本文の作成
      const emailBody = [
        'Task Agentをご利用いただきありがとうございます。',
        '以下のタスクをGoogleカレンダーに登録しました。',
        '',
        '--------------------------------------------------',
        ...createdEvents.map(
          (e) => `■ ${e.summary}\n   日時: ${e.start}\n   リンク: ${e.link}`
        ),
        '--------------------------------------------------',
        '',
        '※このメールは自動送信されています。',
      ].join('\n');

      // MIMEエンコードされたメッセージを作成
      const rawMessage = makeBody(
        session.user.email,
        session.user.email, // 自分から自分宛て
        emailSubject,
        emailBody
      );

      await gmail.users.messages.send({
        userId: 'me',
        requestBody: { raw: rawMessage },
      });
    }

    console.log(`✅ 同期完了: ${createdEvents.length}件`);

    return NextResponse.json({
      success: true,
      events: createdEvents,
      message: `${createdEvents.length}件のタスクを登録しました`,
    });
  } catch (error: unknown) {
    console.error('🚨 Google API Critical Error:', error);

    // エラー詳細の抽出
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error';

    return NextResponse.json(
      {
        error: 'Sync Failed',
        details: errorMessage,
      },
      { status: 500 }
    );
  }
}
