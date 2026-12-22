import { useCallback, useEffect, useRef, useState } from 'react';
import { GoogleGenAI } from '@google/genai';
import { Compass, Gamepad2, Play, Square, Wand2 } from 'lucide-react';

interface GenieSessionHandle {
  send?: (payload: Record<string, unknown>) => void;
  sendRealtimeInput?: (payload: Record<string, unknown>) => void;
  complete?: () => Promise<void> | void;
  close?: () => void;
}

export function GenieWorldPanel() {
  const [worldPrompt, setWorldPrompt] = useState(
    'A luminous obsidian diamond sanctuary vault with floating crystal arches and cyan starlight reflections'
  );
  const [steerPrompt, setSteerPrompt] = useState('Shift sky into sovereign molten gold aurora');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<GenieSessionHandle | null>(null);

  const stopWorld = useCallback(async () => {
    const sess = sessionRef.current;
    sessionRef.current = null;
    if (sess) {
      try {
        if (typeof sess.complete === 'function') {
          await sess.complete();
        } else if (typeof sess.close === 'function') {
          sess.close();
        }
      } catch {
        // ignore teardown errors
      }
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStatus('idle');
  }, []);

  // Mandatory session.complete() cleanup on unmount
  useEffect(() => {
    return () => {
      void stopWorld();
    };
  }, [stopWorld]);

  const sendControlAction = useCallback((action: string) => {
    const sess = sessionRef.current;
    if (!sess) return;
    const payload = {
      type: 'user_action',
      action,
    };
    if (typeof sess.send === 'function') {
      sess.send(payload);
    } else if (typeof sess.sendRealtimeInput === 'function') {
      sess.sendRealtimeInput(payload);
    }
  }, []);

  useEffect(() => {
    if (status !== 'live') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const key = e.key.toLowerCase();
      if (key === 'w' || e.key === 'ArrowUp') sendControlAction('move_forward');
      else if (key === 's' || e.key === 'ArrowDown') sendControlAction('move_backward');
      else if (key === 'a' || e.key === 'ArrowLeft') sendControlAction('turn_left');
      else if (key === 'd' || e.key === 'ArrowRight') sendControlAction('turn_right');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, sendControlAction]);

  const handleLaunchWorld = async () => {
    setError(null);
    setStatus('connecting');
    try {
      const res = await fetch('/api/ai/genie/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: worldPrompt }),
      });
      const data = (await res.json()) as {
        interactionId?: string;
        authToken?: string;
        error?: string;
      };
      if (!res.ok || !data.interactionId || !data.authToken) {
        throw new Error(data.error || 'Could not mint Genie 4 session.');
      }

      // Connect directly via WebRTC using ONLY the ephemeral server-minted authToken
      const browserClient = new GoogleGenAI({
        apiKey: data.authToken,
        apiVersion: 'v1beta',
      });

      const connectFn = (browserClient.interactions as unknown as {
        connect?: (params: Record<string, unknown>) => Promise<GenieSessionHandle>;
      }).connect;

      if (typeof connectFn !== 'function') {
        throw new Error('Browser WebRTC Genie 4 connector is not exposed in this runtime.');
      }

      const session = await connectFn({
        interactionId: data.interactionId,
        authToken: data.authToken,
        onTrack: (event: RTCTrackEvent) => {
          if (videoRef.current && event.streams[0]) {
            videoRef.current.srcObject = event.streams[0];
          }
        },
        onError: (err: unknown) => {
          setError(err instanceof Error ? err.message : 'Genie 4 stream interrupted.');
          setStatus('error');
        },
      });

      sessionRef.current = session;
      setStatus('live');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Genie 4 session failed.');
      setStatus('error');
    }
  };

  const handleSteerWorld = () => {
    const sess = sessionRef.current;
    if (!sess || !steerPrompt.trim()) return;
    const payload = {
      type: 'world_steer',
      prompt: steerPrompt.trim(),
    };
    if (typeof sess.send === 'function') {
      sess.send(payload);
    } else if (typeof sess.sendRealtimeInput === 'function') {
      sess.sendRealtimeInput(payload);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-semibold text-white">
              Genie 4 Interactive Playable World (`models/genie-4`)
            </h3>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            WebRTC · Ephemeral Token
          </span>
        </div>

        <textarea
          rows={2}
          value={worldPrompt}
          onChange={(e) => setWorldPrompt(e.target.value)}
          disabled={status === 'live' || status === 'connecting'}
          className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
          placeholder="Describe the playable spatial world to enter..."
        />

        <div className="flex flex-wrap items-center gap-2">
          {status !== 'live' ? (
            <button
              type="button"
              onClick={handleLaunchWorld}
              disabled={status === 'connecting'}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-60"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{status === 'connecting' ? 'Minting World Session…' : 'Enter Playable World'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void stopWorld()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-rose-500 text-white hover:bg-rose-400"
            >
              <Square className="w-3.5 h-3.5" />
              <span>End World Session</span>
            </button>
          )}
          <span className="text-[11px] text-slate-400">
            Use WASD or Arrow keys to explore · Always closes cleanly via `session.complete()`
          </span>
        </div>

        {error && (
          <div className="rounded-lg bg-amber-500/10 border border-amber-500/40 px-3 py-2 text-xs text-amber-200">
            {error}
          </div>
        )}
      </div>

      {/* Live WebRTC Viewport */}
      <div className="relative rounded-xl overflow-hidden bg-black border border-slate-800 aspect-video flex items-center justify-center">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          className="w-full h-full object-cover"
        />
        {status !== 'live' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 bg-slate-950/85">
            <Compass className="w-8 h-8 text-cyan-400/70 mb-2" />
            <p className="text-xs font-medium text-slate-200">
              Genie 4 Real-Time Interactive World Viewport
            </p>
            <p className="mt-1 text-[11px] text-slate-400 max-w-md">
              Launch a playable 3D diamond sanctuary stream. Note: Genie 4 requires a paid Gemini API key configured in AI Studio Settings &gt; Secrets.
            </p>
          </div>
        )}
      </div>

      {/* World Steering Controls */}
      {status === 'live' && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={steerPrompt}
            onChange={(e) => setSteerPrompt(e.target.value)}
            className="flex-1 min-w-[200px] rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
            placeholder="Steer the world in real time..."
          />
          <button
            type="button"
            onClick={handleSteerWorld}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Steer World</span>
          </button>
        </div>
      )}
    </div>
  );
}
