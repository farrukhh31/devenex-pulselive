import { useId, useState } from "react";
import type { PollType } from "@/lib/types/poll";
import { POLL_RULES, validatePollDraft } from "@/lib/validation/poll-validation";
import { Button, Card } from "@/components/ui";

export interface NewPollInput {
  type: PollType;
  question: string;
  optionLabels: string[];
  ratingMin?: number;
  ratingMax?: number;
}

interface CreatePollProps {
  onAddPoll: (draft: NewPollInput) => void;
  disabled?: boolean;
}

const TYPE_LABELS: Record<PollType, string> = {
  single_choice: "Single choice",
  multiple_choice: "Multiple choice",
  rating: "Rating",
};

const inputClass =
  "w-full bg-ink-raised border border-border-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink-fg placeholder:text-ink-fg-muted/70 focus:outline-none focus:ring-2 focus:ring-signal/60 focus:border-signal/60 disabled:opacity-50";

// Presentational + self-validating: it owns the draft form state, but
// only ever hands a *valid* draft back up to the parent via onAddPoll.
// The parent (HostSetup) decides what happens next (add to the queue).
export function CreatePoll({ onAddPoll, disabled }: CreatePollProps) {
  const formId = useId();
  const [type, setType] = useState<PollType>("single_choice");
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [ratingMin, setRatingMin] = useState(1);
  const [ratingMax, setRatingMax] = useState(5);
  const [errors, setErrors] = useState<string[]>([]);

  const updateOption = (index: number, value: string) => {
    setOptions((prev) => prev.map((o, i) => (i === index ? value : o)));
  };

  const addOptionRow = () => {
    if (options.length >= POLL_RULES.maxOptions) return;
    setOptions((prev) => [...prev, ""]);
  };

  const removeOptionRow = (index: number) => {
    if (options.length <= POLL_RULES.minOptions) return;
    setOptions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const draft: NewPollInput = {
      type,
      question,
      optionLabels: options,
      ratingMin: type === "rating" ? ratingMin : undefined,
      ratingMax: type === "rating" ? ratingMax : undefined,
    };

    const result = validatePollDraft(draft);
    if (!result.valid) {
      setErrors(result.errors);
      return;
    }

    setErrors([]);
    onAddPoll(draft);
    setQuestion("");
    setOptions(["", ""]);
    setRatingMin(1);
    setRatingMax(5);
  };

  return (
    <Card className="p-6 max-w-xl mx-auto">
      <form onSubmit={handleSubmit} aria-label="Create a new poll" className="flex flex-col gap-4">
        <h2 className="font-display text-base font-semibold">Add a poll</h2>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${formId}-type`} className="text-xs text-ink-fg-muted">
            Poll type
          </label>
          <select
            id={`${formId}-type`}
            value={type}
            onChange={(e) => setType(e.target.value as PollType)}
            disabled={disabled}
            className={inputClass}
          >
            {(Object.keys(TYPE_LABELS) as PollType[]).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${formId}-question`} className="text-xs text-ink-fg-muted">
            Question
          </label>
          <input
            id={`${formId}-question`}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="What should we ask?"
            maxLength={POLL_RULES.maxQuestionLength}
            disabled={disabled}
            className={inputClass}
          />
        </div>

        {type === "rating" ? (
          <div className="flex gap-4">
            <div className="flex flex-col gap-1.5 flex-1">
              <label htmlFor={`${formId}-min`} className="text-xs text-ink-fg-muted">
                Lowest value
              </label>
              <input
                id={`${formId}-min`}
                type="number"
                value={ratingMin}
                min={POLL_RULES.minRatingBound}
                max={POLL_RULES.maxRatingBound}
                onChange={(e) => setRatingMin(Number(e.target.value))}
                disabled={disabled}
                className={inputClass}
              />
            </div>
            <div className="flex flex-col gap-1.5 flex-1">
              <label htmlFor={`${formId}-max`} className="text-xs text-ink-fg-muted">
                Highest value
              </label>
              <input
                id={`${formId}-max`}
                type="number"
                value={ratingMax}
                min={POLL_RULES.minRatingBound}
                max={POLL_RULES.maxRatingBound}
                onChange={(e) => setRatingMax(Number(e.target.value))}
                disabled={disabled}
                className={inputClass}
              />
            </div>
          </div>
        ) : (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-xs text-ink-fg-muted mb-1">Options</legend>
            {options.map((option, i) => (
              <div key={i} className="flex gap-2 items-center">
                <label htmlFor={`${formId}-option-${i}`} className="sr-only">
                  Option {i + 1}
                </label>
                <input
                  id={`${formId}-option-${i}`}
                  value={option}
                  onChange={(e) => updateOption(i, e.target.value)}
                  placeholder={`Option ${i + 1}`}
                  maxLength={POLL_RULES.maxOptionLength}
                  disabled={disabled}
                  className={`${inputClass} flex-1`}
                />
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => removeOptionRow(i)}
                  disabled={disabled || options.length <= POLL_RULES.minOptions}
                  aria-label={`Remove option ${i + 1}`}
                  className="px-3 py-2 text-xs"
                >
                  Remove
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              onClick={addOptionRow}
              disabled={disabled || options.length >= POLL_RULES.maxOptions}
              className="self-start px-4 py-2 text-xs"
            >
              Add option
            </Button>
          </fieldset>
        )}

        {errors.length > 0 && (
          <ul role="alert" className="text-sm text-alert flex flex-col gap-0.5">
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        )}

        <Button type="submit" disabled={disabled} className="self-start">
          Add poll to queue
        </Button>
      </form>
    </Card>
  );
}
