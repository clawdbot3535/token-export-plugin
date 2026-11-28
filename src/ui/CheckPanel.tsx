import { Button, Text, VerticalSpace } from "@create-figma-plugin/ui";
import { emit, on } from "@create-figma-plugin/utilities";
import { h } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { Finding } from "token-check";

export interface CheckSummary {
  findings: Finding[];
  errorCount: number;
  warnCount: number;
  tokenCount: number;
  notice?: string;
  error?: string;
}

// The Plugin API cannot select a variable in the panel, so a click copies its name for the search field.
function copy(text: string): void {
  const area = document.createElement("textarea");
  area.value = text;
  document.body.appendChild(area);
  area.select();
  document.execCommand("copy");
  area.remove();
}

const row = { padding: "4px 0", borderBottom: "1px solid var(--figma-color-border)" };

export function CheckPanel() {
  const [summary, setSummary] = useState<CheckSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");

  useEffect(
    () =>
      on("CHECK_RESULT", (s: CheckSummary) => {
        setSummary(s);
        setBusy(false);
      }),
    [],
  );

  return (
    <div>
      <Text>
        <strong>Prüfen</strong>
      </Text>
      <VerticalSpace space="small" />
      <Button
        secondary
        fullWidth
        disabled={busy}
        onClick={() => {
          setBusy(true);
          emit("RUN_CHECK");
        }}
      >
        {busy ? "Prüfe…" : "Tokens prüfen (Kontrast, Aliase, Modes)"}
      </Button>
      {summary && (
        <div>
          <VerticalSpace space="small" />
          {summary.error ? (
            <Text>{`✖ ${summary.error}`}</Text>
          ) : (
            <Text>
              {`${summary.errorCount > 0 ? "✖" : summary.warnCount > 0 ? "⚠" : "✔"} ${summary.errorCount} Fehler · ${summary.warnCount} Warnungen · ${summary.tokenCount} Tokens`}
            </Text>
          )}
          {summary.notice && (
            <div>
              <VerticalSpace space="extraSmall" />
              <Text>{`Hinweis: ${summary.notice}`}</Text>
            </div>
          )}
          {copied && (
            <div>
              <VerticalSpace space="extraSmall" />
              <Text>{`Kopiert: ${copied}`}</Text>
            </div>
          )}
          <VerticalSpace space="small" />
          <div style={{ maxHeight: "220px", overflowY: "auto", fontSize: "11px" }}>
            {summary.findings.map((f, i) => (
              <div key={i} style={row}>
                <div>
                  {f.severity === "error" ? "✖ " : "⚠ "}
                  <a
                    href="#"
                    title="Namen kopieren"
                    onClick={(e) => {
                      e.preventDefault();
                      copy(f.token);
                      setCopied(f.token);
                    }}
                  >
                    {f.token}
                  </a>
                  {f.mode ? ` · ${f.mode}` : ""} · {f.rule}
                </div>
                <div>{f.message}</div>
                {f.hint && <div style={{ opacity: 0.7 }}>{`→ ${f.hint}`}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
