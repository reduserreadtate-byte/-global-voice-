import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, BookOpen, Plus, Trash2, X } from "lucide-react";
import { UI_COPY, type PronunciationRule, type UiLang } from "../data/studioPresets";

interface PronunciationModalProps {
  isOpen: boolean;
  uiLang: UiLang;
  rules: PronunciationRule[];
  onClose: () => void;
  onAddRule: (term: string, spokenAs: string) => void;
  onToggleRule: (id: string) => void;
  onDeleteRule: (id: string) => void;
}

export function PronunciationModal({
  isOpen,
  uiLang,
  rules,
  onClose,
  onAddRule,
  onToggleRule,
  onDeleteRule,
}: PronunciationModalProps) {
  const t = UI_COPY[uiLang];
  const [term, setTerm] = useState("");
  const [spokenAs, setSpokenAs] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTerm = term.trim();
    const cleanSpoken = spokenAs.trim();
    if (!cleanTerm || !cleanSpoken) return;
    onAddRule(cleanTerm, cleanSpoken);
    setTerm("");
    setSpokenAs("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pronunciation-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <BookOpen className="w-5 h-5 text-teal-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h2
                id="pronunciation-modal-title"
                className="text-base font-bold text-slate-900 dark:text-zinc-100"
              >
                {t.pronunciationTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                {t.pronunciationSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.customVoiceCancelBtn}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="pron-term-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1"
                >
                  {t.pronunciationTermLabel}
                </label>
                <input
                  id="pron-term-input"
                  type="text"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder={t.pronunciationTermPlaceholder}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                />
              </div>

              <div>
                <label
                  htmlFor="pron-spoken-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1"
                >
                  {t.pronunciationSpokenLabel}
                </label>
                <input
                  id="pron-spoken-input"
                  type="text"
                  value={spokenAs}
                  onChange={(e) => setSpokenAs(e.target.value)}
                  placeholder={t.pronunciationSpokenPlaceholder}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!term.trim() || !spokenAs.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.pronunciationAddBtn}</span>
            </button>
          </form>

          <div className="border-t border-slate-100 dark:border-zinc-800 pt-4">
            {rules.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-400 text-center py-6">
                {t.pronunciationEmpty}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-zinc-800 border border-slate-200 dark:border-zinc-800 rounded-lg overflow-hidden">
                {rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-zinc-950/50"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1 text-xs">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={rule.enabled}
                        onClick={() => onToggleRule(rule.id)}
                        className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer ${
                          rule.enabled
                            ? "bg-teal-700 dark:bg-emerald-600 justify-end"
                            : "bg-slate-300 dark:bg-zinc-700 justify-start"
                        }`}
                      >
                        <span className="w-3 h-3 rounded-full bg-white shadow-xs" />
                      </button>

                      <span
                        className={`font-semibold truncate ${
                          rule.enabled
                            ? "text-slate-900 dark:text-zinc-100"
                            : "text-slate-400 dark:text-zinc-500 line-through"
                        }`}
                      >
                        {rule.term}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0 rtl:rotate-180" />
                      <span
                        className={`truncate ${
                          rule.enabled
                            ? "text-teal-700 dark:text-emerald-400 font-medium"
                            : "text-slate-400 dark:text-zinc-500"
                        }`}
                      >
                        {rule.spokenAs}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteRule(rule.id)}
                      aria-label={t.deleteItem}
                      className="p-1 text-slate-400 hover:text-red-600 dark:text-zinc-500 dark:hover:text-red-400 rounded-md transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
