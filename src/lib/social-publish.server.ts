import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { z } from "zod";
import { assertSameSiteRequest } from "@/lib/auth/isolation.server";
import { PLATFORM_SPECS, type SocialPlatformId } from "@/lib/social-publish";

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.toLowerCase().trim();
  if (!clean) return true;

  // IPv4 checks
  if (clean.includes(".")) {
    const parts = clean.split(".").map((n) => Number.parseInt(n, 10));
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true; // unspecified, RFC1918, loopback
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast/reserved
    return false;
  }

  // IPv6 checks
  if (clean === "::1" || clean === "::") return true;
  if (clean.startsWith("::ffff:")) {
    return isPrivateOrReservedIp(clean.slice(7));
  }
  if (clean.startsWith("fe80:") || clean.startsWith("fc") || clean.startsWith("fd")) return true;
  return false;
}

async function validateExternalHttpsUrl(rawUrl: string): Promise<URL> {
  const url = new URL(rawUrl);
  if (url.protocol !== "https:") {
    throw new Error("Only secure HTTPS endpoints are allowed.");
  }
  if (url.username || url.password) {
    throw new Error("Webhook URL must not embed credentials.");
  }
  const host = url.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost")
  ) {
    throw new Error("Private or internal hostnames are blocked.");
  }
  if (isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error("Private or loopback IP addresses are blocked.");
    }
    return url;
  }
  const records = await lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
    throw new Error("Target host resolves to a restricted network range.");
  }
  return url;
}

export const DispatchSocialInputSchema = z.object({
  profileId: z.string().min(1),
  platform: z.enum(["tiktok", "youtube", "facebook", "instagram", "x", "buffer"]),
  accountName: z.string().min(1).max(120),
  authMode: z.enum(["webhook", "server-env", "oauth-token"]),
  webhookUrl: z.string().max(1024).optional().default(""),
  channelId: z.string().max(160).optional().default(""),
  title: z.string().min(1).max(300),
  caption: z.string().min(1).max(10000),
  tags: z.array(z.string().max(64)).max(50),
  visibility: z.enum(["public", "unlisted", "private"]),
  scheduledAt: z.number().int().positive(),
  takes: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      artist: z.string(),
      stationName: z.string(),
      mediaType: z.enum(["audio", "video"]),
      durationMs: z.number().nonnegative(),
      bytes: z.number().nonnegative(),
      bpm: z.number().nullable().optional(),
      tracks: z.array(z.object({ t: z.number(), title: z.string() })),
    }),
  ),
});

export type DispatchSocialInput = z.infer<typeof DispatchSocialInputSchema>;

export type SocialEnvReadiness = Record<SocialPlatformId, boolean>;

export function readSocialEnvReadiness(): SocialEnvReadiness {
  assertSameSiteRequest();
  return {
    tiktok: Boolean(process.env.TIKTOK_ACCESS_TOKEN?.trim()),
    youtube: Boolean(process.env.YOUTUBE_ACCESS_TOKEN?.trim()),
    facebook: Boolean(process.env.META_PAGE_ACCESS_TOKEN?.trim()),
    instagram: Boolean(process.env.INSTAGRAM_ACCESS_TOKEN?.trim()),
    x: Boolean(process.env.X_BEARER_TOKEN?.trim()),
    buffer: Boolean(process.env.BUFFER_WEBHOOK_URL?.trim()),
  };
}

export async function runSocialProfileTest(input: {
  platform: SocialPlatformId;
  authMode: "webhook" | "server-env" | "oauth-token";
  webhookUrl?: string;
}): Promise<{ ok: boolean; status: "ok" | "env-ready" | "error"; message: string }> {
  assertSameSiteRequest();
  const spec = PLATFORM_SPECS[input.platform];
  const envMap = readSocialEnvReadiness();

  if (input.authMode === "webhook") {
    const targetUrl = input.webhookUrl?.trim() || (input.platform === "buffer" ? process.env.BUFFER_WEBHOOK_URL?.trim() : "");
    if (!targetUrl) {
      return {
        ok: false,
        status: "error",
        message: `Add an HTTPS webhook URL or set ${spec.envVarName} in server environment variables.`,
      };
    }
    try {
      const safeUrl = await validateExternalHttpsUrl(targetUrl);
      const res = await fetch(safeUrl, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "OutLawZ-MassiveRadio/2.0" },
        body: JSON.stringify({
          event: "outlawz.profile.ping",
          platform: input.platform,
          timestamp: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        return {
          ok: false,
          status: "error",
          message: `Webhook responded with HTTP ${res.status}. Verify endpoint accepts JSON POST payloads.`,
        };
      }
      return {
        ok: true,
        status: "ok",
        message: `Webhook handshake succeeded (HTTP ${res.status}).`,
      };
    } catch (err) {
      return {
        ok: false,
        status: "error",
        message: err instanceof Error ? err.message : "Webhook connectivity test failed.",
      };
    }
  }

  if (envMap[input.platform]) {
    return {
      ok: true,
      status: "env-ready",
      message: `${spec.envVarName} is configured on the server and ready for live dispatch.`,
    };
  }

  return {
    ok: false,
    status: "error",
    message: `${spec.envVarName} is not set on the server. Add it in .env / Vercel or switch to Webhook mode.`,
  };
}

export async function executeSocialDispatch(rawInput: DispatchSocialInput): Promise<{
  ok: boolean;
  message: string;
  dispatchedAt: number;
}> {
  assertSameSiteRequest();
  DispatchSocialInputSchema.parse(rawInput);
  // The browser contains the actual media. A metadata-only server request must
  // never claim that an upload succeeded or create a text-only public post.
  return {
    ok: false,
    message: "No media received. Use the local Production Worker to upload the verified MP4; the original video remains in the Vault.",
    dispatchedAt: Date.now(),
  };
}
