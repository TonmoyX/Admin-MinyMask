"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gauge, Globe, Save, Shield, Smartphone, Sparkles, ToggleLeft, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AiLimits, type AiLimitsData } from "@/components/admin/ai-limits";
import { PageHeader, Spinner } from "@/components/admin/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, get, put } from "@/lib/api";
import type { Settings } from "@/lib/types";

function Row({ label, desc, children }: { label: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-b py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="max-w-md">
        <Label className="text-sm font-medium">{label}</Label>
        {desc && <p className="mt-0.5 text-xs text-muted-foreground">{desc}</p>}
      </div>
      <div className="sm:w-72 sm:shrink-0 sm:text-right">{children}</div>
    </div>
  );
}

function Num({ value, onChange, min, max, step = 1 }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number }) {
  return <Input type="number" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} className="sm:ml-auto sm:w-32" />;
}

export default function SettingsPage() {
  const { data } = useQuery({ queryKey: ["admin-settings"], queryFn: () => get<Settings>("/admin/settings") });
  if (!data) return <Spinner className="mx-auto mt-20 size-6" />;
  return <SettingsForm saved={data} />;
}

/** Links people can install from: an .apk, or the app's Play Store page. */
const isApk = (url: string) => /\.apk($|\?)/i.test(url) || /^https:\/\/play\.google\.com\/store\/apps\//i.test(url);
const NO_APP: NonNullable<Settings["app"]> = {
  latestVersionCode: 0, latestVersionName: "", minVersionCode: 0, apkUrl: null, releaseNotes: "", installUrl: null,
  showOnLogin: true, showOnFeed: true, showOnMenu: true, installTitle: "Get the Android app", installText: "Be no one. Anonymous posts and group chats, private AI, messages and calls.",
};
/** Where an iPhone can install from: the App Store or TestFlight. Apple allows nothing else (an .ipa file does nothing). */
const isAppleLink = (url: string) => /^https:\/\/(apps\.apple\.com|testflight\.apple\.com)\//i.test(url);
const NO_IOS: NonNullable<Settings["appIos"]> = {
  latestBuild: 0, latestVersionName: "", minBuild: 0, updateUrl: null, releaseNotes: "", installUrl: null,
  showOnLogin: true, showOnFeed: true, showOnMenu: true, installTitle: "Get the iPhone app", installText: "Be no one. Anonymous posts and group chats, private AI, messages and calls.",
};
const NO_AI: NonNullable<Settings["ai"]> = {
  enabled: true, perDay: 20, imagesEnabled: true, maxImagesPerMessage: 4, voiceEnabled: true, anonCheckEnabled: true,
  chatModel: "openai/gpt-oss-120b", visionModel: "qwen/qwen3.8-27b", maxReplyTokens: 1500,
  webSearchEnabled: true, imageCreateEnabled: true, imagesPerDay: 5, imageModel: "@cf/black-forest-labs/flux-2-klein-4b",
  autoReplyEnabled: true, autoReplyWaitSeconds: 60, autoRepliesPerDay: 30,
};
type AiStats = {
  provider: "groq" | "demo" | null;
  /** The server has a Cloudflare Workers AI token (missing on older APIs) */
  pictures?: boolean;
  today: { requests: number; users: number; capped: number; pictures?: number };
  last7Days: { day: string; requests: number; users: number }[];
  saved: { chats: number; messages: number; owners: number };
  /** Missing on older APIs, null without a Groq key */
  limits?: AiLimitsData | null;
};

