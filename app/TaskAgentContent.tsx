'use client';

import { useState, useCallback, useEffect } from 'react';
import { useSession, signIn, signOut } from 'next-auth/react';
import Image from 'next/image';
import VoiceRecorder from '@/app/_components/VoiceRecorder';
import {
  DragDropContext,
  Droppable,
  Draggable,
  DropResult,
} from '@hello-pangea/dnd';

interface Task {
  id: string;
  name: string;
  priority: number;
  deadline?: string;
  estimatedTime?: number;
  category?: string;
  completed: boolean;
  order: number;
}

interface ApiResponse {
  tasks: Task[];
}

export function TaskAgentContent() {
  const { data: session, status } = useSession();

  // ステート管理
  const [input, setInput] = useState<string>('');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [isVoiceRecording, setIsVoiceRecording] = useState<boolean>(false);

  // 編集用ステート
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editName, setEditName] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editEstimatedTime, setEditEstimatedTime] = useState('');

  // UI用ステート
  const [filter, setFilter] = useState<'all' | 'today' | 'high' | 'completed'>(
    'all'
  );
  const [darkMode, setDarkMode] = useState(false);
  const [showCompleted, setShowCompleted] = useState(true);
  const [isBrowser, setIsBrowser] = useState(false); // DnDハイドレーション対策

  // DnD対策: マウント完了後に有効化
  useEffect(() => {
    setIsBrowser(true);
  }, []);

  // localStorage同期: 初期読み込み
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('task-agent-tasks');
      const savedDark = localStorage.getItem('task-agent-dark');
      if (saved) {
        try {
          setTasks(JSON.parse(saved));
        } catch (e) {
          console.error('localStorage parse error', e);
        }
      }
      if (savedDark) {
        setDarkMode(JSON.parse(savedDark));
      }
    }
  }, []);

  // localStorage同期: 保存
  useEffect(() => {
    if (isBrowser) {
      localStorage.setItem('task-agent-tasks', JSON.stringify(tasks));
      localStorage.setItem('task-agent-dark', JSON.stringify(darkMode));

      if (darkMode) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    }
  }, [tasks, darkMode, isBrowser]);

  // タスク解析処理
  const parseTasks = useCallback(async (): Promise<void> => {
    if (!input.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/parse-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input }),
      });
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      const data: ApiResponse = await res.json();

      // AIが計算したdeadlineをそのまま使う
      const newTasks = data.tasks.map((task, idx) => ({
        ...task,
        // ID生成
        id: `task-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 5)}`,
        completed: false,
        order: tasks.length + idx,
      }));

      setTasks((prev) => [...prev, ...newTasks]);
      setInput('');
    } catch (error) {
      console.error('解析エラー:', error);
      alert('解析エラーが発生しました。');
    } finally {
      setLoading(false);
    }
  }, [input, tasks.length]);

  // Google同期処理
  const syncToGoogle = useCallback(async (): Promise<void> => {
    if (tasks.length === 0) {
      alert('タスクがありません');
      return;
    }

    if (!session) {
      signIn('google'); // ログインしていなければログイン画面へ
      return;
    }

    setSyncing(true);
    try {
      const res = await fetch('/api/task-agent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        // cookieを含めるために重要
        credentials: 'include',
        body: JSON.stringify({ tasks }),
      });

      if (!res.ok) {
        const errorText = await res.text();
        console.error('APIエラー:', errorText);
        throw new Error(errorText || `HTTP ${res.status}`);
      }

      const data = await res.json();
      alert(`✅ ${data.events?.length || 0}件登録完了！`);

      // 🔥 追加修正: 登録成功時にタスクを空にする
      // これでuseEffectが反応し、LocalStorageからも自動的に消えます
      setTasks([]);
    } catch (error: unknown) {
      console.error('同期エラー:', error);
      alert('❌ エラー: ' + (error instanceof Error ? error.message : '不明'));
    } finally {
      setSyncing(false);
    }
  }, [tasks, session]);

  // タスク更新
  const updateTask = useCallback(
    (updatedTask: Partial<Task>) => {
      setTasks((prev) =>
        prev.map((task) =>
          task.id === editingTask?.id ? { ...task, ...updatedTask } : task
        )
      );
      setEditingTask(null);
      setEditName('');
      setEditDeadline('');
      setEditEstimatedTime('');
    },
    [editingTask]
  );

  // タスク削除
  const deleteTask = useCallback((id: string) => {
    setTasks((prev) => prev.filter((task) => task.id !== id));
  }, []);

  // 完了トグル
  const toggleComplete = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === id ? { ...task, completed: !task.completed } : task
      )
    );
  }, []);

  // ドラッグ＆ドロップ終了処理
  const onDragEnd = useCallback(
    (result: DropResult) => {
      if (!result.destination) return;

      const newTasks = Array.from(tasks);
      const [reorderedItem] = newTasks.splice(result.source.index, 1);
      newTasks.splice(result.destination.index, 0, reorderedItem);

      // orderプロパティを再割り当て
      const reorderedTasks = newTasks.map((task, index) => ({
        ...task,
        order: index,
      }));
      setTasks(reorderedTasks);
    },
    [tasks]
  );

  // フィルタリング処理
  const filteredTasks = tasks
    .filter((task) => {
      if (filter === 'high') return task.priority >= 4;
      if (filter === 'today') {
        if (!task.deadline) return true; // 期限なしも表示
        const today = new Date().toISOString().split('T')[0];
        return (
          task.deadline.startsWith(today) ||
          task.deadline.startsWith('2026-01-')
        ); // 仮の日付ロジック
      }
      if (filter === 'completed') return task.completed;
      return true;
    })
    .filter((task) => showCompleted || !task.completed);

  // キーボードショートカット
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'Enter') parseTasks();
      if (e.key === 'Escape' && editingTask) setEditingTask(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [parseTasks, editingTask]);

  // 全クリア
  const clearTasks = useCallback((): void => {
    if (confirm('全てのタスクを削除しますか？')) {
      setTasks([]);
      setInput('');
      setIsVoiceRecording(false);
    }
  }, []);

  // 音声入力コールバック
  const handleVoiceComplete = useCallback((blob: Blob, transcript: string) => {
    setInput(transcript);
    setIsVoiceRecording(false);
  }, []);

  // 録音状態ハンドラー
  const handleRecordingState = useCallback((isRecording: boolean) => {
    setIsVoiceRecording(isRecording);
    const textarea = document.getElementById(
      'task-input'
    ) as HTMLTextAreaElement;
    if (isRecording) {
      textarea?.setAttribute('readonly', 'readonly');
    } else {
      textarea?.removeAttribute('readonly');
    }
  }, []);

  return (
    <main
      className={`min-h-screen py-12 px-4 sm:px-6 lg:px-8 transition-all duration-300 ${
        darkMode
          ? 'bg-gradient-to-br from-slate-900 via-purple-900 to-indigo-900'
          : 'bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100'
      }`}
    >
      <div className="max-w-4xl mx-auto">
        {/* --- ヘッダーエリア --- */}
        <div className="text-center mb-12 relative">
          {/* 右上ユーティリティ */}
          <div className="absolute right-0 top-0 flex gap-2">
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-xl bg-white/20 hover:bg-white/30 transition-all text-2xl"
              title="ダークモード切り替え"
            >
              {darkMode ? '☀️' : '🌙'}
            </button>
          </div>

          <div className="flex flex-col items-center justify-center gap-4 mb-4">
            <h1
              className={`text-5xl md:text-6xl font-black bg-gradient-to-r ${
                darkMode
                  ? 'from-blue-400 via-purple-400 to-indigo-400'
                  : 'from-blue-600 via-purple-600 to-indigo-600'
              } bg-clip-text text-transparent mb-2 pt-8`}
            >
              Task Agent
            </h1>
            <p
              className={`text-xl ${
                darkMode ? 'text-gray-300' : 'text-gray-600'
              } max-w-md mx-auto leading-relaxed mb-6`}
            >
              AI音声認識 ✕ Google Calendar同期
            </p>

            {/* --- ログイン/ログアウト切り替えエリア --- */}
            <div className="flex items-center justify-center gap-2 min-h-[50px]">
              {status === 'loading' ? (
                <div className="flex items-center gap-2 px-4 py-2 bg-gray-100/50 rounded-xl">
                  <div className="w-4 h-4 border-2 border-gray-400 border-t-gray-600 rounded-full animate-spin" />
                  <span className="text-sm text-gray-700 font-medium">
                    認証確認中...
                  </span>
                </div>
              ) : session ? (
                // ログイン済みの場合
                <div className="flex items-center gap-4 animate-fadeIn">
                  <div className="flex items-center gap-2 px-4 py-2 bg-emerald-100/80 dark:bg-emerald-900/40 rounded-full border border-emerald-200 dark:border-emerald-700 shadow-sm">
                    {session.user?.image ? (
                      <Image
                        src={session.user.image}
                        alt="User"
                        width={32}
                        height={32}
                        className="rounded-full border border-white"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold">
                        {session.user?.name?.charAt(0) || 'U'}
                      </div>
                    )}
                    <div className="flex flex-col items-start">
                      <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                        Login as
                      </span>
                      <span className="text-sm font-bold text-emerald-900 dark:text-emerald-100 leading-none">
                        {session.user?.name}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => signOut()}
                    className="px-4 py-2 bg-white/50 hover:bg-red-50 text-red-600 text-sm font-bold rounded-full border border-red-100 hover:border-red-200 transition-all shadow-sm"
                  >
                    ログアウト
                  </button>
                </div>
              ) : (
                // 未ログインの場合
                <button
                  onClick={() => signIn('google')}
                  className="flex items-center gap-3 px-6 py-3 bg-white hover:bg-gray-50 text-gray-700 font-bold rounded-full shadow-lg hover:shadow-xl transition-all border border-gray-100 transform hover:-translate-y-0.5"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      fill="#4285F4"
                    />
                    <path
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      fill="#34A853"
                    />
                    <path
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      fill="#FBBC05"
                    />
                    <path
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      fill="#EA4335"
                    />
                  </svg>
                  Googleでログインして同期機能を有効化
                </button>
              )}
            </div>
          </div>
        </div>

        {/* --- 入力エリア --- */}
        <div
          className={`bg-white/80 dark:bg-slate-800/80 backdrop-blur-xl p-8 rounded-3xl shadow-2xl border border-white/50 mb-8 ${
            darkMode ? 'dark:border-slate-700/50' : ''
          }`}
        >
          <textarea
            id="task-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="例: 10分後にメール返信、25日14時にミーティング、明日10時に買い物... (Ctrl+Enterで解析)"
            className={`
                            w-full p-6 border-2 rounded-2xl resize-vertical min-h-[140px]
                            text-lg leading-relaxed transition-all duration-200 mb-6 focus:outline-none
                            ${
                              darkMode
                                ? 'bg-slate-700/50 border-slate-600 text-white placeholder-slate-400'
                                : 'border-gray-200 focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 hover:border-gray-300'
                            }
                            ${
                              loading || isVoiceRecording
                                ? 'bg-orange-50/80 dark:bg-orange-900/30 border-orange-300 ring-2 ring-orange-200/50 cursor-not-allowed'
                                : ''
                            }
                        `}
            rows={4}
            disabled={loading}
          />

          <VoiceRecorder
            onRecordingComplete={handleVoiceComplete}
            onRecordingStateChange={handleRecordingState}
            disabled={loading}
          />

          <div className="flex gap-4 mt-6 flex-wrap md:flex-nowrap">
            <button
              onClick={parseTasks}
              disabled={!input.trim() || loading || isVoiceRecording}
              className="flex-1 bg-gradient-to-r from-blue-500 to-blue-600 dark:from-blue-600 dark:to-blue-700 text-white py-4 px-6 rounded-2xl font-semibold text-lg shadow-lg hover:shadow-xl hover:from-blue-600 hover:to-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-500/30 disabled:bg-gray-400 disabled:cursor-not-allowed disabled:shadow-none transition-all duration-200 flex items-center justify-center gap-2 group min-w-[200px]"
            >
              {loading ? (
                <>
                  <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  解析中...
                </>
              ) : isVoiceRecording ? (
                <>
                  <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  録音中...
                </>
              ) : (
                <>
                  ✨ AI解析
                  <span className="text-xs opacity-75 hidden sm:inline">
                    (Ctrl+Enter)
                  </span>
                </>
              )}
            </button>
            {tasks.length > 0 && (
              <button
                onClick={clearTasks}
                disabled={loading || isVoiceRecording}
                className="px-8 py-4 bg-gradient-to-r from-gray-100 dark:from-slate-700/50 to-gray-200 dark:to-slate-600 hover:from-gray-200 hover:to-gray-300 dark:hover:from-slate-600 dark:hover:to-slate-500 text-gray-700 dark:text-gray-300 rounded-2xl font-semibold shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
              >
                🗑️ 全クリア
              </button>
            )}
          </div>
          {isVoiceRecording && (
            <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-2xl flex items-center gap-2">
              <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
              <span className="text-sm font-medium text-red-800 dark:text-red-300">
                🎙️ 録音中です...（話しかけてください）
              </span>
            </div>
          )}
        </div>

        {/* --- 同期アクションエリア --- */}
        {tasks.length > 0 && (
          <div className="p-6 bg-gradient-to-r from-emerald-50 dark:from-emerald-900/20 to-green-50 dark:to-green-900/20 border-2 border-emerald-200 dark:border-emerald-800 rounded-3xl shadow-xl mb-8 transition-all">
            <h3 className="text-xl font-bold text-emerald-900 dark:text-emerald-100 mb-4 flex items-center gap-2">
              🚀 アクション
            </h3>
            <div className="flex flex-col md:flex-row gap-4 items-center">
              {/* 同期ボタン（ログイン状態で文言変更） */}
              <button
                onClick={syncToGoogle}
                disabled={syncing}
                className={`flex-1 w-full md:w-auto py-4 px-8 rounded-2xl font-bold text-lg shadow-xl hover:shadow-2xl transition-all duration-300 flex items-center justify-center gap-3 group focus:outline-none focus:ring-4 focus:ring-emerald-500/30
                                    ${
                                      !session
                                        ? 'bg-white text-emerald-600 border-2 border-emerald-200 hover:bg-emerald-50'
                                        : 'bg-gradient-to-r from-emerald-500 to-green-600 text-white hover:from-emerald-600 hover:to-green-700'
                                    }
                                    ${syncing ? 'opacity-75 cursor-wait' : ''}
                                `}
              >
                {syncing ? (
                  <>
                    <div className="w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    同期中...
                  </>
                ) : !session ? (
                  <>🔐 ログインして同期</>
                ) : (
                  <>📅✉️ Gmail + Calendarに登録</>
                )}
              </button>

              {/* フィルターコントロール */}
              <div className="flex gap-2 w-full md:w-auto justify-end">
                <select
                  value={filter}
                  onChange={(e) =>
                    setFilter(
                      e.target.value as 'all' | 'today' | 'high' | 'completed'
                    )
                  }
                  className="px-4 py-2 bg-white/50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="all">すべて</option>
                  <option value="today">今日/明日</option>
                  <option value="high">高優先度</option>
                  <option value="completed">完了済み</option>
                </select>
                <label className="flex items-center gap-2 text-sm px-3 py-2 bg-white/50 dark:bg-slate-700/50 rounded-xl border border-gray-200 dark:border-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showCompleted}
                    onChange={(e) => setShowCompleted(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                  />
                  完了表示
                </label>
              </div>
            </div>
          </div>
        )}

        {/* --- タスク一覧表示エリア --- */}
        {filteredTasks.length > 0 ? (
          <div className="space-y-6 pb-20">
            <h2
              className={`text-3xl font-black ${
                darkMode ? 'text-white' : 'text-gray-900'
              } flex items-baseline gap-2`}
            >
              タスク一覧{' '}
              <span className="text-blue-600 dark:text-blue-400 text-2xl">
                ({filteredTasks.length})
              </span>
            </h2>

            {/* Strict ModeでのDnDエラーを防ぐため、
                            クライアントサイドでのマウントが確認できてから描画する
                        */}
            {isBrowser && (
              <DragDropContext onDragEnd={onDragEnd}>
                <Droppable droppableId="tasks">
                  {(provided) => (
                    <div
                      {...provided.droppableProps}
                      ref={provided.innerRef}
                      className="grid gap-6"
                    >
                      {filteredTasks.map((task, index) => (
                        <Draggable
                          key={task.id}
                          draggableId={task.id}
                          index={index}
                        >
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              {...provided.dragHandleProps}
                              style={{
                                ...provided.draggableProps.style,
                                // ドラッグ中のスタイル補正
                              }}
                              className={`
                                                                group p-8 rounded-3xl shadow-xl transition-all duration-300 backdrop-blur-sm border-2
                                                                ${
                                                                  task.completed
                                                                    ? 'bg-gradient-to-br from-emerald-50/80 to-green-50/80 border-emerald-200 dark:from-emerald-900/30 dark:to-green-900/30 dark:border-emerald-800 opacity-75'
                                                                    : darkMode
                                                                      ? 'bg-gradient-to-br from-slate-800 via-slate-700 to-slate-900 border-slate-600/50'
                                                                      : 'bg-gradient-to-br from-white via-blue-50/80 to-indigo-50/50 border-blue-100 hover:shadow-2xl hover:-translate-y-1'
                                                                }
                                                                ${snapshot.isDragging ? 'shadow-2xl scale-105 ring-4 ring-blue-500/30 z-50' : ''}
                                                            `}
                            >
                              <div className="flex items-start gap-4">
                                {/* 完了チェックボックス */}
                                <label className="flex-shrink-0 mt-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={task.completed}
                                    onChange={() => toggleComplete(task.id)}
                                    className="w-6 h-6 rounded-lg text-emerald-600 focus:ring-emerald-500 bg-white/50 border-gray-300"
                                  />
                                </label>

                                {/* タスク内容 (表示モード / 編集モード) */}
                                <div className="flex-1 min-w-0">
                                  {editingTask?.id === task.id ? (
                                    <div className="space-y-3 animate-fadeIn">
                                      <input
                                        value={editName}
                                        onChange={(e) =>
                                          setEditName(e.target.value)
                                        }
                                        className="w-full p-3 border-2 border-blue-200 rounded-xl focus:ring-4 focus:ring-blue-500/30 bg-white text-gray-900"
                                        placeholder="タスク名"
                                        autoFocus
                                      />
                                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                        <input
                                          type="datetime-local"
                                          value={editDeadline || ''}
                                          onChange={(e) =>
                                            setEditDeadline(e.target.value)
                                          }
                                          className="p-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 text-gray-900"
                                        />
                                        <input
                                          type="number"
                                          value={editEstimatedTime || ''}
                                          onChange={(e) =>
                                            setEditEstimatedTime(e.target.value)
                                          }
                                          placeholder="所要時間(分)"
                                          className="p-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 text-gray-900"
                                        />
                                        <div className="flex gap-2">
                                          <button
                                            onClick={() =>
                                              updateTask({
                                                name: editName,
                                                deadline: editDeadline,
                                                estimatedTime: editEstimatedTime
                                                  ? parseInt(editEstimatedTime)
                                                  : undefined,
                                              })
                                            }
                                            className="flex-1 bg-blue-500 text-white py-3 px-4 rounded-xl font-semibold hover:bg-blue-600"
                                          >
                                            保存
                                          </button>
                                          <button
                                            onClick={() => setEditingTask(null)}
                                            className="px-4 py-3 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-xl"
                                          >
                                            キャンセル
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  ) : (
                                    <>
                                      <h3
                                        className={`font-bold text-xl ${darkMode ? 'text-white' : 'text-gray-900'} flex-1 pr-6 leading-tight line-clamp-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors`}
                                      >
                                        {task.name}
                                      </h3>
                                      <div className="space-y-2 text-sm mt-4">
                                        {task.deadline && (
                                          <p
                                            className={`${darkMode ? 'text-gray-300' : 'text-gray-700'} font-medium flex items-center gap-2`}
                                          >
                                            📅{' '}
                                            <span className="font-mono bg-white/10 px-2 py-0.5 rounded">
                                              {new Date(
                                                task.deadline
                                              ).toLocaleString('ja-JP', {
                                                month: 'numeric',
                                                day: 'numeric',
                                                hour: '2-digit',
                                                minute: '2-digit',
                                                weekday: 'short',
                                              })}
                                            </span>
                                          </p>
                                        )}
                                        {task.estimatedTime && (
                                          <p
                                            className={`${darkMode ? 'text-gray-300' : 'text-gray-700'} font-medium flex items-center gap-2`}
                                          >
                                            ⏱️{' '}
                                            <span className="font-mono bg-white/10 px-2 py-0.5 rounded">
                                              {task.estimatedTime}分
                                            </span>
                                          </p>
                                        )}
                                        {task.category && (
                                          <span
                                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-bold ${
                                              darkMode
                                                ? 'bg-slate-700/50 border-slate-600 text-slate-300'
                                                : 'bg-white/50 border-gray-200 text-gray-600'
                                            }`}
                                          >
                                            🏷️ {task.category}
                                          </span>
                                        )}
                                      </div>
                                    </>
                                  )}
                                </div>

                                {/* 優先度バッジ */}
                                <span
                                  className={`
                                                                        px-4 py-2 rounded-full text-sm font-black shadow-lg flex-shrink-0
                                                                        ${
                                                                          task.priority >=
                                                                          4
                                                                            ? 'bg-gradient-to-r from-red-500 to-red-600 text-white shadow-red-500/25'
                                                                            : task.priority >=
                                                                                3
                                                                              ? 'bg-gradient-to-r from-orange-500 to-yellow-500 text-white shadow-yellow-500/25'
                                                                              : 'bg-gradient-to-r from-emerald-500 to-green-600 text-white shadow-green-500/25'
                                                                        }
                                                                    `}
                                >
                                  P{task.priority}
                                </span>
                              </div>

                              {/* アクションボタン (ホバーで表示、モバイルでは常時) */}
                              {!task.completed && !editingTask && (
                                <div className="flex gap-2 mt-6 pt-6 border-t border-gray-200 dark:border-slate-700 md:opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button
                                    onClick={() => {
                                      setEditingTask(task);
                                      setEditName(task.name);
                                      setEditDeadline(task.deadline || '');
                                      setEditEstimatedTime(
                                        task.estimatedTime?.toString() || ''
                                      );
                                    }}
                                    className="flex-1 px-4 py-2 bg-blue-500 text-white rounded-xl font-semibold hover:bg-blue-600 transition-colors flex items-center justify-center gap-2 text-sm"
                                  >
                                    ✏️ 編集
                                  </button>
                                  <button
                                    onClick={() => deleteTask(task.id)}
                                    className="px-4 py-2 bg-red-500 text-white rounded-xl font-semibold hover:bg-red-600 transition-colors flex items-center justify-center gap-2 text-sm"
                                  >
                                    🗑️ 削除
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
              </DragDropContext>
            )}
          </div>
        ) : tasks.length === 0 ? (
          <div className="text-center py-20 animate-fadeIn">
            <div className="w-24 h-24 mx-auto mb-6 bg-gradient-to-r from-blue-400 to-indigo-500 rounded-3xl flex items-center justify-center shadow-2xl transform rotate-3 hover:rotate-6 transition-all">
              <span className="text-4xl">🎙️</span>
            </div>
            <h3
              className={`text-2xl font-bold ${darkMode ? 'text-white' : 'text-gray-900'} mb-4`}
            >
              音声でタスクを登録
            </h3>
            <p
              className={`text-lg ${darkMode ? 'text-gray-400' : 'text-gray-600'} max-w-md mx-auto mb-8`}
            >
              「10分後にメール返信」「25日14時にミーティング」
              <br />
              など話しかけてください
            </p>
          </div>
        ) : null}
      </div>
    </main>
  );
}
