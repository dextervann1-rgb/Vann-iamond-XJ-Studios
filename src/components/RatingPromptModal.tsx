import { useState } from 'react';
import { Check, MessageSquare, Star, ThumbsDown, ThumbsUp, X } from 'lucide-react';

interface RatingPromptModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitPrivateFeedback: (dimension: string, note: string) => void;
  onPositiveReviewCompleted: (stars: number) => void;
}

const FEEDBACK_DIMENSIONS = [
  'Performance / FPS',
  'Visual Quality',
  'Mobile Controls',
  'Camera / Orbit',
  'Audio Sound-Field',
];

export function RatingPromptModal({
  open,
  onClose,
  onSubmitPrivateFeedback,
  onPositiveReviewCompleted,
}: RatingPromptModalProps) {
  const [step, setStep] = useState<'ask' | 'positive' | 'negative' | 'done'>('ask');
  const [stars, setStars] = useState(5);
  const [dimension, setDimension] = useState(FEEDBACK_DIMENSIONS[0]);
  const [note, setNote] = useState('');

  if (!open) return null;

  const handleClose = () => {
    setStep('ask');
    setNote('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Relic experience feedback"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#0c1018] border border-slate-700/90 p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              {step === 'ask' && 'Enjoying the Relic?'}
              {step === 'positive' && 'Share your rating'}
              {step === 'negative' && 'What felt off?'}
              {step === 'done' && 'Thank you for your feedback'}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {step === 'ask' && 'Your feedback shapes our next visual and performance phase.'}
              {step === 'positive' && 'Glad the viewer is shining. Select a score below.'}
              {step === 'negative' && 'This goes directly to our team privately so we can fix it fast.'}
              {step === 'done' && 'We will not prompt you again for at least 30 days.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close rating prompt"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 'ask' && (
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setStep('positive')}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors"
            >
              <ThumbsUp className="w-4 h-4" />
              <span>Yes, loving it</span>
            </button>
            <button
              type="button"
              onClick={() => setStep('negative')}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-slate-500 transition-colors"
            >
              <ThumbsDown className="w-4 h-4" />
              <span>Not quite</span>
            </button>
          </div>
        )}

        {step === 'positive' && (
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-center gap-2">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStars(s)}
                  aria-label={`Rate ${s} stars`}
                  className="p-2 rounded-lg hover:bg-slate-800 transition-colors"
                >
                  <Star
                    className={`w-7 h-7 ${
                      s <= stars ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
                    }`}
                  />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                onPositiveReviewCompleted(stars);
                setStep('done');
              }}
              className="w-full py-2.5 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors"
            >
              Submit {stars}-Star Review
            </button>
          </div>
        )}

        {step === 'negative' && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {FEEDBACK_DIMENSIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDimension(d)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                    dimension === d
                      ? 'bg-slate-100 text-slate-950 font-semibold'
                      : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Tell us what slowed down, felt awkward, or looked off…"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                onSubmitPrivateFeedback(dimension, note || 'No additional comment');
                setStep('done');
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Send Private Feedback</span>
            </button>
          </div>
        )}

        {step === 'done' && (
          <div className="mt-5 flex flex-col items-center gap-3 py-2">
            <div className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
              <Check className="w-5 h-5 text-emerald-400" />
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="px-5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white"
            >
              Return to Relic
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