/** Usage at a glance — counts only; nobody's chat text or pictures are ever shown. */
function AiUsage() {
  const { data } = useQuery({ queryKey: ["admin-ai-stats"], queryFn: () => get<AiStats>("/admin/ai/stats"), refetchInterval: 60_000 });
  if (!data) return <div className="py-6"><Spinner className="mx-auto size-5" /></div>;
  const max = Math.max(1, ...data.last7Days.map((d) => d.requests));
  return (
    <div className="space-y-4 border-b py-4">
      {data.provider !== "groq" && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
          {data.provider === "demo"
            ? "No GROQ_API_KEY on the server — the AI gives demo replies (development only)."
            : "No GROQ_API_KEY on the server — the AI is off for everyone until it's added in the server environment."}
        </p>
      )}
      {data.provider === "groq" && data.pictures === false && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
          No CLOUDFLARE_AI_API_TOKEN on the server, so creating pictures is off until it&apos;s added in the server environment.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ["Requests today", data.today.requests],
          ["People using AI today", data.today.users],
          ["Hit today's limit", data.today.capped],
          ["Pictures made today", data.today.pictures ?? 0],
          ["Saved chats", data.saved.chats],
        ].map(([label, n]) => (
          <div key={label} className="rounded-lg border bg-background px-3 py-2.5">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-xl font-bold tabular-nums">{Number(n).toLocaleString()}</p>
          </div>
        ))}
      </div>
      {data.limits && <AiLimits data={data.limits} pictures={data.pictures !== false} />}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Requests, last 7 days</p>
        <div className="flex h-24 items-end gap-2">
          {data.last7Days.map((d) => (
            <div key={d.day} className="flex flex-1 flex-col items-center gap-1" title={`${d.day}: ${d.requests} requests by ${d.users} people`}>
              <span className="text-[10px] tabular-nums text-muted-foreground">{d.requests}</span>
              <div className="w-full rounded-t bg-primary/70" style={{ height: `${Math.max(2, (d.requests / max) * 64)}px` }} />
              <span className="text-[10px] text-muted-foreground">{new Date(d.day).toLocaleDateString(undefined, { weekday: "short" })}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{data.saved.messages.toLocaleString()} messages in {data.saved.chats.toLocaleString()} chats from {data.saved.owners.toLocaleString()} people. Chat text and pictures are private to each person and are not visible here.</p>
    </div>
  );
}

function SettingsForm({ saved }: { saved: Settings }) {
  const qc = useQueryClient();
  const [s, setS] = useState<Settings>(() => ({ ...structuredClone(saved), app: { ...NO_APP, ...saved.app }, appIos: { ...NO_IOS, ...saved.appIos }, ai: { ...NO_AI, ...saved.ai } }));
  const [word, setWord] = useState("");

  const save = useMutation({
    mutationFn: (patch: Partial<Settings>) => put<Settings>("/admin/settings", patch),
    onSuccess: (next) => { qc.setQueryData(["admin-settings"], next); toast.success("Saved. Changes are live on the site."); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const set = <K extends keyof Settings>(section: K, patch: Partial<Settings[K]>) => setS({ ...s, [section]: { ...s[section], ...patch } });
  const dirty = (k: keyof Settings) => JSON.stringify(s[k]) !== JSON.stringify(saved[k]);
  const saveBar = (k: keyof Settings) => (
    <div className="flex justify-end pt-4">
      <Button onClick={() => save.mutate({ [k]: s[k] } as Partial<Settings>)} disabled={!dirty(k) || save.isPending}>
        {save.isPending ? <Spinner /> : <Save />} Save {k === "appIos" ? "iPhone app" : k}
      </Button>
    </div>
  );

  return (
    <>
      <PageHeader title="Site settings" desc="Full control over the public site. Saved changes are pushed to every open browser instantly." />
      <Tabs defaultValue="site">
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="site"><Globe /> Branding</TabsTrigger>
          <TabsTrigger value="features"><ToggleLeft /> Features</TabsTrigger>
          <TabsTrigger value="limits"><Gauge /> Limits</TabsTrigger>
          <TabsTrigger value="moderation"><Shield /> Moderation</TabsTrigger>
          <TabsTrigger value="ai"><Sparkles /> AI</TabsTrigger>
          <TabsTrigger value="app"><Smartphone /> Android app</TabsTrigger>
          <TabsTrigger value="appIos"><Smartphone /> iPhone app</TabsTrigger>
        </TabsList>

        <TabsContent value="site" className="rounded-xl border bg-card px-5 py-2">
          <Row label="Site name"><Input value={s.site.name} maxLength={40} onChange={(e) => set("site", { name: e.target.value })} /></Row>
          <Row label="Tagline" desc="Hero headline on the landing page."><Input value={s.site.tagline} maxLength={120} onChange={(e) => set("site", { tagline: e.target.value })} /></Row>
          <Row label="Description" desc="Landing page intro and SEO description."><Textarea value={s.site.description} maxLength={400} onChange={(e) => set("site", { description: e.target.value })} /></Row>
          <Row label="Footer text"><Input value={s.site.footerText} maxLength={200} onChange={(e) => set("site", { footerText: e.target.value })} /></Row>
          <Row label="Announcement banner" desc="Shown at the top of every page.">
            <div className="flex items-center gap-2 sm:justify-end">
              <Switch checked={s.site.announcement.enabled} onCheckedChange={(v) => set("site", { announcement: { ...s.site.announcement, enabled: v } })} />
              <span className="text-sm">{s.site.announcement.enabled ? "Visible" : "Hidden"}</span>
            </div>
          </Row>
          <Row label="Announcement text"><Textarea value={s.site.announcement.text} maxLength={280} onChange={(e) => set("site", { announcement: { ...s.site.announcement, text: e.target.value } })} /></Row>
          <Row label="Announcement style">
            <Select value={s.site.announcement.variant} onValueChange={(v) => set("site", { announcement: { ...s.site.announcement, variant: v as Settings["site"]["announcement"]["variant"] } })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="info">Info (violet)</SelectItem>
                <SelectItem value="success">Success (green)</SelectItem>
                <SelectItem value="warning">Warning (amber)</SelectItem>
                <SelectItem value="danger">Danger (red)</SelectItem>
              </SelectContent>
            </Select>
          </Row>
          <Row label="Announcement link" desc="Optional https:// URL."><Input value={s.site.announcement.link ?? ""} placeholder="https://…" onChange={(e) => set("site", { announcement: { ...s.site.announcement, link: e.target.value || null } })} /></Row>
          {saveBar("site")}
        </TabsContent>

        <TabsContent value="features" className="rounded-xl border bg-card px-5 py-2">
          {([
            ["registrationEnabled", "Open registration", "Allow new accounts to sign up."],
            ["anonymousPostingEnabled", "Anonymous posts and comments", "Turn the anonymous mode on or off platform-wide."],
            ["commentsEnabled", "Comments", "Allow commenting and replies."],
            ["mediaUploadsEnabled", "Media uploads", "Allow image/video uploads (Cloudflare R2)."],
            ["messagingEnabled", "Direct messages", "Allow members to send private messages and create group chats."],
            ["videoUploadsEnabled", "Video uploads", "Allow video attachments on posts."],
            ["voicePostsEnabled", "Voice posts", "Members can record a voice note (up to 5 minutes) into a post, with their name or anonymously. Needs Media uploads on. Turning this off stops new ones; voice posts already published stay."],
            ["requireEmailVerification", "Require verified email", "Members must verify their email before posting or commenting."],
            ["maintenanceMode", "Maintenance mode", "Non-staff see a maintenance page and cannot post."],
          ] as const).map(([k, label, desc]) => (
            <Row key={k} label={label} desc={desc}>
              <Switch checked={s.features[k]} onCheckedChange={(v) => set("features", { [k]: v } as Partial<Settings["features"]>)} />
            </Row>
          ))}
          <Row label="Maintenance message"><Textarea value={s.features.maintenanceMessage} maxLength={400} onChange={(e) => set("features", { maintenanceMessage: e.target.value })} /></Row>
          {saveBar("features")}
        </TabsContent>

        <TabsContent value="limits" className="rounded-xl border bg-card px-5 py-2">
          <Row label="Max friends per account" desc="Nobody can have more friends than this. Sending or accepting a request past the limit is blocked."><Num value={s.limits.maxFriends} min={1} max={100000} onChange={(n) => set("limits", { maxFriends: n })} /></Row>
          <Row label="Max post length" desc="Characters."><Num value={s.limits.maxPostLength} min={50} max={5000} onChange={(n) => set("limits", { maxPostLength: n })} /></Row>
          <Row label="Max comment length"><Num value={s.limits.maxCommentLength} min={20} max={500} onChange={(n) => set("limits", { maxCommentLength: n })} /></Row>
          <Row label="Attachments per post"><Num value={s.limits.maxMediaPerPost} min={0} max={10} onChange={(n) => set("limits", { maxMediaPerPost: n })} /></Row>
          <Row label="Max image size (MB)"><Num value={s.limits.maxImageMb} min={1} max={50} onChange={(n) => set("limits", { maxImageMb: n })} /></Row>
          <Row label="Max video size (MB)"><Num value={s.limits.maxVideoMb} min={1} max={500} onChange={(n) => set("limits", { maxVideoMb: n })} /></Row>
          <Row label="Anonymous account-age gate (hours)" desc="New accounts must wait this long before posting or commenting anonymously. 0 disables."><Num value={s.limits.anonAccountAgeHours} min={0} max={720} onChange={(n) => set("limits", { anonAccountAgeHours: n })} /></Row>
          <Row label="Global requests / 15 min / IP"><Num value={s.limits.globalRequestsPer15Min} min={20} max={10000} onChange={(n) => set("limits", { globalRequestsPer15Min: n })} /></Row>
          <Row label="Posts / hour / user"><Num value={s.limits.postsPerHour} min={1} max={500} onChange={(n) => set("limits", { postsPerHour: n })} /></Row>
          <Row label="Anonymous posts / hour / user" desc="Kept stricter than identity posting."><Num value={s.limits.anonPostsPerHour} min={1} max={500} onChange={(n) => set("limits", { anonPostsPerHour: n })} /></Row>
          <Row label="Messages / minute / user" desc="Direct-message send rate limit."><Num value={s.limits.messagesPerMinute} min={1} max={600} onChange={(n) => set("limits", { messagesPerMinute: n })} /></Row>
          <Row label="Comments / hour / user"><Num value={s.limits.commentsPerHour} min={1} max={1000} onChange={(n) => set("limits", { commentsPerHour: n })} /></Row>
          {saveBar("limits")}
        </TabsContent>

        <TabsContent value="moderation" className="rounded-xl border bg-card px-5 py-2">
          <Row label="Banned words" desc="Posts containing these get flagged as spam:keyword.">
            <div className="space-y-2">
              <form onSubmit={(e) => { e.preventDefault(); const w = word.trim().toLowerCase(); if (w && !s.moderation.bannedWords.includes(w)) set("moderation", { bannedWords: [...s.moderation.bannedWords, w] }); setWord(""); }} className="flex gap-2">
                <Input value={word} onChange={(e) => setWord(e.target.value)} placeholder="Add word…" />
                <Button type="submit" variant="outline">Add</Button>
              </form>
              <div className="flex flex-wrap gap-1.5 sm:justify-end">
                {s.moderation.bannedWords.map((w) => (
                  <span key={w} className="inline-flex items-center gap-1 rounded-md bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
                    {w}
                    <button onClick={() => set("moderation", { bannedWords: s.moderation.bannedWords.filter((x) => x !== w) })} aria-label={`Remove ${w}`}><X className="size-3" /></button>
                  </span>
                ))}
              </div>
            </div>
          </Row>
          <Row label="Auto-hide threshold" desc="Hide a post automatically after this many reports. 0 disables."><Num value={s.moderation.autoHideReportThreshold} min={0} max={1000} onChange={(n) => set("moderation", { autoHideReportThreshold: n })} /></Row>
          <Row label="Duplicate window (minutes)" desc="Identical content is rejected within this window."><Num value={s.moderation.duplicateWindowMinutes} min={0} max={1440} onChange={(n) => set("moderation", { duplicateWindowMinutes: n })} /></Row>
          <Row label="Similarity threshold" desc="0.5–1.0. Posts at least this similar to a recent one get flagged."><Num value={s.moderation.similarityThreshold} min={0.5} max={1} step={0.01} onChange={(n) => set("moderation", { similarityThreshold: n })} /></Row>
          <Row label="Require 2FA for identity lookups" desc="Strongly recommended. Admins must enter a fresh authenticator code per lookup.">
            <Switch checked={s.moderation.requireMfaForIdentityLookup} onCheckedChange={(v) => set("moderation", { requireMfaForIdentityLookup: v })} />
          </Row>
          {saveBar("moderation")}
        </TabsContent>

        <TabsContent value="ai" className="rounded-xl border bg-card px-5 py-2">
          {(() => {
            const ai = s.ai ?? NO_AI;
            const setAi = (patch: Partial<typeof ai>) => set("ai", patch);
            return (
              <>
                <AiUsage />
                <Row label="AI assistant" desc="Master switch for MinyMask AI (chat and every AI tool below) on the website and the app.">
                  <Switch checked={ai.enabled} onCheckedChange={(v) => setAi({ enabled: v })} />
                </Row>
                <Row label="Requests per person per day" desc="Each chat message and each anonymity check uses one. 0 stops new requests for everyone."><Num value={ai.perDay} min={0} max={1000} onChange={(n) => setAi({ perDay: n })} /></Row>
                <Row label="Pictures in chat" desc="Let people attach pictures for the AI to look at.">
                  <Switch checked={ai.imagesEnabled} onCheckedChange={(v) => setAi({ imagesEnabled: v })} />
                </Row>
                <Row label="Pictures per message"><Num value={ai.maxImagesPerMessage} min={1} max={4} onChange={(n) => setAi({ maxImagesPerMessage: n })} /></Row>
                <Row label="Web search" desc="The AI looks things up when a question needs current facts, and people get a Search button. Uses the Groq key.">
                  <Switch checked={ai.webSearchEnabled} onCheckedChange={(v) => setAi({ webSearchEnabled: v })} />
                </Row>
                <Row label="Create pictures" desc="The AI makes pictures from a description. Sexual, hateful, fake-document and real-person pictures are refused.">
                  <Switch checked={ai.imageCreateEnabled} onCheckedChange={(v) => setAi({ imageCreateEnabled: v })} />
                </Row>
                <Row label="Pictures made per person per day" desc="Each one also uses a normal AI request. Cloudflare's free plan covers roughly 95 pictures a day for the whole site."><Num value={ai.imagesPerDay} min={0} max={200} onChange={(n) => setAi({ imagesPerDay: n })} /></Row>
                <Row label="Voice input" desc="Speak instead of typing (speech is turned into text, not stored). Capped at 60 recordings an hour per person.">
                  <Switch checked={ai.voiceEnabled} onCheckedChange={(v) => setAi({ voiceEnabled: v })} />
                </Row>
                <Row label="Anonymity check" desc="“Could this reveal who you are?” button on anonymous drafts.">
                  <Switch checked={ai.anonCheckEnabled} onCheckedChange={(v) => setAi({ anonCheckEnabled: v })} />
                </Row>
                <Row label="AI reply when away" desc="People can let the AI answer their one-to-one chats while they aren't using MinyMask. Off for everyone until they turn it on; messages carry a small ✨ (“AI reply”).">
                  <Switch checked={ai.autoReplyEnabled} onCheckedChange={(v) => setAi({ autoReplyEnabled: v })} />
                </Row>
                <Row label="Wait before an AI reply (seconds)" desc="Gives the person time to answer first."><Num value={ai.autoReplyWaitSeconds} min={10} max={1800} step={10} onChange={(n) => setAi({ autoReplyWaitSeconds: n })} /></Row>
                <Row label="AI replies per person per day" desc="Over all their chats. Written by Gemma on Cloudflare; the free plan covers roughly 500 a day for the whole site, shared with pictures and the AI chat page."><Num value={ai.autoRepliesPerDay} min={0} max={500} onChange={(n) => setAi({ autoRepliesPerDay: n })} /></Row>
                <Row label="Chat model" desc="Groq model id for the AI chat page and anonymity checks. Gemma on Cloudflare takes over while it's used up."><Input value={ai.chatModel} maxLength={80} onChange={(e) => setAi({ chatModel: e.target.value })} /></Row>
                <Row label="Picture reader" desc="Groq vision model that reads attached pictures."><Input value={ai.visionModel} maxLength={80} onChange={(e) => setAi({ visionModel: e.target.value })} /></Row>
                <Row label="Picture maker" desc="Cloudflare Workers AI model id that creates pictures."><Input value={ai.imageModel} maxLength={80} onChange={(e) => setAi({ imageModel: e.target.value })} /></Row>
                <Row label="Max reply length (tokens)" desc="Longer replies use more of the provider's free quota."><Num value={ai.maxReplyTokens} min={200} max={8000} step={100} onChange={(n) => setAi({ maxReplyTokens: n })} /></Row>
                {saveBar("ai")}
              </>
            );
          })()}
        </TabsContent>

        <TabsContent value="app" className="rounded-xl border bg-card px-5 py-2">
          {(() => {
            const app = s.app ?? NO_APP;
            const setApp = (patch: Partial<typeof app>) => set("app", patch);
            return (
              <>
                <h3 className="pt-5 text-sm font-semibold">App update: people who already have the app</h3>
                <p className="border-b pt-1 pb-4 text-sm text-muted-foreground">
                  For people who installed the app from an APK: set the new <b>version code</b> and a link, either the <b>.apk</b> (Expo build
                  page) or the app&apos;s <b>Play Store page</b>. Older builds get an &quot;Update available&quot; prompt that opens it. People who
                  installed from Google Play are updated by Google and never see this. Small fixes reach everyone automatically (over-the-air).
                </p>
                <Row label="Latest version code" desc="The build number of the new version (Expo build page → Version code). 0 = nothing published."><Num value={app.latestVersionCode} min={0} max={1000000} onChange={(n) => setApp({ latestVersionCode: n })} /></Row>
                <Row label="Version name" desc="Shown to people, e.g. 1.0.5."><Input value={app.latestVersionName} maxLength={20} placeholder="1.0.0" onChange={(e) => setApp({ latestVersionName: e.target.value })} /></Row>
                <Row label="Update link" desc="What “Update” opens: a direct https:// link to the .apk (Expo build page → Application archive) or the Play Store page."><Input value={app.apkUrl ?? ""} placeholder="https://expo.dev/artifacts/eas/….apk" onChange={(e) => setApp({ apkUrl: e.target.value.trim() || null })} /></Row>
                {app.apkUrl && !isApk(app.apkUrl) && (
                  <p className="my-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
                    This link is neither an .apk file nor a Play Store page, so people can&apos;t update from it.
                  </p>
                )}
                <Row label="What's new" desc="Shown in the update prompt."><Textarea value={app.releaseNotes} maxLength={1000} onChange={(e) => setApp({ releaseNotes: e.target.value })} /></Row>
                <Row label="Force update below version code" desc="Builds older than this must update before they can use the app (for breaking changes). 0 = never force."><Num value={app.minVersionCode} min={0} max={1000000} onChange={(n) => setApp({ minVersionCode: n })} /></Row>
                <h3 className="pt-8 text-sm font-semibold">Website install: new people</h3>
                <p className="border-b pt-1 pb-4 text-sm text-muted-foreground">The &quot;Get the Android app&quot; card on the website.</p>
                <Row label="Install link" desc="What the card opens: the .apk or the Play Store page. Leave empty to use the update link above."><Input value={app.installUrl ?? ""} placeholder={app.apkUrl ?? "https://….apk"} onChange={(e) => setApp({ installUrl: e.target.value.trim() || null })} /></Row>
                {app.installUrl && !isApk(app.installUrl) && (
                  <p className="my-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
                    This link opens a page. People will have to find the download there; a direct link ending in .apk downloads right away.
                  </p>
                )}
                {!app.installUrl && !app.apkUrl && <p className="border-b py-4 text-sm text-muted-foreground">No link yet, so the card is hidden.</p>}
                <Row label="Show on the log-in page" desc="Under “Create new account”."><Switch checked={app.showOnLogin} onCheckedChange={(v) => setApp({ showOnLogin: v })} /></Row>
                <Row label="Show beside the feed" desc="Left side, under the feed filter (computers and large tablets)."><Switch checked={app.showOnFeed} onCheckedChange={(v) => setApp({ showOnFeed: v })} /></Row>
                <Row label="Show in the phone menu" desc="Opens from the profile icon in the bottom bar, under the profile card."><Switch checked={app.showOnMenu} onCheckedChange={(v) => setApp({ showOnMenu: v })} /></Row>
                <Row label="Card title"><Input value={app.installTitle} maxLength={40} placeholder="Get the Android app" onChange={(e) => setApp({ installTitle: e.target.value })} /></Row>
                <Row label="Card text" desc="One short line under the title. Optional."><Input value={app.installText} maxLength={120} onChange={(e) => setApp({ installText: e.target.value })} /></Row>
                {saveBar("app")}
              </>
            );
          })()}
        </TabsContent>

        <TabsContent value="appIos" className="rounded-xl border bg-card px-5 py-2">
          {(() => {
            if (!saved.appIos) return <p className="py-6 text-sm text-muted-foreground">The server has to be updated first.</p>;
            const app = s.appIos ?? NO_IOS;
            const setApp = (patch: Partial<typeof app>) => set("appIos", patch);
            const wrongLink = (
              <p className="my-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
                iPhones can only install from the App Store (apps.apple.com) or TestFlight (testflight.apple.com). This link won&apos;t work for people.
              </p>
            );
            return (
              <>
                <h3 className="pt-5 text-sm font-semibold">App update: people who already have the app</h3>
                <p className="border-b pt-1 pb-4 text-sm text-muted-foreground">
                  Set the new <b>build number</b> and the app&apos;s <b>App Store</b> or <b>TestFlight</b> page. Older builds get an
                  &quot;Update available&quot; prompt that opens it. Do this only once Apple has released the build: before that, people
                  find nothing new there. Small fixes reach everyone automatically (over-the-air).
                </p>
                <Row label="Latest build number" desc="The build number of the new version (Expo build page → Build number). 0 = nothing published."><Num value={app.latestBuild} min={0} max={1000000} onChange={(n) => setApp({ latestBuild: n })} /></Row>
                <Row label="Version name" desc="Shown to people, e.g. 1.0.5."><Input value={app.latestVersionName} maxLength={20} placeholder="1.0.0" onChange={(e) => setApp({ latestVersionName: e.target.value })} /></Row>
                <Row label="Update link" desc="What “Update” opens: the App Store or TestFlight page."><Input value={app.updateUrl ?? ""} placeholder="https://apps.apple.com/app/id…" onChange={(e) => setApp({ updateUrl: e.target.value.trim() || null })} /></Row>
                {app.updateUrl && !isAppleLink(app.updateUrl) && wrongLink}
                <Row label="What's new" desc="Shown in the update prompt."><Textarea value={app.releaseNotes} maxLength={1000} onChange={(e) => setApp({ releaseNotes: e.target.value })} /></Row>
                <Row label="Force update below build number" desc="Builds older than this must update before they can use the app (for breaking changes). 0 = never force."><Num value={app.minBuild} min={0} max={1000000} onChange={(n) => setApp({ minBuild: n })} /></Row>
                <h3 className="pt-8 text-sm font-semibold">Website install: new people</h3>
                <p className="border-b pt-1 pb-4 text-sm text-muted-foreground">The &quot;Get the iPhone app&quot; card on the website, next to the Android one.</p>
                <Row label="Install link" desc="What the card opens: the App Store page or a TestFlight invitation. Leave empty to use the update link above."><Input value={app.installUrl ?? ""} placeholder={app.updateUrl ?? "https://testflight.apple.com/join/…"} onChange={(e) => setApp({ installUrl: e.target.value.trim() || null })} /></Row>
                {app.installUrl && !isAppleLink(app.installUrl) && wrongLink}
                {!app.installUrl && !app.updateUrl && <p className="border-b py-4 text-sm text-muted-foreground">No link yet, so the card is hidden.</p>}
                <Row label="Show on the log-in page" desc="Under “Create new account”."><Switch checked={app.showOnLogin} onCheckedChange={(v) => setApp({ showOnLogin: v })} /></Row>
                <Row label="Show beside the feed" desc="Left side, under the feed filter (computers and large tablets)."><Switch checked={app.showOnFeed} onCheckedChange={(v) => setApp({ showOnFeed: v })} /></Row>
                <Row label="Show in the phone menu" desc="Opens from the profile icon in the bottom bar, under the profile card."><Switch checked={app.showOnMenu} onCheckedChange={(v) => setApp({ showOnMenu: v })} /></Row>
                <Row label="Card title"><Input value={app.installTitle} maxLength={40} placeholder="Get the iPhone app" onChange={(e) => setApp({ installTitle: e.target.value })} /></Row>
                <Row label="Card text" desc="One short line under the title. Optional."><Input value={app.installText} maxLength={120} onChange={(e) => setApp({ installText: e.target.value })} /></Row>
                {saveBar("appIos")}
              </>
            );
          })()}
        </TabsContent>
      </Tabs>
    </>
  );
}
