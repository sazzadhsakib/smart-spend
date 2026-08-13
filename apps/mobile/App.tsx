// @impl CAP-6
//
// The first screen this app gets is not the ledger — it is the bench that
// proves the local capture path meets its budget.
//
// M1's whole sequencing rests on one number: CAP-6 requires p95 under 150 ms
// from "user let go" to "we told them it's saved", with no network on the path.
// That number cannot be measured on a laptop; it has to come off a real phone,
// and preferably the 2 GB Android one this product is designed for. So the
// first build is a thing you can hold and read a number from, before any UI
// exists to make the number look good.
//
// Delete this screen once the figure is recorded and the ledger is built.

import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";

import { theme } from "./src/theme/tokens";
import { commitCapture, migrate, outbox, sweepOrphans } from "./src/capture/localStore";
import { createFiles, listCaptureFiles, openDb } from "./src/capture/runtime";
import type { Db, Files } from "./src/capture/localStore";

/** Roughly the size of a 4-second m4a — the shape of a real voice capture. */
const SAMPLE_BYTES = 34_000;
const RUNS = 50;

type Stats = { p50: number; p95: number; max: number; n: number };

function percentile(sorted: number[], p: number): number {
  const i = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, i)];
}

export default function App() {
  const [db, setDb] = useState<Db | null>(null);
  const [files] = useState<Files>(() => createFiles());
  const [log, setLog] = useState<string[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [busy, setBusy] = useState(false);

  const say = useCallback((s: string) => setLog((l) => [s, ...l].slice(0, 12)), []);

  useEffect(() => {
    (async () => {
      const d = await openDb();
      await migrate(d);
      setDb(d);
      // CAP-10 runs on every launch, before anything else touches the ledger.
      const report = await sweepOrphans(d, files, listCaptureFiles);
      say(`swept: ${report.orphanedFilesDeleted} orphan file(s), ${report.rowsMissingMedia} row(s) failed`);
      say(`queued: ${(await outbox(d)).length}`);
    })().catch((e) => say(`init failed: ${String(e)}`));
  }, [files, say]);

  const bench = useCallback(async () => {
    if (!db) return;
    setBusy(true);
    const timings: number[] = [];
    try {
      for (let i = 0; i < RUNS; i++) {
        const bytes = new Uint8Array(SAMPLE_BYTES);
        // Incompressible, so the filesystem cannot flatter us.
        for (let j = 0; j < bytes.length; j += 97) bytes[j] = (i * 31 + j) & 0xff;
        const t0 = performance.now();
        await commitCapture(db, files, {
          kind: "audio",
          media: { bytes, extension: "m4a", mimeType: "audio/m4a" },
          capturedAt: Date.now(),
          localDate: new Date().toISOString().slice(0, 10),
        });
        timings.push(performance.now() - t0);
      }
      const sorted = [...timings].sort((a, b) => a - b);
      setStats({ p50: percentile(sorted, 50), p95: percentile(sorted, 95), max: sorted[sorted.length - 1], n: RUNS });
      say(`bench done, ${(await outbox(db, 1000)).length} queued`);
    } catch (e) {
      say(`bench failed: ${String(e)}`);
    } finally {
      setBusy(false);
    }
  }, [db, files, say]);

  const pass = stats ? stats.p95 <= 150 : null;

  return (
    <View style={s.root}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={s.body}>
        <Text style={s.eyebrow}>CAP-6 · LOCAL COMMIT</Text>
        <Text style={s.title}>Does a capture land in 150 ms?</Text>
        <Text style={s.body_}>
          Writes {RUNS} captures of {(SAMPLE_BYTES / 1000).toFixed(0)} kB straight to disk and SQLite.
          No network is on this path, and none may ever be.
        </Text>

        {stats && (
          <View style={s.card}>
            <Text style={[s.stat, pass ? s.ok : s.bad]}>{stats.p95.toFixed(1)} ms</Text>
            <Text style={s.statLabel}>p95 over {stats.n} runs · budget 150 ms</Text>
            <Text style={s.sub}>p50 {stats.p50.toFixed(1)} ms · slowest {stats.max.toFixed(1)} ms</Text>
            <Text style={[s.verdict, pass ? s.ok : s.bad]}>
              {pass ? "within budget" : "OVER BUDGET — do not build on this yet"}
            </Text>
          </View>
        )}

        <Pressable style={[s.btn, busy && s.btnBusy]} onPress={bench} disabled={busy || !db}>
          <Text style={s.btnText}>{busy ? "measuring…" : db ? "Run the bench" : "opening database…"}</Text>
        </Pressable>

        {log.map((l, i) => <Text key={i} style={s.log}>{l}</Text>)}
      </ScrollView>
    </View>
  );
}

// Every value here comes from design/tokens.json via the generated theme.
// A literal colour or size in this file would be a bug (DESIGN.md §1).
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.surface[0] },
  body: { padding: theme.space[6], paddingTop: theme.space[16], gap: theme.space[4] },
  eyebrow: {
    fontSize: theme.type.overline.size, fontWeight: "600", letterSpacing: 1.4,
    color: theme.text.subtle,
  },
  title: {
    fontSize: theme.type.titleLg.size, lineHeight: theme.type.titleLg.line,
    fontWeight: "600", color: theme.text.primary,
  },
  body_: {
    fontSize: theme.type.body.size, lineHeight: theme.type.body.line, color: theme.text.muted,
  },
  card: {
    backgroundColor: theme.surface[1], borderRadius: theme.radius.lg,
    padding: theme.space[6], gap: theme.space[2], marginTop: theme.space[2],
  },
  stat: {
    fontSize: theme.type.displayBalance.size, lineHeight: theme.type.displayBalance.line,
    fontWeight: "600", fontVariant: ["tabular-nums"],
  },
  statLabel: { fontSize: theme.type.caption.size, color: theme.text.subtle },
  sub: { fontSize: theme.type.caption.size, color: theme.text.subtle },
  verdict: { fontSize: theme.type.label.size, fontWeight: "600", marginTop: theme.space[2] },
  ok: { color: theme.brand.positive },
  bad: { color: theme.brand.destructive },
  btn: {
    minHeight: theme.size.touchTarget, borderRadius: theme.radius.md,
    backgroundColor: theme.brand.accent, alignItems: "center", justifyContent: "center",
    marginTop: theme.space[4],
  },
  btnBusy: { opacity: 0.5 },
  btnText: { fontSize: theme.type.label.size, fontWeight: "600", color: theme.text.onAccent },
  log: { fontSize: theme.type.caption.size, color: theme.text.subtle, fontFamily: theme.font.mono },
});
