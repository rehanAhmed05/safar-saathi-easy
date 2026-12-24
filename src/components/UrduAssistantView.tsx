import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, MessageSquare, Mic, MicOff, Send, RotateCcw } from 'lucide-react';
import { startVoiceCapture } from '../utils/voiceSearch';

interface UrduAssistantViewProps {
  prefillQuery: string;
  onClearPrefill: () => void;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isUrduScript?: boolean;
  liveAlertCount?: number;
}

const SAMPLE_PROMPTS = [
  { label: 'Bus compare', text: 'Gulshan se Clifton sasti aur tez bus kaunsi hai?' },
  { label: 'بہترین راستہ', text: 'سرجانی ٹاؤن سے صدر جانے کا سب سے تیز اور سستا راستہ کیا ہے؟' },
  { label: 'Live delays', text: 'University Road ya Nazimabad par abhi koi delay ya rush hai?' },
  { label: 'Airport fare', text: 'Jinnah Airport se Tower AC bus kitne ki paray gi aur kitna waqt lagay ga?' },
];

export default function UrduAssistantView({
  prefillQuery,
  onClearPrefill,
}: UrduAssistantViewProps) {
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState<'auto' | 'roman_urdu' | 'urdu' | 'english'>('auto');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const stopVoiceRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (prefillQuery) {
      setQuery(prefillQuery);
      onClearPrefill();
    }
  }, [prefillQuery, onClearPrefill]);

  useEffect(() => {
    return () => {
      stopVoiceRef.current?.();
    };
  }, []);

  function handleVoiceClick() {
    if (listening) {
      stopVoiceRef.current?.();
      setListening(false);
      return;
    }
    setError(null);
    setListening(true);
    stopVoiceRef.current = startVoiceCapture({
      lang: language === 'english' ? 'en-PK' : 'ur-PK',
      onResult: (transcript) => {
        setQuery(transcript);
      },
      onError: (msg) => setError(msg),
      onEnd: () => setListening(false),
    });
  }

  async function submitPrompt(textOverride?: string) {
    const text = (textOverride ?? query).trim();
    if (!text || loading) return;
    setError(null);
    setLoading(true);
    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      isUrduScript: /[\u0600-\u06FF]/.test(text),
    };
    setTurns((prev) => [...prev, userTurn]);
    setQuery('');

    try {
      const res = await fetch('/api/ai/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: text, language }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not get a route answer.');
      }
      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer,
          isUrduScript: Boolean(data.isUrduScript),
          liveAlertCount: data.liveAlertCount,
        },
      ]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reach Gemini right now.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-end">
        <div>
          <p className="text-xs text-slate-500">
            Urdu, Roman Urdu, or English. Checks current routes and open delay reports.
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-[#0F1F3D]">
            Ask about any Karachi route
          </h2>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1" role="tablist">
          {(
            [
              ['auto', 'Auto'],
              ['roman_urdu', 'Roman Urdu'],
              ['urdu', 'اردو'],
              ['english', 'English'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={language === key}
              onClick={() => setLanguage(key)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                language === key
                  ? 'bg-white text-[#0F1F3D] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F1F3D]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Starters */}
      <div className="grid gap-3 sm:grid-cols-2">
        {SAMPLE_PROMPTS.map((item) => {
          const isRtl = /[\u0600-\u06FF]/.test(item.text);
          return (
            <button
              key={item.text}
              type="button"
              onClick={() => submitPrompt(item.text)}
              className="rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors hover:border-amber-400 hover:bg-amber-50/30"
            >
              <span className="block text-xs font-medium text-slate-500">{item.label}</span>
              <span
                dir={isRtl ? 'rtl' : 'ltr'}
                className={`mt-1 block text-sm font-medium text-[#0F1F3D] ${
                  isRtl ? 'font-urdu text-right' : ''
                }`}
              >
                {item.text}
              </span>
            </button>
          );
        })}
      </div>

      {/* Conversation Area */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F1F3D]">
            <MessageSquare className="h-4 w-4 text-amber-600" />
            <span>Chat</span>
          </div>
          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setTurns([]);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0F1F3D]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear chat
            </button>
          )}
        </div>

        <div className="min-h-[260px] max-h-[460px] space-y-4 overflow-y-auto p-5">
          {turns.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center text-center">
              <p className="text-sm font-medium text-[#0F1F3D]">
                Apna sawal Urdu, Roman Urdu, ya English mein poochein.
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Answers check the active Karachi bus/BRT routes, rough rickshaw and bike fares, plus any open delay or crowding reports right now.
              </p>
            </div>
          ) : (
            turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-lg px-4 py-3 text-sm leading-relaxed ${
                    turn.role === 'user'
                      ? 'bg-[#0F1F3D] text-white'
                      : 'border border-slate-200 bg-slate-50 text-[#0F1F3D]'
                  }`}
                >
                  <p
                    dir={turn.isUrduScript ? 'rtl' : 'ltr'}
                    className={`whitespace-pre-wrap ${
                      turn.isUrduScript ? 'font-urdu text-right text-[15px]' : ''
                    }`}
                  >
                    {turn.text}
                  </p>
                  {turn.role === 'assistant' && typeof turn.liveAlertCount === 'number' && (
                    <p className="mt-2 border-t border-slate-200/80 pt-2 text-[11px] text-slate-500">
                      Checked against <span className="font-mono tabular-nums">{turn.liveAlertCount}</span> active delay/crowd report{turn.liveAlertCount === 1 ? '' : 's'}.
                    </p>
                  )}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                Checking Karachi routes and live reports...
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mx-5 mb-3 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPrompt();
          }}
          className="flex items-center gap-3 border-t border-slate-200 bg-slate-50/70 p-4"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            dir={/[\u0600-\u06FF]/.test(query) ? 'rtl' : 'ltr'}
            placeholder="Misal: Saddar se Gulshan ka sasta rasta batao..."
            className="h-11 flex-1 rounded-md border border-slate-300 bg-white px-3.5 text-sm text-[#0F1F3D] placeholder:text-slate-400 focus:border-[#D97706] focus:outline-none focus:ring-2 focus:ring-[#D97706]/20"
          />
          <button
            type="button"
            onClick={handleVoiceClick}
            title="Speak in Urdu, Roman Urdu, or English"
            aria-label="Voice input"
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border transition-colors ${
              listening
                ? 'border-red-500 bg-red-50 text-red-700'
                : 'border-slate-300 bg-white text-[#0F1F3D] hover:bg-slate-100'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-md bg-[#D97706] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#B45309] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>
      </section>
    </div>
  );
}
