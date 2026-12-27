/** What `scripts/pack-duck-hunt.mjs` writes about a build of the game. */
export type GameBuild = {
  /** Folder under /public that holds this build */
  folder: string;
  /** Unity's own starter script */
  loader: string;
  /** Gzipped parts, in order, and their total size in bytes */
  data: string[];
  framework: string[];
  code: string[];
  bytes: number;
};

/** The running game, as Unity hands it over. */
export type UnityGame = {
  SendMessage: (object: string, method: string, value?: string | number) => void;
  Quit: () => Promise<void>;
};

type UnityConfig = {
  dataUrl: string;
  frameworkUrl: string;
  codeUrl: string;
  streamingAssetsUrl: string;
  companyName: string;
  productName: string;
  productVersion: string;
  devicePixelRatio: number;
  showBanner: (message: string, type: "error" | "warning") => void;
  printErr: (message: string) => void;
};

declare global {
  interface Window {
    createUnityInstance?: (
      canvas: HTMLCanvasElement,
      config: UnityConfig,
      onProgress?: (progress: number) => void,
    ) => Promise<UnityGame>;
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Could not load ${src}`));
    document.body.append(script);
  });
}

/** Downloads gzipped parts as one file, unpacks it and returns an address the browser can load it from. */
async function unpack(
  urls: string[],
  type: string,
  signal: AbortSignal,
  onBytes: (count: number) => void,
): Promise<string> {
  const responses = await Promise.all(urls.map((url) => fetch(url, { signal })));
  const failed = responses.find((response) => !response.ok || !response.body);
  if (failed) throw new Error(`Could not load ${failed.url} (${failed.status})`);

  // Read all parts at once, but keep their order.
  const parts = await Promise.all(
    responses.map(async (response) => {
      const chunks: BlobPart[] = [];
      const reader = (response.body as ReadableStream<Uint8Array<ArrayBuffer>>).getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        onBytes(value.byteLength);
      }
      return new Blob(chunks);
    }),
  );
  const unpacked = new Blob(parts).stream().pipeThrough(new DecompressionStream("gzip"));
  const file = await new Response(unpacked, { headers: { "Content-Type": type } }).blob();
  return URL.createObjectURL(file);
}

/** Downloads and starts the game on a canvas. Progress runs from 0 to 1. */
export async function loadGame(
  canvas: HTMLCanvasElement,
  build: GameBuild,
  signal: AbortSignal,
  onProgress: (progress: number) => void,
): Promise<UnityGame> {
  const at = (file: string) => `${build.folder}/${file}`;
  let received = 0;
  const onBytes = (count: number) => {
    received += count;
    // Downloading is most of the wait; starting up is the rest.
    onProgress(Math.min(received / build.bytes, 1) * 0.85);
  };

  const urls = await Promise.all([
    unpack(build.data.map(at), "application/octet-stream", signal, onBytes),
    unpack(build.framework.map(at), "text/javascript", signal, onBytes),
    unpack(build.code.map(at), "application/wasm", signal, onBytes),
    window.createUnityInstance ? null : loadScript(at(build.loader)),
  ]);
  const [dataUrl, frameworkUrl, codeUrl] = urls as string[];
  signal.throwIfAborted();
  if (!window.createUnityInstance) throw new Error("The game's starter script did not run");

  try {
    // Unity finds its canvas by id, and a game that is still shutting down must not find this one.
    canvas.id = `duck-hunt-${Date.now()}`;
    return await window.createUnityInstance(
      canvas,
      {
        dataUrl,
        frameworkUrl,
        codeUrl,
        streamingAssetsUrl: "StreamingAssets",
        companyName: "Radin",
        productName: "Duck Hunt",
        productVersion: "1.0",
        // Sharp on high-density screens without drawing four times the pixels.
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
        showBanner: (message, type) => {
          if (type === "error") console.error(message);
        },
        // Unity saves the best score twice in quick succession and reports that as an error.
        printErr: (message) => {
          if (!message.includes("FS.syncfs")) console.error(message);
        },
      },
      (progress) => onProgress(0.85 + progress * 0.15),
    );
  } finally {
    for (const url of [dataUrl, frameworkUrl, codeUrl]) URL.revokeObjectURL(url);
  }
}

/** Unity takes a moment to shut down and needs its canvas in the page until then. */
export function quitGame(game: UnityGame, canvas: HTMLCanvasElement) {
  const holder = document.createElement("div");
  holder.hidden = true;
  holder.append(canvas);
  document.body.append(holder);
  game
    .Quit()
    .catch(() => {})
    .finally(() => holder.remove());
}
