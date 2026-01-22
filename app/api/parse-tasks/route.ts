import { GoogleGenerativeAI } from '@google/generative-ai';
import { NextRequest, NextResponse } from 'next/server';

interface Task {
  name: string;
  priority: number;
  estimatedTime?: number;
  category?: string;
  deadline?: string;
}

interface ApiResponse {
  tasks: Task[];
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const input = body.input;

    if (!input) {
      return NextResponse.json({ tasks: [] });
    }

    // 現在時刻（日本時間）を取得してAIに渡す
    const now = new Date().toLocaleString('ja-JP', {
      timeZone: 'Asia/Tokyo',
    });

    // Gemini試行
    try {
      if (!process.env.GEMINI_API_KEY) {
        console.error('❌ GEMINI_API_KEY is not set');
        throw new Error('API key missing');
      }

      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      // 2.0が使えない場合は "gemini-1.5-flash" に変更してください
      const model = genAI.getGenerativeModel({
        model: 'gemini-2.0-flash-exp',
      });

      // プロンプト
      const prompt = `
あなたは優秀なタスク管理アシスタントです。
以下のユーザー入力を解析し、JSON形式でタスクリストを出力してください。

【制約事項】
1. JSONのみを返却すること（Markdown記法や説明は不要）。
2. 現在時刻は **${now}** です。
3. 日付や時間が指定されている場合、現在時刻を基準に "YYYY-MM-DDTHH:mm:00" 形式（ISO 8601近似）で "deadline" フィールドに出力してください。
4. 時間が明示されていない場合、deadlineはnullにしてください。
5. 優先度(priority)は1(低)〜5(高)で判定してください。

【出力JSONフォーマット】
{
  "tasks": [
    {
      "name": "タスク名",
      "priority": 3,
      "estimatedTime": 30,
      "category": "カテゴリ名",
      "deadline": "2026-01-25T14:00:00"
    }
  ]
}

入力: ${input}
            `;

      const result = await model.generateContent(prompt);
      const text = await result.response.text();

      console.log('=== Gemini Raw Response ===');
      console.log(text);

      // Markdown除去＋JSON抽出（より堅牢な書き方）
      // JSONの開始 "{" と 終了 "}" を探して切り出す
      const jsonStart = text.indexOf('{');
      const jsonEnd = text.lastIndexOf('}');

      let cleanText = text;
      if (jsonStart !== -1 && jsonEnd !== -1) {
        cleanText = text.substring(jsonStart, jsonEnd + 1);
      }

      const parsedResponse = JSON.parse(cleanText) as ApiResponse;
      const tasks = parsedResponse.tasks || [];

      return NextResponse.json({ tasks });
    } catch (apiError: unknown) {
      console.error('Gemini API Error:', apiError);

      return NextResponse.json(
        { tasks: [], error: 'AI解析に失敗しました' },
        { status: 500 }
      );
    }
  } catch (error: unknown) {
    console.error('Parse error:', error);

    return NextResponse.json({ tasks: [] }, { status: 500 });
  }
}
