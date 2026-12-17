"use client";

import { cn } from "@/lib/utils";

type Model = { model: string; uses: string[]; requests: number; refused: number; restingSeconds: number };
export type AiLimitsData = {
  groq: (Model & { limit: number | null; left: number | null; oneBackEveryMinutes: number | null })[];
  cloudflare: { limit: number; used: number; left: number; resetsAt: string; models: (Model & { neurons: number; perRequest: number | null })[] };
};

// Average cost in Cloudflare units until this server has its own numbers for the day
const PER_REPLY = 20;
const PER_PICTURE = 105;

const NAMES: [RegExp, string][] = [
  [/gpt-oss-120b/, "GPT-OSS 120B"], [/gpt-oss-20b/, "GPT-OSS 20B"], [/gemma-4/, "Gemma 4 (Google)"], [/qwen3/, "Qwen 3"],
  [/whisper/, "Whisper"], [/flux-2/, "FLUX.2"], [/flux-1/, "FLUX.1"],
];
const nameOf = (model: string) => NAMES.find(([re]) => re.test(model))?.[1] ?? model;

function Meter({ left, limit, label }: { left: number; limit: number; label: string }) {
  const part = Math.min(1, left / limit);
  return (
    <div className="h-2 overflow-hidden rounded-full bg-muted" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={left}>
      <div className={cn("h-full rounded-full", part > 0.2 ? "bg-primary" : "bg-amber-500")} style={{ width: `${part * 100}%` }} />
    </div>
  );
}

/** "Used up" / "Low", in words as well as colour. */
function State({ left, limit }: { left: number; limit: number }) {
  if (left <= 0) return <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">Used up</span>;
  if (left / limit <= 0.2) return <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">Low</span>;
  return null;
}

function Name({ m }: { m: Model }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-sm font-medium" title={m.model}>{nameOf(m.model)}</p>
      <p className="text-xs text-muted-foreground">{m.uses.join(" · ")}</p>
    </div>
  );
}

const n = (v: number) => v.toLocaleString();

/** What is left of the AI providers' free limits: for the whole site, not per person. */
export function AiLimits({ data, pictures }: { data: AiLimitsData; pictures: boolean }) {
  const cf = data.cloudflare;
  const isPicture = (m: Model) => m.uses.includes("Creating pictures");
  // A handful of answers says little about the next ones: the server's own average counts from 20 on
  const cost = (m: AiLimitsData["cloudflare"]["models"][number] | undefined, usual: number) => (m && m.requests >= 20 && m.perRequest ? m.perRequest : usual);
  const perReply = cost(cf.models.find((m) => !isPicture(m)), PER_REPLY);
  const perPicture = cost(cf.models.find(isPicture), PER_PICTURE);
  return (
    <section className="space-y-3 rounded-lg border bg-background p-4" aria-label="AI limits">
      <div>
        <h3 className="text-sm font-semibold">AI limits, whole site</h3>
        <p className="text-xs text-muted-foreground">What is left of the providers&apos; free plans. When one is used up, only the jobs listed under it are affected.</p>
      </div>

      {pictures && (
        <div className="space-y-3 rounded-lg border p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="text-sm font-medium">Cloudflare <span className="font-normal text-muted-foreground">one daily allowance for both models</span></p>
            <p className="flex items-center gap-2 text-sm tabular-nums"><State left={cf.left} limit={cf.limit} /><span><b>{n(cf.left)}</b> of {n(cf.limit)} units left</span></p>
          </div>
          <Meter left={cf.left} limit={cf.limit} label="Cloudflare units left today" />
          <p className="text-xs text-muted-foreground">
            Enough for about <b className="text-foreground">{n(Math.floor(cf.left / perReply))} replies</b> or <b className="text-foreground">{n(Math.floor(cf.left / perPicture))} pictures</b>.
            {" "}Full again at {new Date(cf.resetsAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}.
          </p>
          <div className="divide-y border-t">
            {cf.models.map((m) => (
              <div key={m.model} className="flex items-center justify-between gap-4 pt-2.5 pb-2.5 last:pb-0">
                <Name m={m} />
                <p className="shrink-0 text-right text-xs tabular-nums text-muted-foreground"><span className="text-sm text-foreground">{n(m.requests)}</span> today<br />{n(m.neurons)} units</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3 rounded-lg border p-3">
        <p className="text-sm font-medium">Groq <span className="font-normal text-muted-foreground">each model has its own limit</span></p>
        <div className="divide-y">
          {data.groq.map((m) => (
            <div key={m.model} className="space-y-2 py-2.5 first:pt-0 last:pb-0">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <Name m={m} />
                <p className="flex shrink-0 items-center gap-2 text-sm tabular-nums">
                  {m.limit !== null && m.left !== null
                    ? <><State left={m.left} limit={m.limit} /><span><b>{n(m.left)}</b> of {n(m.limit)} left</span></>
                    : <span className="text-xs text-muted-foreground">Shown after its next use</span>}
                </p>
              </div>
              {m.limit !== null && m.left !== null && <Meter left={m.left} limit={m.limit} label={`${nameOf(m.model)} requests left`} />}
              {(m.requests > 0 || m.refused > 0 || m.oneBackEveryMinutes !== null) && (
                <p className="text-xs text-muted-foreground">
                  {n(m.requests)} used by this site today{m.refused > 0 && `, ${n(m.refused)} refused`}
                  {m.oneBackEveryMinutes !== null && <>. One request comes back about every {m.oneBackEveryMinutes < 1 ? `${Math.round(m.oneBackEveryMinutes * 60)} seconds` : `${Math.round(m.oneBackEveryMinutes)} minutes`}</>}
                </p>
              )}
              {pictures && m.left === 0 && m.uses.some((u) => u.startsWith("AI chat page")) && <p className="text-xs font-medium">Gemma on Cloudflare is answering the AI chat page until then.</p>}
            </div>
          ))}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">Groq reports its own numbers. Cloudflare doesn&apos;t say what is left, so its number is what this server used since the day began there, 00:00 UTC.</p>
    </section>
  );
}
