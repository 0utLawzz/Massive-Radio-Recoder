import { createServerFn } from "@tanstack/react-start";
import type {
  LiveMetadataRequest,
  LiveMetadataResponse,
  TrackArtworkRequest,
  TrackArtworkResponse,
} from "@/lib/metadata.server";

export const getLiveStreamMetadata = createServerFn({ method: "POST" })
  .validator((raw: LiveMetadataRequest) => raw)
  .handler(async ({ data }): Promise<LiveMetadataResponse> => {
    const { fetchLiveMetadataServer } = await import("./metadata.server");
    return fetchLiveMetadataServer(data);
  });

export const getTrackArtworkDataUrl = createServerFn({ method: "POST" })
  .validator((raw: TrackArtworkRequest) => raw)
  .handler(async ({ data }): Promise<TrackArtworkResponse> => {
    const { resolveTrackArtworkServer } = await import("./metadata.server");
    return resolveTrackArtworkServer(data);
  });
